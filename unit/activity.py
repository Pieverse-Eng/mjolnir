"""Holds the agent awake for one run: a run lease through the TEE supervisor.

The TEE supervisor serves an activity socket
(`HERMES_LIFECYCLE_SCHEDULE_ACTIVITY_SOCKET`, enabled with
`TENANT_RUNTIME_RUN_LEASE_REPORTING_ENABLED=true`): `start` makes the
supervisor open and keep alive a run lease, so the agent is not stopped as
idle while a run is in progress, and `finish` ends it. The plugin opens one
stream per run and closes it after `finish`, so the socket's single stream is
free between runs.
"""

from __future__ import annotations

import json
import os
import socket
import uuid
from typing import Optional

PROTOCOL_VERSION = 1
TIMEOUT_SECONDS = 15.0
MAX_RESPONSE_BYTES = 4096


class ActivityUnavailable(Exception):
    """The supervisor did not grant the run lease."""


class RunActivity:
    def __init__(self, socket_path: str, timeout: float = TIMEOUT_SECONDS):
        self._socket_path = socket_path
        self._timeout = timeout
        self._connection: Optional[socket.socket] = None
        self._handle: Optional[str] = None

    def _request(self, operation: str, **fields: str) -> dict:
        assert self._connection is not None
        request = {"version": PROTOCOL_VERSION, "operation": operation, "requestId": str(uuid.uuid4()), **fields}
        self._connection.sendall((json.dumps(request, sort_keys=True, separators=(",", ":")) + "\n").encode())
        buffer = b""
        while b"\n" not in buffer:
            chunk = self._connection.recv(MAX_RESPONSE_BYTES)
            if not chunk or len(buffer) + len(chunk) > MAX_RESPONSE_BYTES:
                raise ActivityUnavailable()
            buffer += chunk
        try:
            response = json.loads(buffer.split(b"\n", 1)[0])
        except ValueError:
            raise ActivityUnavailable() from None
        if not isinstance(response, dict) or response.get("ok") is not True:
            raise ActivityUnavailable()
        return response

    def start(self) -> None:
        try:
            self._connection = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
            self._connection.settimeout(self._timeout)
            self._connection.connect(self._socket_path)
            handle = self._request("start", admissionId=str(uuid.uuid4())).get("activityHandle")
        except (OSError, ActivityUnavailable):
            self.close()
            raise ActivityUnavailable() from None
        if not isinstance(handle, str) or len(handle) != 43:
            self.close()
            raise ActivityUnavailable()
        self._handle = handle

    def finish(self) -> None:
        try:
            if self._handle is not None and self._connection is not None:
                self._request("finish", activityHandle=self._handle)
        except (OSError, ActivityUnavailable):
            pass  # closing the stream ends the run on the supervisor too
        finally:
            self._handle = None
            self.close()

    def close(self) -> None:
        if self._connection is not None:
            try:
                self._connection.close()
            except OSError:
                pass
            self._connection = None


def run_activity() -> Optional[RunActivity]:
    """The unit's run lease, or None where the unit reports no run leases (local tests)."""
    if os.environ.get("TENANT_RUNTIME_RUN_LEASE_REPORTING_ENABLED") != "true":
        return None
    # Reporting on with no usable socket is a broken unit: `start` then fails.
    return RunActivity(os.environ.get("HERMES_LIFECYCLE_SCHEDULE_ACTIVITY_SOCKET", ""))
