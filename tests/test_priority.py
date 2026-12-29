import subprocess
import sys


def test_priority_is_raised_on_windows_only():
    # In a program of its own, so the other tests keep their normal priority.
    code = "from backend.priority import raise_priority; print(raise_priority())"
    out = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, check=True).stdout
    assert out.strip() == str(sys.platform == "win32")
