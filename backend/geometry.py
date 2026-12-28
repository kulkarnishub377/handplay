"""Turns 21 hand landmarks into joint angles, finger states and a gesture name.

Pure functions only: no camera, threads or web code, so everything is testable.

Landmark order (MediaPipe): 0 wrist, 1-4 thumb, 5-8 index, 9-12 middle,
13-16 ring, 17-20 pinky. Each finger runs from knuckle to tip.
"""
from __future__ import annotations

import math

import numpy as np

FINGERS = ("thumb", "index", "middle", "ring", "pinky")
CHAINS = {
    "thumb": (0, 1, 2, 3, 4),
    "index": (0, 5, 6, 7, 8),
    "middle": (0, 9, 10, 11, 12),
    "ring": (0, 13, 14, 15, 16),
    "pinky": (0, 17, 18, 19, 20),
}
JOINT_NAMES = ("base", "middle", "tip")

# Thumb, index, middle, ring, pinky -> name
PATTERNS = {
    (0, 0, 0, 0, 0): "fist",
    (1, 1, 1, 1, 1): "open",
    (0, 1, 1, 1, 1): "four",
    (0, 1, 0, 0, 0): "point",
    (1, 1, 0, 0, 0): "gun",
    (0, 1, 1, 0, 0): "peace",
    (1, 1, 1, 0, 0): "peace",
    (0, 1, 1, 1, 0): "three",
    (0, 1, 0, 0, 1): "rock",
    (1, 1, 0, 0, 1): "rock",
    (1, 0, 0, 0, 1): "call",
}


def angle_at(a, b, c) -> float:
    """Angle in degrees at point b, between the directions to a and c."""
    u, v = np.asarray(a) - b, np.asarray(c) - b
    n = float(np.linalg.norm(u) * np.linalg.norm(v))
    if n < 1e-9:
        return 180.0
    return math.degrees(math.acos(float(np.clip(np.dot(u, v) / n, -1.0, 1.0))))


def joint_angles(p: np.ndarray) -> dict[str, list[float]]:
    """Three joint angles per finger. 180 is straight; smaller is more bent."""
    return {
        name: [round(angle_at(p[c[i]], p[c[i + 1]], p[c[i + 2]]), 1) for i in range(3)]
        for name, c in CHAINS.items()
    }


def spread_angles(p: np.ndarray) -> list[float]:
    """Angles between neighbouring fingers (thumb-index ... ring-pinky)."""
    dirs = [p[2] - p[1]] + [p[k + 1] - p[k] for k in (5, 9, 13, 17)]
    zero = np.zeros(3)
    return [round(angle_at(dirs[i], zero, dirs[i + 1]), 1) for i in range(4)]


def fingers_up(p: np.ndarray, angles: dict[str, list[float]]) -> list[bool]:
    dist = lambda a, b: float(np.linalg.norm(p[a] - p[b]))
    palm = max(dist(0, 9), 1e-6)
    # The thumb folds sideways, so compare its reach away from the palm instead.
    up = [angles["thumb"][2] > 145 and dist(4, 9) > 0.62 * palm and dist(4, 17) > dist(3, 17)]
    for name in FINGERS[1:]:
        c = CHAINS[name]
        up.append(angles[name][1] > 140 and dist(c[4], 0) > dist(c[2], 0) * 1.08)
    return up


def pinch_ratio(p: np.ndarray) -> float:
    """Thumb tip to index tip distance, relative to palm length."""
    return float(np.linalg.norm(p[4] - p[8]) / max(np.linalg.norm(p[9] - p[0]), 1e-6))


def orientation(p: np.ndarray, label: str) -> tuple[float, float, float]:
    """Roll, pitch, yaw in degrees, using y-down image axes and z towards the screen.

    roll:  0 with fingers up, positive when tilted to the right on screen
    pitch: positive when the fingertips lean towards the camera
    yaw:   0 with the palm facing the camera, 180/-180 with the back facing it
    """
    up = p[9] - p[0]
    across = p[17] - p[5] if label == "Right" else p[5] - p[17]
    roll = math.degrees(math.atan2(up[0], -up[1]))
    pitch = math.degrees(math.atan2(-up[2], math.hypot(up[0], up[1])))
    n = np.cross(up, across)
    yaw = math.degrees(math.atan2(n[0], n[2])) if np.linalg.norm(n) > 1e-9 else 0.0
    return round(roll, 1), round(pitch, 1), round(yaw, 1)


def classify(p: np.ndarray, up: list[bool], pinch: float) -> str:
    if pinch < 0.32 and sum(up[2:]) >= 2:
        return "ok"
    if pinch < 0.25 and not any(up[2:]):
        # A closed fist also brings the tips together; a pinch reaches forward.
        reach = np.linalg.norm(p[8] - p[0]) / max(np.linalg.norm(p[9] - p[0]), 1e-6)
        if reach > 1.15:
            return "pinch"
    if up == [True, False, False, False, False]:
        thumb = p[4] - p[2]
        if abs(thumb[1]) > abs(thumb[0]):
            return "thumbs_up" if thumb[1] < 0 else "thumbs_down"
        return "fist"
    return PATTERNS.get(tuple(int(u) for u in up), "none")


def analyze(image_pts: np.ndarray, world_pts: np.ndarray, label: str) -> dict:
    """Everything the games need for one hand.

    image_pts: 21x3, x and y in 0..1 of the frame. world_pts: 21x3 in metres.
    """
    angles = joint_angles(world_pts)
    up = fingers_up(world_pts, angles)
    pinch = pinch_ratio(world_pts)
    roll, pitch, yaw = orientation(world_pts, label)
    return {
        "label": label,
        "pts": [[round(float(v), 4) for v in row] for row in image_pts],
        "angles": angles,
        "spread": spread_angles(world_pts),
        "fingers": [bool(u) for u in up],
        "pinch": round(pinch, 3),
        "roll": roll,
        "pitch": pitch,
        "yaw": yaw,
        "gesture": classify(world_pts, up, pinch),
    }


class OneEuro:
    """One Euro filter: steady when the hand is still, responsive when it is fast."""

    def __init__(self, min_cutoff: float = 2.0, beta: float = 9.0):
        self.min_cutoff, self.beta = min_cutoff, beta
        self.x = self.dx = self.t = None

    def __call__(self, x: np.ndarray, t: float) -> np.ndarray:
        if self.x is None:
            self.x, self.dx, self.t = x.copy(), np.zeros_like(x), t
            return x
        dt = max(t - self.t, 1e-3)
        alpha = lambda cutoff: 1.0 / (1.0 + 1.0 / (2 * math.pi * cutoff * dt))
        a = alpha(4.0)      # high enough to notice at once that a hand starts to move
        self.dx = a * (x - self.x) / dt + (1 - a) * self.dx
        a = alpha(self.min_cutoff + self.beta * np.abs(self.dx))
        self.x = a * x + (1 - a) * self.x
        self.t = t
        return self.x
