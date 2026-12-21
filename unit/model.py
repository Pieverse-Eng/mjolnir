"""The run's model: the model gateway's chat completions with the coin's key.

The base URL and key are the unit's `providers.pieverse` (the managed
Hermes `config.yaml` layer), the same lane and key Hermes itself uses. A run's cost is the
growth of the key's usage (`GET /v1/keys/<sha256 of the key>`, read as the
key itself): the gateway deducts a non-streamed completion before answering.
"""

from __future__ import annotations

import hashlib
import time
from typing import Any, Callable, Optional

from .transport import HttpFailure, request_json

# A transient failure (network, timeout, 429, 5xx) is retried this many times in all.
ATTEMPTS = 3
RETRY_MAX_SECONDS = 10.0


class ModelFailure(Exception):
    def __init__(self, status: int):
        super().__init__(f"model {status}")
        self.status = status


class ModelClient:
    def __init__(
        self,
        base_url: str,
        api_key: str,
        *,
        sleep: Callable[[float], None] = time.sleep,
        clock: Callable[[], float] = time.monotonic,
    ):
        self._base = base_url.rstrip("/")
        self._headers = {"authorization": f"Bearer {api_key}"}
        self._key_hash = hashlib.sha256(api_key.encode("utf-8")).hexdigest()
        self._sleep = sleep
        self._clock = clock

    def _request(self, method: str, url: str, body: Any, deadline: float) -> Any:
        last = 0
        for attempt in range(ATTEMPTS):
            remaining = deadline - self._clock()
            if remaining <= 1:
                break
            try:
                return request_json(method, url, headers=self._headers, body=body, timeout=remaining)
            except HttpFailure as failure:
                last = failure.status
                if not failure.transient:
                    raise ModelFailure(failure.status) from None
                wait = failure.retry_after if failure.retry_after is not None else 2.0**attempt
                wait = min(RETRY_MAX_SECONDS, wait)
                if attempt + 1 == ATTEMPTS or self._clock() + wait >= deadline:
                    break
                self._sleep(wait)
        raise ModelFailure(last)

    def chat(
        self,
        model: str,
        messages: list[dict],
        tools: list[dict],
        deadline: float,
        *,
        options: Optional[dict] = None,
        tool_choice: str = "auto",
    ) -> tuple[dict, dict]:
        """One non-streamed completion. `options` are the run's `request` fields
        (`max_tokens`, `reasoning`), sent as the coin's normal run sends them."""
        body: dict[str, Any] = {**(options or {}), "model": model, "messages": messages, "stream": False}
        if tools:
            body["tools"] = tools
            body["tool_choice"] = tool_choice
        answer = self._request("POST", self._base + "/chat/completions", body, deadline)
        choices = answer.get("choices") if isinstance(answer, dict) else None
        message = choices[0].get("message") if isinstance(choices, list) and choices and isinstance(choices[0], dict) else None
        if not isinstance(message, dict):
            raise ModelFailure(-1)
        usage = answer.get("usage") if isinstance(answer.get("usage"), dict) else {}
        return message, usage

    def key_usage(self, deadline: float) -> float:
        answer = self._request("GET", f"{self._base}/keys/{self._key_hash}", None, deadline)
        usage = (answer.get("data") or {}).get("usage") if isinstance(answer, dict) else None
        if isinstance(usage, bool) or not isinstance(usage, (int, float)):
            raise ModelFailure(-1)
        return float(usage)
