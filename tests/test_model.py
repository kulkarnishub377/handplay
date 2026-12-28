"""Runs the real MediaPipe model, so a broken install or model file is caught."""
import numpy as np
import pytest

from backend.pipeline import MODEL, Pipeline


@pytest.mark.skipif(not MODEL.exists(), reason="model not downloaded; run.py fetches it")
def test_model_loads_and_finds_no_hand_in_an_empty_picture():
    detect = Pipeline()._make_detector()
    assert detect(np.zeros((540, 960, 3), np.uint8), 0.0) == []
