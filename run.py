"""Start Handplay:  python run.py  [--camera 1] [--resolution 4k] [--port 8000] [--demo] [--no-browser]"""
from __future__ import annotations

import argparse
import hashlib
import socket
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MODEL = ROOT / "models" / "hand_landmarker.task"
MODEL_URL = ("https://storage.googleapis.com/mediapipe-models/hand_landmarker/"
             "hand_landmarker/float16/1/hand_landmarker.task")
MODEL_SHA256 = "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1"


def ensure_model():
    if MODEL.exists() and hashlib.sha256(MODEL.read_bytes()).hexdigest() == MODEL_SHA256:
        return
    print("Downloading the hand tracking model (7.8 MB)...")
    try:
        with urllib.request.urlopen(MODEL_URL, timeout=60) as response:
            data = response.read()
    except OSError as error:
        sys.exit(f"Could not download the model: {error}\nDownload it by hand from\n  {MODEL_URL}"
                 f"\nand save it as\n  {MODEL}")
    if hashlib.sha256(data).hexdigest() != MODEL_SHA256:
        sys.exit("The downloaded model is damaged or has changed, so it was not saved.")
    MODEL.parent.mkdir(exist_ok=True)
    MODEL.write_bytes(data)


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
    args = parser.parse_args()

    if not args.demo:
        # The tracking library is the slowest to load, so start on it before anything else.
        threading.Thread(target=preload_tracking, daemon=True).start()
    try:
        import uvicorn
        from backend.server import create_app
    except ImportError as error:
        sys.exit(f"Missing library: {error.name}\nRun:  python -m pip install -r requirements.txt")

    if not args.demo:
        ensure_model()
    port = next((p for p in range(args.port, args.port + 20) if port_is_free(p)), None)
    if port is None:
        sys.exit(f"No free port between {args.port} and {args.port + 19}.")
    url = f"http://127.0.0.1:{port}"
    print(f"\n  Handplay is running at {url}\n  Press Ctrl+C to stop.\n", flush=True)
    if not args.no_browser:
        threading.Thread(target=open_when_ready, args=(url, port), daemon=True).start()
    uvicorn.run(create_app(args.camera, args.demo, args.resolution), host="127.0.0.1", port=port,
                log_level="warning", timeout_graceful_shutdown=2)


if __name__ == "__main__":
    main()
