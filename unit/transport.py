"""Small JSON-over-HTTP helpers shared by the plugin's three clients.

Redirects are refused: a 3xx answer is returned as its status, never
followed, so a bearer token or a request body cannot be carried to another
host. Errors carry the HTTP status only; a response body is read only on
success and never logged.
"""

from __future__ import annotations

import json
import urllib.error
import urllib.request
from typing import Any, Optional


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: D401
        return None


_OPENER = urllib.request.build_opener(_NoRedirect())

# HTTP front ends may answer urllib's default `Python-urllib/3.x` agent with
# 403, so every request names the product.
USER_AGENT = "pieverse-launchpad-agent/1.0"


class HttpFailure(Exception):
    """A request that did not answer 2xx. `status` is 0 for a network failure or timeout."""

    def __init__(self, status: int):
        super().__init__(f"http {status}")
        self.status = status
        self.body: Optional[dict] = None
        # `Retry-After` in seconds, when the answer named one.
        self.retry_after: Optional[float] = None

    @property
    def transient(self) -> bool:
        """A network error, timeout, 429 or 5xx: the request may be sent again."""
        return self.status in (0, 429) or self.status >= 500


def _retry_after(value: Optional[str]) -> Optional[float]:
    try:
        seconds = float(value) if value is not None else None
    except ValueError:
        return None
    return seconds if seconds is not None and 0 <= seconds <= 3600 else None


def request_json(
    method: str,
    url: str,
    *,
    headers: dict[str, str],
    body: Any = None,
    timeout: float,
) -> Any:
    data = None if body is None else json.dumps(body, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("user-agent", USER_AGENT)
    for name, value in headers.items():
        req.add_header(name, value)
    if data is not None:
        req.add_header("content-type", "application/json")
    try:
        with _OPENER.open(req, timeout=max(0.5, timeout)) as response:
            status = response.status
            raw = response.read(8 * 1024 * 1024)
    except urllib.error.HTTPError as error:
        failure = HttpFailure(error.code)
        failure.retry_after = _retry_after(error.headers.get("Retry-After") if error.headers else None)
        # A small JSON error body is parsed for its code only (`run_not_active`).
        try:
            parsed = json.loads(error.read(4096) or b"null")
            if isinstance(parsed, dict):
                failure.body = {"error": parsed.get("error")} if isinstance(parsed.get("error"), str) else None
        except Exception:
            pass
        raise failure from None
    except Exception:
        raise HttpFailure(0) from None
    if status < 200 or status >= 300:
        raise HttpFailure(status)
    try:
        return json.loads(raw or b"null")
    except ValueError:
        raise HttpFailure(status) from None
