import numpy as np
import pytest

from backend.demo import make_hand
from backend.geometry import OneEuro, analyze, angle_at


def look(up, label="Right", roll=0.0):
    p = make_hand(up, label, roll)
    return analyze(p, p * 0.09, label)


def test_angle_at():
    assert angle_at([1, 0, 0], np.zeros(3), [0, 1, 0]) == pytest.approx(90)
    assert angle_at([0, 0, 0], np.zeros(3), [0, 1, 0]) == 180  # overlapping points


@pytest.mark.parametrize("label", ["Left", "Right"])
@pytest.mark.parametrize("up,name", [
    ((1, 1, 1, 1, 1), "open"), ((0, 0, 0, 0, 0), "fist"), ((0, 1, 0, 0, 0), "point"),
    ((0, 1, 1, 0, 0), "peace"), ((0, 1, 1, 1, 0), "three"), ((0, 1, 1, 1, 1), "four"),
    ((0, 1, 0, 0, 1), "rock"), ((1, 1, 0, 0, 0), "gun"), ((1, 0, 0, 0, 0), "thumbs_up"),
    ((1, 0, 0, 0, 1), "call"),
])
def test_gestures(up, name, label):
    result = look(up, label)
    assert result["fingers"] == [bool(u) for u in up]
    assert result["gesture"] == name


@pytest.mark.parametrize("roll", [-60, 0, 45])
@pytest.mark.parametrize("label", ["Left", "Right"])
def test_roll_follows_the_hand(roll, label):
    # The middle knuckle sits slightly off the wrist line, hence the tolerance.
    assert look((1, 1, 1, 1, 1), label, roll)["roll"] == pytest.approx(roll, abs=6)


def test_yaw_tells_palm_from_back():
    p = make_hand((1, 1, 1, 1, 1), "Right")
    assert abs(analyze(p, p, "Right")["yaw"]) < 20
    assert abs(analyze(p * [-1, 1, 1], p * [-1, 1, 1], "Right")["yaw"]) > 160


def test_pinch_and_ok():
    ok = make_hand((1, 1, 1, 1, 1))
    ok[8] = ok[4] + 0.02
    assert analyze(ok, ok, "Right")["gesture"] == "ok"
    pinch = make_hand((0, 0, 0, 0, 0))
    pinch[4] = pinch[8] = (-0.4, -1.4, -0.3)
    assert analyze(pinch, pinch, "Right")["gesture"] == "pinch"


def test_filter_reduces_jitter_but_follows():
    rng, f = np.random.default_rng(1), OneEuro()
    noisy = 0.5 + rng.normal(0, 0.003, 200)
    out = [float(f(np.array([v]), i / 30)[0]) for i, v in enumerate(noisy)]
    assert np.std(out[50:]) < np.std(noisy[50:]) * 0.75
    for i in range(10):
        last = f(np.array([0.9]), (200 + i) / 30)
    assert last[0] == pytest.approx(0.9, abs=0.01)
