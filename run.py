"""Start Handplay:  python run.py  [--camera 1] [--resolution 4k] [--port 8000] [--demo] [--no-browser] [--verbose]"""
from __future__ import annotations

import argparse
import hashlib
import os
import socket
import sys
import threading
import time
import urllib.request
import webbrowser
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from backend import priority, quiet

# Must be set before OpenCV loads: without it the Windows camera driver can take ~10 s to open.
os.environ.setdefault("OPENCV_VIDEOIO_MSMF_ENABLE_HW_TRANSFORMS", "0")
ROOT = Path(__file__).resolve().parent
MODELS = ROOT / "models"
SOURCE = "https://storage.googleapis.com/mediapipe-models/"
# file name: (address, checksum)
FILES = {
    "hand_landmarker.task": (
        "hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
        "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1"),
    "face_landmarker.task": (
        "face_landmarker/face_landmarker/float16/1/face_landmarker.task",
        "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff"),
    "pose_landmarker_full.task": (
        "pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task",
        "5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1"),
    "selfie_segmenter.tflite": (
        "image_segmenter/selfie_segmenter/float16/1/selfie_segmenter.tflite",
        "191ac9529ae506ee0beefa6b2c945a172dab9d07d1e802a290a4e4038226658b"),
}


def is_good(name: str) -> bool:
    path = MODELS / name
    return path.exists() and hashlib.sha256(path.read_bytes()).hexdigest() == FILES[name][1]


def fetch(name: str) -> str:
    """Downloads one model. Returns an error message, or nothing if it worked."""
    address, checksum = FILES[name]
    try:
        with urllib.request.urlopen(SOURCE + address, timeout=60) as response:
            data = response.read()
    except OSError as error:
        return f"{name}: {error}\n  Download it by hand from {SOURCE + address}\n  and save it in {MODELS}"
    if hashlib.sha256(data).hexdigest() != checksum:
        return f"{name}: the download is damaged or has changed, so it was not saved."
    (MODELS / name).write_bytes(data)
    return ""


def ensure_models():
    missing = [name for name in FILES if not is_good(name)]
    if not missing:
        return
    print(f"Downloading {len(missing)} AI model(s), about 21 MB in all...", flush=True)
    MODELS.mkdir(exist_ok=True)
    with ThreadPoolExecutor(len(missing)) as pool:
        problems = [p for p in pool.map(fetch, missing) if p]
    if problems:
        message = "Some models could not be downloaded:\n" + "\n".join(problems)
        if not is_good("hand_landmarker.task"):
            sys.exit(message)
        print(message + "\nThe games that need them will not work.", flush=True)


def port_is_free(port: int) -> bool:
    with socket.socket() as s:
        try:
            s.bind(("127.0.0.1", port))
            return True
        except OSError:
            return False


def open_when_ready(url: str, port: int):
    for _ in range(100):
        try:
            socket.create_connection(("127.0.0.1", port), 0.3).close()
            webbrowser.open(url)
            return
        except OSError:
            time.sleep(0.1)


def preload_tracking():
    try:
        from backend.mp_loader import load_mediapipe
        load_mediapipe()
    except ImportError:
        pass  # the tracking workers report this on the page


def main():
    parser = argparse.ArgumentParser(description="Handplay: webcam hand games")
    parser.add_argument("--camera", type=int, default=0, help="camera number (default 0)")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--resolution", choices=["720p", "1080p", "4k"], default="1080p",
                        help="highest video size to ask the camera for (default 1080p)")
    parser.add_argument("--demo", action="store_true", help="simulated hands, no webcam")
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--verbose", action="store_true", help="show all of MediaPipe's console messages")
    args = parser.parse_args()

    if not args.verbose:
        quiet.install()  # before MediaPipe loads
    priority.raise_priority()
    if not args.demo:
        # The tracking library is the slowest to load, so start on it before anything else.
        threading.Thread(target=preload_tracking, daemon=True).start()
    try:
        import uvicorn
        from backend.server import create_app
    except ImportError as error:
        sys.exit(f"Missing library: {error.name}\nRun:  python -m pip install -r requirements.txt")

    if not args.demo:
        ensure_models()
    port = next((p for p in range(args.port, args.port + 20) if port_is_free(p)), None)
    if port is None:
        sys.exit(f"No free port between {args.port} and {args.port + 19}.")
    url = f"http://127.0.0.1:{port}"
    print(f"\n  Handplay is running at {url}\n  Press Ctrl+C to stop.\n", flush=True)
    if not args.no_browser:
        threading.Thread(target=open_when_ready, args=(url, port), daemon=True).start()
    uvicorn.run(create_app(args.camera, args.demo, args.resolution), host="127.0.0.1", port=port,
                ws_per_message_deflate=False,   # the pictures are compressed already
                log_level="warning", timeout_graceful_shutdown=2)
    # Everything is saved and closed by now. Leaving at once skips MediaPipe's noisy clean-up.
    sys.stdout.flush()
    quiet.stop()
    os._exit(0)


if __name__ == "__main__":
    main()
