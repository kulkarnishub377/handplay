"""Hides the known chatter that MediaPipe and TensorFlow Lite print straight to file descriptor 2.

Only console output is filtered. Every line that is not recognised is passed on unchanged.
"""
from __future__ import annotations

import atexit
import os
import re
import sys
import threading

# Google's native log format: level letter, 0000, time, thread, file.cc:line]
_GLOG = re.compile(r"([IWEF])0000 00:00:\d+\.\d+\s+\d+ \S+\.cc:\d+\] ")
_NOISE = re.compile(
    r"INFO: Created TensorFlow Lite XNNPACK delegate for CPU\."
    r"|WARNING: All log messages before absl::InitializeLog\(\) is called are written to STDERR"
    r"|=== Source Location Trace"
    r"|\s*wireless/android/play/playlog/\S+\.cc:\d+\s*$")

_stop = None


def is_noise(line: str) -> bool:
    log = _GLOG.match(line)
    if not log:
        return bool(_NOISE.match(line))
    level = log.group(1)
    # An error may be a real problem, unless it is only the failed usage report.
    return level in "IW" or (level == "E" and "clearcut" in line.lower())


def _write(fd: int, data: bytes):
    try:
        while data:
            data = data[os.write(fd, data):]
    except OSError:
        pass  # the terminal has gone


def _pass_on(fd: int, line: bytes):
    try:
        if is_noise(line.decode("utf-8", "replace")):
            return
    except Exception:
        pass  # if in doubt, show the line
    _write(fd, line)


def _pump(source: int, target: int, rest: bytearray):
    # Must keep reading whatever happens, or native code would block on a full pipe.
    while True:
        try:
            data = os.read(source, 65536)
        except OSError:
            break
        if not data:
            break
        rest += data
        *lines, tail = bytes(rest).split(b"\n")
        rest[:] = tail
        for line in lines:
            _pass_on(target, line + b"\n")
    if rest:
        _pass_on(target, bytes(rest))
        rest.clear()
    os.close(source)


def install():
    """Starts filtering. Call before MediaPipe is loaded. Does nothing if it cannot."""
    global _stop
    if _stop:
        return
    try:
        old = sys.stderr
        old.flush()
        terminal = os.dup(2)
        read_end, write_end = os.pipe()
        # Python's own messages keep going straight to the terminal, past the filter.
        new = open(terminal, "w", buffering=1, encoding=old.encoding, errors=old.errors, closefd=False)
        os.dup2(write_end, 2)
        os.close(write_end)
    except (OSError, AttributeError, ValueError):
        return  # no usable stderr: leave things as they are
    sys.stderr = new
    rest = bytearray()
    thread = threading.Thread(target=_pump, args=(read_end, terminal, rest), daemon=True)
    thread.start()

    def finish():
        try:
            new.flush()
        except (OSError, ValueError):
            pass
        os.dup2(terminal, 2)  # closes the pipe, so the thread reads what is left and ends
        thread.join(2)
        if thread.is_alive() and rest:  # something else still holds the pipe open
            _pass_on(terminal, bytes(rest))

    _stop = finish
    atexit.register(stop)


def stop():
    """Writes out anything still waiting. Needed before os._exit, which skips atexit."""
    global _stop
    finish, _stop = _stop, None
    if finish:
        finish()
