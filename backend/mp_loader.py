"""Loads MediaPipe without the plotting and microphone libraries it pulls in.

MediaPipe imports matplotlib and sounddevice at start-up for features this app never
uses, which takes seconds. Empty stand-ins replace them while MediaPipe loads.
"""
from __future__ import annotations

import sys
import threading
import types

UNUSED = ("matplotlib", "matplotlib.pyplot", "sounddevice")
_lock = threading.Lock()


def load_mediapipe():
    """Returns (mediapipe, tasks, vision). Safe to call from several threads."""
    with _lock:
        if "mediapipe" not in sys.modules:
            stand_ins = {name: types.ModuleType(name) for name in UNUSED if name not in sys.modules}
            if "matplotlib" in stand_ins and "matplotlib.pyplot" in stand_ins:
                stand_ins["matplotlib"].pyplot = stand_ins["matplotlib.pyplot"]
            sys.modules.update(stand_ins)
            try:
                from mediapipe.tasks.python import vision  # noqa: F401
            except Exception:
                # A future version may need the real ones: forget this attempt, load normally below.
                for name in [m for m in sys.modules if m.split(".")[0] == "mediapipe"]:
                    del sys.modules[name]
            finally:
                for name, module in stand_ins.items():
                    if sys.modules.get(name) is module:
                        del sys.modules[name]
        import mediapipe
        from mediapipe.tasks import python as tasks
        from mediapipe.tasks.python import vision
        return mediapipe, tasks, vision
