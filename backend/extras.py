"""The optional models: face, body pose and person cut-out.

Each model has one thread of its own, because a model may only see frames in order.
They run at the same time as hand tracking and on the same frame, so results line up
with the picture. A model only works while the open game asks for it.
"""
from __future__ import annotations

import logging
import threading
from concurrent.futures import Future, ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np

from .geometry import OneEuro
from .mp_loader import load_mediapipe

log = logging.getLogger("handplay")
MODELS = Path(__file__).resolve().parent.parent / "models"
NAMES = ("face", "pose", "person")
FILES = {"face": "face_landmarker.task", "pose": "pose_landmarker_full.task",
         "person": "selfie_segmenter.tflite"}
MASK_WIDTH = 480
MESH_SCALE = 8192

# Points of the 478-point face mesh that the games use by name.
FACE_POINTS = {
    "oval": (10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377,
             152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109),
    "eyes": (33, 133, 362, 263),        # outer and inner corners, screen left to right
    "lips": (13, 14, 61, 291),          # upper, lower, left corner, right corner
    "nose": (1, 168),                   # tip and bridge
}
EXPRESSIONS = {"jaw": ("jawOpen",), "brow": ("browInnerUp",), "frown": ("browDownLeft", "browDownRight"),
               "smile": ("mouthSmileLeft", "mouthSmileRight"), "blinkR": ("eyeBlinkLeft",),
               "blinkL": ("eyeBlinkRight",)}


def face_result(points: np.ndarray, scores: dict[str, float]) -> dict:
    """points: 478x3 in 0..1 of the frame."""
    out = {name: [[round(float(points[i, 0]), 4), round(float(points[i, 1]), 4)] for i in index]
           for name, index in FACE_POINTS.items()}
    left, right, nose = points[234], points[454], points[1]
    width = max(right[0] - left[0], 1e-6)
    # -1 looking to the left of the screen, 0 straight ahead, 1 to the right
    out["yaw"] = round(float(np.clip((nose[0] - left[0]) / width * 2 - 1, -1, 1)), 3)
    # The whole mesh for the 3D masks: whole numbers are much shorter to send than decimals.
    out["mesh"] = np.round(points * MESH_SCALE).astype(int).ravel().tolist()
    for name, parts in EXPRESSIONS.items():
        out[name] = round(sum(scores.get(p, 0.0) for p in parts) / len(parts), 3)
    return out


def without_doubles(faces: list[np.ndarray]) -> list[int]:
    """Indexes of the faces to keep: the model sometimes reports one face twice."""
    keep: list[int] = []
    for i, face in enumerate(faces):
        width = abs(face[454, 0] - face[234, 0])
        if all(np.linalg.norm(face[1, :2] - faces[k][1, :2]) > width * 0.6 for k in keep):
            keep.append(i)
    return keep


class Model:
    def __init__(self, name: str):
        self.name = name
        self.thread = ThreadPoolExecutor(1, thread_name_prefix=name)
        self.run = None
        self.error = ""
        self.stamp = 0
        self.filters: list[tuple[np.ndarray, OneEuro]] = []

    def load(self):
        try:
            self.run = getattr(self, f"_make_{self.name}")()
        except Exception as error:
            log.exception("The %s model could not be loaded", self.name)
            self.error = f"The {self.name} model could not be loaded: {error}"

    def submit(self, frame: np.ndarray, t: float) -> Future:
        return self.thread.submit(self._work, frame, t)

    def _work(self, frame, t):
        if self.run is None:
            return None
        mp, _, _ = load_mediapipe()
        if self.name == "person":   # its result is small anyway, so a small picture is enough
            frame = cv2.resize(frame, (640, round(frame.shape[0] * 640 / frame.shape[1])),
                               interpolation=cv2.INTER_AREA)
        self.stamp = max(self.stamp + 1, int(t * 1000))
        image = mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
        return self.run(image, frame, t)

    def _steady(self, sets: list[np.ndarray], t: float) -> list[np.ndarray]:
        """Smooths each face or body, matching it to the closest one in the last frame."""
        old, self.filters, out = self.filters, [], []
        for points in sets:
            centre = points[:, :2].mean(axis=0)
            near = min(range(len(old)), key=lambda i: np.linalg.norm(old[i][0] - centre), default=None)
            if near is not None and np.linalg.norm(old[near][0] - centre) < 0.2:
                filt = old.pop(near)[1]
            else:
                filt = OneEuro(2.0, 8.0)
            self.filters.append((centre, filt))
            out.append(filt(points, t))
        return out

    def _options(self):
        _, tasks, vision = load_mediapipe()
        data = (MODELS / FILES[self.name]).read_bytes()
        return vision, {"base_options": tasks.BaseOptions(model_asset_buffer=data),
                        "running_mode": vision.RunningMode.VIDEO}

    def _make_face(self):
        vision, common = self._options()
        model = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(
            **common, num_faces=2, output_face_blendshapes=True))

        def run(image, frame, t):
            r = model.detect_for_video(image, self.stamp)
            points = [np.array([(p.x, p.y, p.z) for p in face]) for face in r.face_landmarks]
            scores = [{c.category_name: c.score for c in face} for face in r.face_blendshapes]
            keep = without_doubles(points)
            points, scores = [points[i] for i in keep], [scores[i] for i in keep]
            return [face_result(p, s) for p, s in zip(self._steady(points, t), scores)]
        return run

    def _make_pose(self):
        vision, common = self._options()
        model = vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(**common))

        def run(image, frame, t):
            r = model.detect_for_video(image, self.stamp)
            if not r.pose_landmarks:
                return []
            marks = r.pose_landmarks[0][:25]    # head to hips
            points = self._steady([np.array([(p.x, p.y, p.z) for p in marks])], t)[0]
            return [[round(float(x), 4), round(float(y), 4), round(float(m.visibility), 2)]
                    for (x, y, _), m in zip(points, marks)]
        return run

    def _make_person(self):
        vision, common = self._options()
        model = vision.ImageSegmenter.create_from_options(vision.ImageSegmenterOptions(
            **common, output_confidence_masks=True))

        def run(image, frame, t):
            mask = np.squeeze(model.segment_for_video(image, self.stamp).confidence_masks[0].numpy_view())
            h, w = frame.shape[:2]
            size = (MASK_WIDTH, round(h * MASK_WIDTH / w))
            small = cv2.resize(mask, size, interpolation=cv2.INTER_AREA)
            # Pull the edge of the cut-out onto the edges in the picture.
            guide = cv2.resize(frame, size, interpolation=cv2.INTER_AREA)
            small = cv2.ximgproc.guidedFilter(guide, small.astype(np.float32), 5, 60.0)
            small = np.clip((small - 0.35) / 0.4, 0, 1)
            return cv2.imencode(".jpg", (small * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 85])[1].tobytes()
        return run


class Extras:
    def __init__(self):
        self.models = {name: Model(name) for name in NAMES}
        self.lock = threading.Lock()
        self.wanted: dict[object, frozenset] = {}
        self.active: frozenset = frozenset()
        self.turn = 0

    def want(self, client: object, names):
        """What one page needs. Unknown names are ignored; None forgets the page."""
        with self.lock:
            if names is None:
                self.wanted.pop(client, None)
            else:
                self.wanted[client] = frozenset(names) & frozenset(NAMES)
            self.active = frozenset().union(*self.wanted.values())

    def load(self):
        for model in self.models.values():
            model.thread.submit(model.load)

    def submit(self, frame, t) -> dict[str, Future]:
        """Call with frames in order. If a game needs several models they take turns, one per
        frame, because all of them on every frame would slow the hands down."""
        names = sorted(self.active)
        self.turn += 1
        if len(names) > 1:
            names = [names[self.turn % len(names)]]
        return {name: self.models[name].submit(frame, t) for name in names}

    def problem(self) -> str:
        return " ".join(self.models[name].error for name in self.active if self.models[name].error)

    def stop(self):
        for model in self.models.values():
            model.thread.shutdown(wait=False, cancel_futures=True)
