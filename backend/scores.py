"""Best scores, saved to disk by a background thread so games never wait on a file."""
from __future__ import annotations

import json
import logging
import os
import queue
import threading
from pathlib import Path

log = logging.getLogger("handplay")


class ScoreStore:
    def __init__(self, path: Path):
        self.path = path
        self.lock = threading.Lock()
        self.best: dict[str, int] = {}
        try:
            self.best = {str(k): int(v) for k, v in json.loads(path.read_text("utf-8")).items()}
        except FileNotFoundError:
            pass
        except (ValueError, AttributeError, TypeError):
            log.warning("%s is not readable; starting with no saved scores", path)
        self.jobs: queue.Queue = queue.Queue()
        self.thread = threading.Thread(target=self._writer, name="scores", daemon=True)
        self.thread.start()

    def submit(self, game: str, score: int) -> dict:
        with self.lock:
            record = score > self.best.get(game, 0)
            if record:
                self.best[game] = score
                self.jobs.put(dict(self.best))
            return {"best": self.best.get(game, 0), "record": record}

    def all(self) -> dict[str, int]:
        with self.lock:
            return dict(self.best)

    def close(self):
        self.jobs.put(None)
        self.thread.join(timeout=3)

    def _writer(self):
        while (data := self.jobs.get()) is not None:
            try:
                self.path.parent.mkdir(parents=True, exist_ok=True)
                temp = self.path.with_suffix(".tmp")
                temp.write_text(json.dumps(data, indent=2), "utf-8")
                os.replace(temp, self.path)
            except OSError:
                log.exception("Could not save scores")
