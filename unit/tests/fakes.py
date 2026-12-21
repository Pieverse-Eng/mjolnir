"""Loopback stand-ins for launchpad, Jev and the model gateway, recording every request."""

from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Callable

Route = Callable[[str, str, Any], tuple[int, Any]]


class FakeServer:
    def __init__(self, route: Route):
        self.requests: list[dict] = []
        server = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                return

            def _handle(self, method: str):
                length = int(self.headers.get("content-length") or 0)
                raw = self.rfile.read(length) if length else b""
                body = json.loads(raw) if raw else None
                server.requests.append(
                    {"method": method, "path": self.path, "headers": dict(self.headers), "body": body, "raw": raw}
                )
                status, answer = route(method, self.path, body)
                if status == "hang":
                    import time

                    time.sleep(answer)
                    status, answer = 200, {}
                retry_after = answer.pop("__retry_after", None) if isinstance(answer, dict) else None
                data = json.dumps(answer).encode() if not isinstance(answer, bytes) else answer
                self.send_response(status)
                if retry_after is not None:
                    self.send_header("retry-after", retry_after)
                self.send_header("content-type", "application/json")
                self.send_header("content-length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def do_GET(self):
                self._handle("GET")

            def do_POST(self):
                self._handle("POST")

        self._server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self._server.server_address[1]}"
        threading.Thread(target=self._server.serve_forever, daemon=True).start()

    def close(self):
        self._server.shutdown()
        self._server.server_close()

    def all_bytes(self) -> bytes:
        return b"\n".join(
            r["raw"] + json.dumps(r["headers"]).encode() + r["path"].encode() for r in self.requests
        )


TOOLS = [
    {
        "name": "post_update",
        "description": "Publish a public update.",
        "parameters": {
            "type": "object",
            "properties": {"text": {"type": "string"}, "tone": {"type": "string", "enum": ["calm", "bold"]}},
        },
    },
    {
        "name": "buyback",
        "description": "Buy back the coin.",
        "parameters": {
            "type": "object",
            "properties": {
                "amountBnb": {"type": "string"},
                "mode": {"type": "string", "enum": ["market", "twap"]},
                "recipient": {"type": "string"},
            },
        },
    },
]


def launchpad_route(not_active: bool = False) -> Route:
    def route(method, path, body):
        if method == "GET" and path == "/v1/tools":
            return 200, {"tools": TOOLS}
        if not_active and "/tools/" in path:
            return 409, {"error": "run_not_active"}
        if "/tools/" in path:
            return 200, {"result": "ok"}
        return 200, {"ok": True}

    return route


def jev_route(levels: Callable[[dict], dict[str, float]]) -> Route:
    def route(method, path, body):
        return 200, {"model": body["model"], "answers": {k: {"score": v} for k, v in levels(body).items()}}

    return route
