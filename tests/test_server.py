import json
import struct
import time

import numpy as np
import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from backend.demo import make_hand
from backend.pipeline import HandIdentity, HandSearch, Pipeline, without_doubles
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


def test_a_hand_keeps_its_side_when_the_model_mixes_it_up_once():
    ids, hand = HandIdentity(), make_hand((1, 1, 1, 1, 1)) * 0.1 + [0.5, 0.5, 0]
    sides = [ids.assign([(label, hand, hand)], i / 30)[0][1]
             for i, label in enumerate(["Right"] * 5 + ["Left"] + ["Right"] * 3)]
    assert sides == ["Right"] * 9


def test_crossing_hands_keep_their_ids():
    ids, hand = HandIdentity(), make_hand((1, 1, 1, 1, 1)) * 0.1
    for i in range(16):     # they pass each other in the middle of the picture
        a, b = hand + [0.2 + i * 0.04, 0.5, 0], hand + [0.8 - i * 0.04, 0.52, 0]
        out = {h[0]: h[1] for h in ids.assign([("Left", a, a), ("Right", b, b)][::1 if i % 2 else -1], i / 30)}
        if i == 0:
            first = out
        assert out == first


def test_changing_the_model_never_makes_a_hand_blink():
    hand = ("Right", make_hand((1, 1, 1, 1, 1)), None)
    far = ("Left", make_hand((1, 1, 1, 1, 1)) + 5, None)
    calls, single_sees = [], [True]
    seen = [hand, far]

    def single(image, t):
        calls.append(1)
        return [hand] if single_sees[0] else []

    def double(image, t):
        calls.append(2)
        return list(seen)

    search = HandSearch(single, double)
    assert len(search(None, 0.0)) == 2
    seen.remove(far)                                    # one hand leaves
    assert [len(search(None, i / 30)) for i in range(1, 60)] == [1] * 59
    assert calls[:25] == [2] * 25 and 1 in calls[35:]   # both are looked for a while longer
    single_sees[0] = False                              # an old position makes the model miss
    assert all(len(search(None, 2 + i / 30)) == 1 for i in range(8))
    single_sees[0] = True
    seen.append(far)                                    # and a second hand is noticed soon
    assert 2 in [len(search(None, 3 + i / 30)) for i in range(4)]


def test_one_hand_reported_twice_counts_once():
    hand = make_hand((1, 1, 1, 1, 1))
    pair = [("Right", hand, None), ("Left", hand + 0.02, None), ("Left", hand + 4, None)]
    assert [h[0] for h in without_doubles(pair)] == ["Right", "Left"]


def test_a_slow_model_skips_frames_and_keeps_the_order():
    pipeline, seen = Pipeline(demo=True), []
    plain = pipeline._make_detector

    def uneven():
        detect = plain()
        return lambda frame, t: (time.sleep(0.03 + 0.03 * (int(t * 50) % 2)), detect(frame, t))[1]

    pipeline._make_detector = uneven
    pipeline.start()
    pipeline.subscribe(lambda p: seen.append(json.loads(p[4:4 + struct.unpack("<I", p[:4])[0]])))
    deadline = time.time() + 15     # a busy computer needs longer
    while sum("seq" in head for head in list(seen)) < 12 and time.time() < deadline:
        time.sleep(0.02)
    pipeline.stop()
    order = [head["seq"] for head in seen if "seq" in head]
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
