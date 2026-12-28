"""Runs the real MediaPipe model, so a broken install or model file is caught."""
import cv2
import numpy as np
import pytest

from backend.extras import FILES, MODELS, NAMES, Model, face_result, without_doubles
from backend.pipeline import MODEL, Pipeline

# MediaPipe can lock up if a model is garbage-collected while another loads, so, like the
# app itself, the tests hold on to every model until the end.
KEEP = []


@pytest.mark.skipif(not MODEL.exists(), reason="model not downloaded; run.py fetches it")
def test_model_loads_and_finds_no_hand_in_an_empty_picture():
    detect = Pipeline()._make_detector()
    KEEP.append(detect)
    assert detect(np.zeros((540, 960, 3), np.uint8), 0.0) == []


@pytest.mark.parametrize("name", NAMES)
def test_extra_models_load_and_find_nobody(name):
    if not (MODELS / FILES[name]).exists():
        pytest.skip("model not downloaded; run.py fetches it")
    model = Model(name)
    KEEP.append(model)
    model.load()
    assert not model.error
    result = model.submit(np.zeros((540, 960, 3), np.uint8), 0.0).result(timeout=30)
    if name == "person":
        mask = cv2.imdecode(np.frombuffer(result, np.uint8), cv2.IMREAD_GRAYSCALE)
        assert mask.shape == (270, 480) and mask.mean() < 40
    else:
        assert result == []


def test_face_result_reads_direction_and_expressions():
    points = np.full((478, 3), 0.5)
    points[234, 0], points[454, 0], points[1, 0] = 0.4, 0.6, 0.55
    face = face_result(points, {"jawOpen": 0.8, "mouthSmileLeft": 1.0})
    assert face["yaw"] == 0.5 and face["jaw"] == 0.8 and face["smile"] == 0.5
    assert len(face["oval"]) == 36
    assert len(face["mesh"]) == 478 * 3 and face["mesh"][1 * 3] == round(points[1, 0] * 8192)


def test_one_face_reported_twice_counts_once():
    face = np.full((478, 3), 0.5)
    face[234, 0], face[454, 0] = 0.4, 0.6
    assert without_doubles([face, face + 0.02, face + [0.3, 0, 0]]) == [0, 2]
