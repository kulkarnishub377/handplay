"""Asks Windows to run this program at full speed.

While you play, the browser is in front and Python is in the background. Windows then slows
Python down and lets other programs go first, which makes the hands lag behind.
"""
from __future__ import annotations

import ctypes
import sys

ABOVE_NORMAL = 0x8000
POWER_THROTTLING = 4            # ProcessPowerThrottling
NO_SLOWING = (1, 0x1 | 0x4, 0)  # version; control speed and timer; switch both kinds of slowing off


def raise_priority() -> bool:
    """Returns whether the priority was raised. The game also works without it."""
    if sys.platform != "win32":
        return False
    from ctypes import wintypes
    try:
        kernel = ctypes.WinDLL("kernel32", use_last_error=True)
        kernel.GetCurrentProcess.restype = wintypes.HANDLE
        kernel.SetPriorityClass.argtypes = [wintypes.HANDLE, wintypes.DWORD]
        kernel.SetProcessInformation.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD]
        me, state = kernel.GetCurrentProcess(), (wintypes.ULONG * 3)(*NO_SLOWING)
        kernel.SetProcessInformation(me, POWER_THROTTLING, state, ctypes.sizeof(state))
        return bool(kernel.SetPriorityClass(me, ABOVE_NORMAL))
    except (OSError, AttributeError):   # an older Windows without these settings
        return False
