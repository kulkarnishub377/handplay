"""A simulated camera and hands, so the app can run and be tested without a webcam."""
from __future__ import annotations

import math

import cv2
import numpy as np

KNUCKLES = {5: (-0.30, -0.95), 9: (-0.08, -1.0), 13: (0.13, -0.94), 17: (0.33, -0.82)}
LENGTHS = {5: 0.85, 9: 0.95, 13: 0.88, 17: 0.68}
POSES = [
    (1, 1, 1, 1, 1), (0, 1, 0, 0, 0), (0, 0, 0, 0, 0),
    (0, 1, 1, 0, 0), (0, 1, 0, 0, 1), (1, 1, 1, 1, 1),
]


def make_hand(up, label="Right", roll=0.0) -> np.ndarray:
    """21x3 landmarks in palm-length units, wrist at the origin, palm to the camera."""
    p = np.zeros((21, 3))
    p[1], p[2] = (-0.25, -0.2, 0), (-0.45, -0.42, 0)
    if up[0]:
        p[3], p[4] = (-0.65, -0.65, 0), (-0.83, -0.86, 0)
    else:
        p[3], p[4] = (-0.32, -0.62, -0.12), (-0.08, -0.68, -0.2)
    for i, k in enumerate((5, 9, 13, 17)):
        base = np.array([*KNUCKLES[k], 0.0])
        out = np.array([base[0] * 0.35, -1.0, 0.0])
        out /= np.linalg.norm(out)
        bends = (0.03, 0.05, 0.05) if up[i + 1] else (1.35, 1.65, 1.1)
        p[k], angle, at = base, 0.0, base
        for j, (bend, part) in enumerate(zip(bends, (0.45, 0.3, 0.25))):
            angle += bend
            step = out * math.cos(angle) + np.array([0, 0, -1.0]) * math.sin(angle)
            at = at + step * LENGTHS[k] * part
            p[k + 1 + j] = at
    if label == "Left":
        p[:, 0] *= -1
    c, s = math.cos(math.radians(roll)), math.sin(math.radians(roll))
    return p @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]])


def demo_frame(width: int, height: int, t: float) -> np.ndarray:
    ramp = np.linspace(38, 74, height, dtype=np.uint8)[:, None, None]
    frame = np.repeat(np.repeat(ramp, width, axis=1), 3, axis=2)
    cv2.putText(frame, "DEMO MODE - simulated hands", (20, height - 20),
                cv2.FONT_HERSHEY_SIMPLEX, 0.6, (150, 150, 150), 1, cv2.LINE_AA)
    return frame


def demo_hands(t: float, aspect: float) -> list[tuple[str, np.ndarray, np.ndarray]]:
    out = []
    for i, label in enumerate(("Right", "Left")):
        side = 1 if label == "Right" else -1
        pose = POSES[int(t / 3 + i * 2) % len(POSES)]
        roll = 28 * math.sin(t * 0.9 + i)
        p = make_hand(pose, label, roll)
        size = 0.17
        image = p * size
        image[:, 0] = image[:, 0] / aspect + 0.5 + side * (0.24 + 0.13 * math.sin(t * 1.7 + i))
        image[:, 1] += 0.66 + 0.16 * math.sin(t * 2.3 + i * 2)
        out.append((label, image, p * 0.09))
    return out
