import subprocess
import sys
from pathlib import Path

import pytest

from backend.quiet import is_noise

ROOT = Path(__file__).resolve().parent.parent
STAMP = "0000 00:00:1766920000.123456   12345 "


@pytest.mark.parametrize("line", [
    "W" + STAMP + "inference_feedback_manager.cc:114] Feedback manager requires a model with a single signature",
    "I" + STAMP + "gl_context.cc:369] GL version: 3.2",
    "E" + STAMP + "portable_clearcut_uploader.cc:123] Failed to send to clearcut: UNAVAILABLE",
    "INFO: Created TensorFlow Lite XNNPACK delegate for CPU.",
    "WARNING: All log messages before absl::InitializeLog() is called are written to STDERR",
    "=== Source Location Trace: ===",
    "wireless/android/play/playlog/portable/portable_clearcut_uploader.cc:123\r\n",
])
def test_noise_is_hidden(line):
    assert is_noise(line)


@pytest.mark.parametrize("line", [
    "E" + STAMP + "calculator_graph.cc:900] Graph has errors",
    "F" + STAMP + "check.cc:10] Check failed",
    "F" + STAMP + "portable_clearcut_uploader.cc:5] Check failed",
    "INFO: something else",
    "Traceback (most recent call last):",
    "camera 0 could not be opened",
    "",
])
def test_other_lines_are_shown(line):
    assert not is_noise(line)


@pytest.mark.parametrize("ending", ["", "quiet.stop(); os._exit(1)"])
def test_native_writes_are_filtered(ending):
    noise = "W" + STAMP + "gl_context.cc:1] hidden\n"
    script = "\n".join([
        "import os",
        "from backend import quiet",
        "quiet.install()",
        f"os.write(2, {noise.encode()!r})",
        "os.write(2, b'real problem\\n')",
        "os.write(2, b'no newline')",
        ending or "raise ValueError('boom')",
    ])
    result = subprocess.run([sys.executable, "-c", script], cwd=ROOT, capture_output=True, timeout=60)
    errors = result.stderr.decode()
    assert result.returncode == 1
    assert "real problem" in errors and "no newline" in errors
    assert "hidden" not in errors
    if not ending:
        assert "Traceback" in errors and "ValueError: boom" in errors
