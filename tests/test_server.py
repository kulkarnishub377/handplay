import json
import struct
import time

import numpy as np
import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from backend.demo import make_hand
from backend.pipeline import HandIdentity
from backend.scores import ScoreStore
from backend.server import create_app

BASE = "http://127.0.0.1:8000"
ORIGIN = {"origin": BASE, "host": "127.0.0.1:8000"}


@pytest.fixture
def client(tmp_path):
    with TestClient(create_app(demo=True, scores_path=tmp_path / "s.json"), base_url=BASE) as c:
        yield c


def test_stream_sends_hands_and_picture(client):
    with client.websocket_connect("/ws", headers=ORIGIN) as ws:
        packet = ws.receive_bytes()
    size = struct.unpack("<I", packet[:4])[0]
    head = json.loads(packet[4:4 + size])
    assert head["status"] == "ok" and len(head["hands"]) == 2
    assert len(head["hands"][0]["pts"]) == 21
    assert packet[4 + size:][:2] == b"\xff\xd8"  # JPEG
    assert len(packet) == 4 + size + head["jpeg"]


def test_camera_only_runs_while_a_page_is_connected(client):
    pipeline = client.app.state.pipeline
    assert not pipeline.active.is_set()
    with client.websocket_connect("/ws", headers=ORIGIN) as ws:
        ws.receive_bytes()
        assert pipeline.active.is_set()
    deadline = time.time() + 3
    while pipeline.active.is_set() and time.time() < deadline:
        time.sleep(0.02)
    assert not pipeline.active.is_set()


@pytest.mark.parametrize("headers", [
    {"origin": "https://evil.example", "host": "127.0.0.1:8000"},
    {"origin": "http://127.0.0.1:9999", "host": "127.0.0.1:8000"},
    {"host": "127.0.0.1:8000"},
])
def test_other_sites_cannot_open_the_camera(client, headers):
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws", headers=headers) as ws:
            ws.receive_bytes()


def test_unknown_host_is_refused(client):
    assert client.get("/api/scores", headers={"host": "evil.example"}).status_code == 400


def test_scores_keep_the_best(client):
    post = lambda s: client.post("/api/scores", json={"game": "fruit", "score": s}).json()
    assert post(10) == {"best": 10, "record": True}
    assert post(5) == {"best": 10, "record": False}
    assert client.get("/api/scores").json() == {"fruit": 10}
    assert client.post("/api/scores", json={"game": "x", "score": 1}).status_code == 422


def test_scores_survive_restart_and_bad_file(tmp_path):
    path = tmp_path / "s.json"
    store = ScoreStore(path)
    store.submit("fruit", 7)
    store.close()
    assert ScoreStore(path).all() == {"fruit": 7}
    path.write_text("{broken")
    assert ScoreStore(path).all() == {}


def test_hands_keep_their_id_when_order_changes():
    ids, hand = HandIdentity(), make_hand((1, 1, 1, 1, 1)) * 0.1
    a, b = hand + [0.2, 0.5, 0], hand + [0.8, 0.5, 0]
    first = ids.assign([("Left", a, a), ("Right", b, b)], 0.0)
    second = ids.assign([("Right", b, b), ("Left", a, a)], 0.03)
    assert [h[0] for h in first] == [1, 2]
    assert [h[0] for h in second] == [2, 1]


def test_several_trackers_publish_in_order():
    import threading

    from backend.pipeline import Pipeline

    pipeline, seen = Pipeline(demo=True), []
    pipeline.threads += [threading.Thread(target=pipeline._track, daemon=True) for _ in range(2)]
    plain = pipeline._make_detector

    def uneven():
        detect, slow = plain(), len(seen) % 2 == 0
        return lambda frame, t: (time.sleep(0.03 + 0.03 * slow * (int(t * 50) % 2)), detect(frame, t))[1]

    pipeline._make_detector = uneven
    pipeline.start()
    pipeline.subscribe(lambda p: seen.append(json.loads(p[4:4 + struct.unpack("<I", p[:4])[0]])))
    time.sleep(1.2)
    pipeline.stop()
    order = [head["seq"] for head in seen]
    assert len(order) > 10 and order == sorted(set(order))


def test_page_chooses_the_extra_models(client):
    extras = client.app.state.pipeline.extras
    with client.websocket_connect("/ws", headers=ORIGIN) as ws:
        for bad in ("nonsense", "[]", '{"need": 5}'):
            ws.send_text(bad)
        ws.send_json({"need": ["face", "../etc"]})
        deadline = time.time() + 3
        while extras.active != {"face"} and time.time() < deadline:
            ws.receive_bytes()
        assert extras.active == {"face"}
    deadline = time.time() + 3
    while extras.active and time.time() < deadline:
        time.sleep(0.02)
    assert not extras.active
