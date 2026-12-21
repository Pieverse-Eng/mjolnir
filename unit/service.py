"""The unit-side service of a launchpad agent, started once per Hermes gateway.

- A loopback listener, `127.0.0.1:18796` (`HERMES_LAUNCHPAD_RUN_PORT`),
  takes `POST /v1/launchpad/runs` from the TEE supervisor, which delivers
  each run there: 202 queued, 200 for a run id already taken
  (redelivery), 503 while the queue is full (the supervisor retries). Runs
  execute one at a time on a worker thread.
- The ready probe calls `GET {LAUNCHPAD_TOOLS_URL}/v1/tools` until it
  answers, retrying while launchpad is down.

Settings come from the unit's environment (`LAUNCHPAD_TOOLS_URL`,
`LAUNCHPAD_AGENT_TOKEN`, `LAUNCHPAD_JEV_API_KEY`, from the agent's sealed
configuration) and the managed Hermes `config.yaml` layer
(`$HERMES_MANAGED_DIR`, `providers.pieverse`: the model gateway's URL and the
coin's key), never the user's own `config.yaml`.
"""

from __future__ import annotations

import json
import logging
import os
import queue
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Callable, Optional

from .gate import LaunchpadUnavailable, fetch_tools
from .jev import JevClient
from .memory import MemoryStore, NoteStore
from .runner import Settings, execute

logger = logging.getLogger("pieverse_launchpad")

RUN_PORT = 18796
RUN_PATH = "/v1/launchpad/runs"
MAX_RUN_BYTES = 2 * 1024 * 1024
QUEUE_SIZE = 8
SEEN_RUNS = 512
# Test-only endpoint overrides. The unit's image build fails if this file
# exists; only a local harness overlays it.
TEST_ENDPOINTS = Path(__file__).with_name("test-endpoints.json")


def hermes_home() -> Path:
    return Path(os.environ.get("HERMES_HOME") or Path.home() / ".hermes")


def managed_config(home: Path) -> Path:
    """The managed Hermes config layer (`HERMES_MANAGED_DIR`), not the user's own."""
    return Path(os.environ.get("HERMES_MANAGED_DIR") or home / ".platform") / "config.yaml"


def read_settings(home: Path) -> Settings:
    gateway_url = gateway_key = None
    try:
        import yaml  # Hermes's own dependency

        config = yaml.safe_load(managed_config(home).read_text(encoding="utf-8")) or {}
        provider = ((config.get("providers") or {}).get("pieverse")) or {}
        gateway_url = provider.get("base_url") if isinstance(provider.get("base_url"), str) else None
        gateway_key = provider.get("api_key") if isinstance(provider.get("api_key"), str) else None
    except Exception as error:
        logger.warning("launchpad: Hermes config unreadable (%s)", type(error).__name__)
    return Settings(
        tools_url=os.environ.get("LAUNCHPAD_TOOLS_URL") or None,
        token=os.environ.get("LAUNCHPAD_AGENT_TOKEN") or None,
        jev_key=os.environ.get("LAUNCHPAD_JEV_API_KEY") or None,
        gateway_url=gateway_url,
        gateway_key=gateway_key,
    )


def jev_factory() -> Callable[[str], JevClient]:
    if TEST_ENDPOINTS.exists():
        url = json.loads(TEST_ENDPOINTS.read_text(encoding="utf-8")).get("jevUrl")
        if isinstance(url, str) and url:
            logger.warning("launchpad: test Jev endpoint in use")
            return lambda key: JevClient(key, url=url)
    return JevClient


class SeenRuns:
    def __init__(self, path: Path):
        self._path = path
        self._lock = threading.Lock()
        try:
            loaded = json.loads(path.read_text(encoding="utf-8"))
            self._ids = [i for i in loaded if isinstance(i, int)] if isinstance(loaded, list) else []
        except (FileNotFoundError, ValueError):
            self._ids = []

    def take(self, run_id: int) -> bool:
        """Record a run id; False when it was already taken."""
        with self._lock:
            if run_id in self._ids:
                return False
            self._ids = (self._ids + [run_id])[-SEEN_RUNS:]
            self._path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            temporary = self._path.with_suffix(".tmp")
            temporary.write_text(json.dumps(self._ids), encoding="utf-8")
            os.replace(temporary, self._path)
            return True

    def forget(self, run_id: int) -> None:
        with self._lock:
            self._ids = [i for i in self._ids if i != run_id]


class LaunchpadService:
    def __init__(self, home: Path, *, port: int = RUN_PORT, probe_interval: float = 5.0):
        self._home = home
        self._port = port
        self._probe_interval = probe_interval
        self._runs: "queue.Queue[dict]" = queue.Queue(QUEUE_SIZE)
        self._seen = SeenRuns(home / "launchpad" / "runs.json")
        self._memory = MemoryStore(home / "launchpad" / "private-memory.txt")
        self._notes = NoteStore(home / "launchpad" / "opened-notes.json")
        self.server: Optional[ThreadingHTTPServer] = None
        self.ready = threading.Event()

    def start(self) -> bool:
        service = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, format: str, *args: Any) -> None:  # no request logs
                return

            def _answer(self, status: int, body: dict) -> None:
                data = json.dumps(body).encode()
                self.send_response(status)
                self.send_header("content-type", "application/json")
                self.send_header("content-length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def do_POST(self) -> None:  # noqa: N802
                if self.path != RUN_PATH:
                    return self._answer(404, {"error": "not_found"})
                length = int(self.headers.get("content-length") or 0)
                if length <= 0 or length > MAX_RUN_BYTES:
                    return self._answer(413, {"error": "payload_too_large"})
                try:
                    run = json.loads(self.rfile.read(length))
                except ValueError:
                    return self._answer(400, {"error": "invalid_json"})
                run_id = run.get("runId") if isinstance(run, dict) else None
                if not isinstance(run_id, int) or isinstance(run_id, bool):
                    return self._answer(400, {"error": "invalid_run"})
                if not service._seen.take(run_id):
                    return self._answer(200, {"status": "duplicate"})
                try:
                    service._runs.put_nowait(run)
                except queue.Full:
                    service._seen.forget(run_id)
                    return self._answer(503, {"error": "busy"})
                return self._answer(202, {"status": "queued"})

        try:
            self.server = ThreadingHTTPServer(("127.0.0.1", self._port), Handler)
        except OSError:
            # Another process of this unit (a Hermes CLI command) loaded the plugin.
            return False
        threading.Thread(target=self.server.serve_forever, name="launchpad-runs", daemon=True).start()
        threading.Thread(target=self._work, name="launchpad-worker", daemon=True).start()
        threading.Thread(target=self._probe, name="launchpad-ready", daemon=True).start()
        return True

    def _work(self) -> None:
        while True:
            run = self._runs.get()
            try:
                execute(
                    run,
                    read_settings(self._home),
                    self._memory,
                    note_store=self._notes,
                    jev_factory=jev_factory(),
                )
            except Exception as error:
                logger.error("launchpad run failed: %s", type(error).__name__)

    def _probe(self) -> None:
        delay = self._probe_interval
        while not self.ready.is_set():
            settings = read_settings(self._home)
            if settings.tools_url and settings.token:
                try:
                    fetch_tools(settings.tools_url, settings.token)
                    self.ready.set()
                    logger.info("launchpad: tools reachable")
                    return
                except LaunchpadUnavailable as failure:
                    logger.warning("launchpad: tools unavailable (status %s)", failure.status)
            time.sleep(delay)
            delay = min(60.0, delay * 2)
