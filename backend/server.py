"""Web server: serves the page, streams tracking results, stores best scores."""
from __future__ import annotations

import asyncio
import json
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .pipeline import Pipeline
from .scores import ScoreStore

ROOT = Path(__file__).resolve().parent.parent
LOCAL_HOSTS = ["127.0.0.1", "localhost"]


class ScoreIn(BaseModel):
    game: Literal["fruit", "space", "rps", "lab", "snack", "pose"]
    score: int = Field(ge=0, le=10_000_000)


def same_origin(ws: WebSocket) -> bool:
    """Only our own page may open the camera stream, not other sites in the browser."""
    origin = urlsplit(ws.headers.get("origin", ""))
    return origin.hostname in LOCAL_HOSTS and origin.netloc == ws.headers.get("host")


def create_app(camera: int = 0, demo: bool = False, resolution: str = "1080p",
               scores_path: Path | None = None) -> FastAPI:
    pipeline = Pipeline(camera, demo, resolution)
    scores = ScoreStore(scores_path or ROOT / "data" / ("demo-scores.json" if demo else "scores.json"))

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        pipeline.start()
        yield
        await asyncio.to_thread(pipeline.stop)
        await asyncio.to_thread(scores.close)

    app = FastAPI(title="Handplay", lifespan=lifespan, docs_url=None, redoc_url=None)
    app.state.pipeline = pipeline
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=LOCAL_HOSTS)

    @app.middleware("http")
    async def caching(request, call_next):
        response = await call_next(request)
        # Models and pictures hardly ever change: the browser may use its copy at once and check later.
        keep = response.status_code in (200, 304) and request.url.path.startswith(("/assets/", "/vendor/", "/fonts/"))
        response.headers["Cache-Control"] = "max-age=600, stale-while-revalidate=2592000" if keep else "no-cache"
        return response

    @app.get("/api/scores")
    def get_scores():
        return scores.all()

    @app.post("/api/scores")
    def post_score(item: ScoreIn):
        return scores.submit(item.game, item.score)

    @app.websocket("/ws")
    async def stream(ws: WebSocket):
        if not same_origin(ws):
            await ws.close(code=1008)
            return
        await ws.accept()
        loop, ready = asyncio.get_running_loop(), asyncio.Event()
        latest: list[bytes] = []

        def store(packet: bytes):  # a slow page skips frames instead of falling behind
            latest[:] = [packet]
            ready.set()

        def listener(packet: bytes):
            if not loop.is_closed():
                loop.call_soon_threadsafe(store, packet)

        async def send():
            while True:
                await ready.wait()
                ready.clear()
                await ws.send_bytes(latest[0])

        async def receive():
            while True:   # the page says which extra models its current game needs
                try:
                    needs = json.loads(await ws.receive_text())["need"]
                    pipeline.extras.want(listener, [str(name) for name in needs])
                except (ValueError, KeyError, TypeError):
                    continue

        pipeline.subscribe(listener)
        tasks = [asyncio.create_task(send()), asyncio.create_task(receive())]
        try:
            done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
            for task in done:
                error = task.exception()
                if error and not isinstance(error, (WebSocketDisconnect, RuntimeError)):
                    raise error
        finally:
            pipeline.extras.want(listener, None)
            pipeline.unsubscribe(listener)
            for task in tasks:   # no waiting here: this may itself be running because of a cancel
                task.add_done_callback(lambda t: t.cancelled() or t.exception())
                task.cancel()

    app.mount("/", StaticFiles(directory=ROOT / "frontend", html=True), name="frontend")
    return app
