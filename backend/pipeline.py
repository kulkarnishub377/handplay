"""The background workers. All of these run at once, off the web server's thread:

  capture thread   - reads the webcam and always keeps only the newest frame
  tracking thread  - finds the hands in the newest frame
  encoder threads  - compress the same frame to JPEG while tracking runs
  model threads    - face, body and person cut-out, one each, when a game needs them
  finishing thread - joins the results of a frame, works out angles and sends them

Only one thread follows the hands. The model looks for a hand near the place where it
was in the frame before, so it has to see every frame: sharing the frames between
several trackers makes a fast hand jump or disappear. Until the model has loaded, the
capture thread sends plain video so the page is never blank.
"""
from __future__ import annotations

import json
import logging
import os
import queue
import struct
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Callable

# Without this the Windows camera driver can take many seconds to open.
os.environ.setdefault("OPENCV_VIDEOIO_MSMF_ENABLE_HW_TRANSFORMS", "0")

import cv2
import numpy as np

from .demo import demo_frame, demo_hands
from .extras import Extras
from .geometry import OneEuro, analyze
from .mp_loader import load_mediapipe

log = logging.getLogger("handplay")
MODEL = Path(__file__).resolve().parent.parent / "models" / "hand_landmarker.task"
TRACK_WIDTH = 1280   # the model looks at small crops, so more pixels only cost time
JPEG_QUALITY = 90
LOOK_EVERY = 4        # with one hand in view, look for a second one in every 4th frame
PAIR_HOLD = 1.0       # seconds to keep looking for both hands after one of them was lost
IN_FLIGHT = 2         # frames being worked on at once; more would only add delay
RESOLUTIONS = {"720p": (1280, 720), "1080p": (1920, 1080), "4k": (3840, 2160)}
WARM_SECONDS = 25     # how long the camera waits for the first page before closing
SWAP = {"Left": "Right", "Right": "Left"}


def encode(frame: np.ndarray) -> bytes:
    return cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, JPEG_QUALITY])[1].tobytes()


def without_doubles(hands: list[tuple]) -> list[tuple]:
    """The model sometimes reports one hand twice, almost on top of itself."""
    keep = []
    for hand in hands:
        points = hand[1][:, :2]
        size = np.linalg.norm(points[9] - points[0])
        if all(np.linalg.norm(points - k[1][:, :2], axis=1).mean() > size * 0.3 for k in keep):
            keep.append(hand)
    return keep


class HandSearch:
    """Chooses the model for each frame.

    The two-hand model searches the whole picture again whenever it sees fewer than two
    hands, which doubles the work. So one hand is followed by the one-hand model, and the
    two-hand model takes a look every few frames. If the one-hand model loses its hand, the
    other one checks the same frame, so changing between them never makes a hand blink.
    """

    def __init__(self, single: Callable, double: Callable):
        self.single, self.double = single, double
        self.count = self.looks = 0
        self.pair_until = 0.0

    def __call__(self, image, t: float) -> list[tuple]:
        self.looks += 1
        if self.count == 1 and t >= self.pair_until and self.looks % LOOK_EVERY:
            hands = self.single(image, t)
            if hands:
                return hands
        hands = without_doubles(self.double(image, t))
        self.count = len(hands)
        if self.count > 1:
            self.pair_until = t + PAIR_HOLD
        return hands


class HandIdentity:
    """Keeps a stable id, side and smoothing filter for each hand between frames."""
    FORGET = 0.6    # seconds
    REACH = 0.3     # the furthest a hand moves between two frames, in picture widths

    def __init__(self):
        self.known: dict[int, dict] = {}
        self.next_id = 1

    def _match(self, hands, t: float) -> dict[int, int]:
        """Pairs the hands with the known ones, the closest pair first."""
        pairs = []
        for key, old in self.known.items():
            expected = old["wrist"] + old["speed"] * min(t - old["t"], 0.1)
            for i, (label, image, _) in enumerate(hands):
                gap = float(np.linalg.norm(image[0, :2] - expected))
                if gap <= self.REACH:
                    pairs.append((gap + 0.1 * ((label == "Right") != (old["side"] > 0)), key, i))
        found: dict[int, int] = {}
        for _, key, i in sorted(pairs):
            if i not in found and key not in found.values():
                found[i] = key
        return found

    def assign(self, hands: list[tuple[str, np.ndarray, np.ndarray]], t: float):
        self.known = {k: v for k, v in self.known.items() if t - v["t"] < self.FORGET}
        found, out = self._match(hands, t), []
        for i, (label, image, world) in enumerate(hands):
            wrist, key = image[0, :2].copy(), found.get(i)
            if key is None:
                key = self.next_id
                self.next_id += 1
                self.known[key] = {"image": OneEuro(), "world": OneEuro(1.5, 20.0),
                                   "wrist": wrist, "speed": np.zeros(2), "side": 0.0, "t": t}
            entry = self.known[key]
            if t > entry["t"]:
                entry["speed"] = (entry["speed"] + (wrist - entry["wrist"]) / (t - entry["t"])) / 2
            # The model mixes up left and right for a frame now and then, so the hand's history decides.
            entry["side"] = entry["side"] * 0.9 + (1 if label == "Right" else -1)
            entry.update(wrist=wrist, t=t)
            out.append((key, "Right" if entry["side"] > 0 else "Left",
                        entry["image"](image, t), entry["world"](world, t)))
        return out


class Pipeline:
    def __init__(self, camera: int = 0, demo: bool = False, resolution: str = "1080p"):
        self.camera_index, self.demo = camera, demo
        self.size = RESOLUTIONS[resolution]
        self.listeners: set[Callable[[bytes], None]] = set()
        self.lock = threading.Lock()
        self.active = threading.Event()
        self.stopping = threading.Event()
        self.frame_ready = threading.Condition()
        self.frame: tuple[int, float, np.ndarray] | None = None
        self.status, self.message = "starting", "Starting the camera"
        self.extras = Extras()
        self.ready = threading.Event()          # set once a tracker has loaded its model
        self.publish_lock = threading.Lock()    # guards everything on the next two lines
        self.identity, self.published = HandIdentity(), 0
        self.last_t, self.fps = 0.0, 0.0
        self.taken = 0                          # newest frame a tracker took; guarded by frame_ready
        self.room = threading.Semaphore(IN_FLIGHT)
        self.results: queue.Queue[tuple] = queue.Queue()
        self.encoder = ThreadPoolExecutor(2, thread_name_prefix="encoder")
        self.threads = [threading.Thread(target=self._guard, args=(work,), name=name, daemon=True)
                        for name, work in (("capture", self._capture), ("tracking", self._track),
                                           ("finishing", self._finish))]

    # -- lifecycle ---------------------------------------------------------
    def start(self):
        if not self.demo:   # open the camera while the browser is still starting
            self.active.set()
            timer = threading.Timer(WARM_SECONDS, self._rest_if_unused)
            timer.daemon = True
            timer.start()
        for thread in self.threads:
            thread.start()

    def _rest_if_unused(self):
        with self.lock:
            if not self.listeners and not self.stopping.is_set():
                self.active.clear()

    def stop(self):
        self.stopping.set()
        self.active.set()
        with self.frame_ready:
            self.frame_ready.notify_all()
        for thread in self.threads:
            thread.join(timeout=3)
        self.encoder.shutdown(wait=False)
        self.extras.stop()

    def subscribe(self, listener: Callable[[bytes], None]):
        with self.lock:
            self.listeners.add(listener)
            self.active.set()

    def unsubscribe(self, listener: Callable[[bytes], None]):
        with self.lock:
            self.listeners.discard(listener)
        self._rest_if_unused()

    def _guard(self, work):
        try:
            work()
        except Exception as error:  # report it on the page instead of dying silently
            log.exception("The %s worker stopped", threading.current_thread().name)
            self.status = "error"
            self.message = f"The {threading.current_thread().name} worker stopped: {error}"
            while not self.stopping.wait(1):
                self._publish({}, b"")

    def _publish(self, data: dict, jpeg: bytes, mask: bytes = b""):
        """One message holds everything for a frame, so the drawing always matches the picture."""
        head = json.dumps({"status": self.status, "message": self.message, "jpeg": len(jpeg), **data}).encode()
        packet = struct.pack("<I", len(head)) + head + jpeg + mask
        with self.lock:
            listeners = list(self.listeners)
        for listener in listeners:
            listener(packet)

    def _problem(self, message: str):
        self.status, self.message = "camera_error", message
        self._publish({}, b"")

    # -- capture thread ----------------------------------------------------
    def _open(self):
        backends = (cv2.CAP_MSMF, cv2.CAP_DSHOW) if sys.platform == "win32" else (cv2.CAP_ANY,)
        for backend in backends:
            cap = cv2.VideoCapture(self.camera_index, backend)
            if cap.isOpened():
                cap.set(cv2.CAP_PROP_FOURCC, cv2.VideoWriter_fourcc(*"MJPG"))
                cap.set(cv2.CAP_PROP_FRAME_WIDTH, self.size[0])  # a camera gives its best if it has less
                cap.set(cv2.CAP_PROP_FRAME_HEIGHT, self.size[1])
                cap.set(cv2.CAP_PROP_FPS, 30)
                cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
                if cap.read()[0]:
                    return cap
            cap.release()
        return None

    def _capture(self):
        seq = 0
        while not self.stopping.is_set():
            self.active.wait()
            if self.stopping.is_set():
                return
            cap = None
            if not self.demo:
                self.status, self.message = "starting", "Starting the camera"
                self._publish({}, b"")
                cap = self._open()
                if cap is None:
                    self._problem(f"Camera {self.camera_index} could not be opened. Close other apps "
                                  "that use it and check Windows camera privacy settings.")
                    self.stopping.wait(2)
                    continue
            misses = 0
            try:
                while self.active.is_set() and not self.stopping.is_set():
                    if self.demo:
                        time.sleep(1 / 30)
                        frame = demo_frame(960, 540, time.perf_counter())
                    else:
                        ok, frame = cap.read()
                        if not ok:
                            misses += 1
                            if misses > 30:
                                self._problem("The camera stopped sending pictures. Reconnecting.")
                                break
                            time.sleep(0.02)
                            continue
                        misses = 0
                        frame = cv2.flip(frame, 1)
                    seq += 1
                    with self.frame_ready:
                        self.frame = (seq, time.perf_counter(), frame)
                        self.frame_ready.notify_all()
                    if not self.ready.is_set():
                        picture = encode(frame)
                        with self.publish_lock:
                            if seq > self.published:
                                self.published = seq
                                self._send_frame(seq, time.perf_counter(), frame, picture, [], 0)
            finally:
                if cap is not None:
                    cap.release()
                with self.frame_ready:
                    self.frame = None

    # -- tracking thread ---------------------------------------------------
    def _make_detector(self):
        if self.demo:
            return lambda frame, t: demo_hands(t, frame.shape[1] / frame.shape[0])

        mp, tasks, vision = load_mediapipe()
        data = MODEL.read_bytes()
        make = lambda hands: vision.HandLandmarker.create_from_options(vision.HandLandmarkerOptions(
            base_options=tasks.BaseOptions(model_asset_buffer=data),
            running_mode=vision.RunningMode.VIDEO,
            num_hands=hands,
            min_hand_detection_confidence=0.5,
            min_hand_presence_confidence=0.4,   # lower, so a blurred fast hand is kept
            min_tracking_confidence=0.4,
        ))
        to_array = lambda marks: np.array([(m.x, m.y, m.z) for m in marks], dtype=float)

        def reader(model):
            stamp = -1

            def read(image, t):
                nonlocal stamp
                stamp = max(stamp + 1, int(t * 1000))   # the model insists on rising times
                r = model.detect_for_video(image, stamp)
                # Frames are mirrored like a selfie, which makes the model swap left and right.
                return [(SWAP[side[0].category_name], to_array(marks), to_array(world))
                        for side, marks, world in
                        zip(r.handedness, r.hand_landmarks, r.hand_world_landmarks)]
            return read

        search = HandSearch(reader(make(1)), reader(make(2)))

        def detect(frame, t):
            h, w = frame.shape[:2]
            if w > TRACK_WIDTH:
                frame = cv2.resize(frame, (TRACK_WIDTH, round(h * TRACK_WIDTH / w)),
                                   interpolation=cv2.INTER_AREA)
            return search(mp.Image(image_format=mp.ImageFormat.SRGB,
                                   data=cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)), t)

        return detect

    def _track(self):
        detect = self._make_detector()
        with self.lock:
            first = not self.ready.is_set()
            self.ready.set()
        if first and not self.demo:
            self.extras.load()   # in their own threads, so games that need them open at once
        while not self.stopping.is_set():
            if not self.room.acquire(timeout=0.2):
                continue
            with self.frame_ready:      # only now, so it is the newest frame there is
                self.frame_ready.wait_for(
                    lambda: self.stopping.is_set() or (self.frame and self.frame[0] > self.taken),
                    timeout=1)
                current = self.frame
                if self.stopping.is_set() or current is None or current[0] <= self.taken:
                    self.room.release()
                    continue
                self.taken = current[0]
                seq, t, frame = current
                extras = {} if self.demo else self.extras.submit(frame, t)
            jpeg = self.encoder.submit(encode, frame)
            began = time.perf_counter()
            found = detect(frame, t)
            took = (time.perf_counter() - began) * 1000
            self.results.put((seq, t, frame, jpeg, extras, found, took))

    # -- finishing thread --------------------------------------------------
    def _finish(self):
        """Waits for the picture and the extra models, so the tracker never has to."""
        while not self.stopping.is_set():
            try:
                seq, t, frame, jpeg, extras, found, took = self.results.get(timeout=0.2)
            except queue.Empty:
                continue
            try:
                picture = jpeg.result()
                more = {name: job.result() for name, job in extras.items()}
                with self.publish_lock:
                    if seq <= self.published:   # a newer frame overtook this one
                        continue
                    self.published = seq
                    hands = [{"id": key, **analyze(image, world, label)}
                             for key, label, image, world in self.identity.assign(found, t)]
                    self._send_frame(seq, t, frame, picture, hands, took, more)
            finally:
                self.room.release()

    def _send_frame(self, seq, t, frame, picture, hands, took, more=None):
        if self.last_t:
            self.fps = self.fps * 0.9 + 0.1 / max(t - self.last_t, 1e-3)
        self.last_t = t
        self.status, self.message = "ok", ""
        more = more or {}
        h, w = frame.shape[:2]
        self._publish({"seq": seq, "t": round(t, 4), "w": w, "h": h, "fps": round(self.fps, 1), "ms": round(took, 1),
                       "demo": self.demo, "tracking": self.ready.is_set(), "hands": hands, "face": more.get("face"), "pose": more.get("pose"),
                       "problem": self.extras.problem()}, picture, more.get("person") or b"")
