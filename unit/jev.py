"""Jev, called directly from the unit (shared contract, "Jev (in the unit)").

`POST https://api.typesafe.ai/v1/systemone` with `Authorization: Bearer
<LAUNCHPAD_JEV_API_KEY>`, the request and answer shape launchpad's backend
uses: `{model, state, questions}` -> `{answers: {<question>: {score}}}`.

The endpoint is fixed here. Tests construct `JevClient` with another URL; the
service reads one other place only, `test-endpoints.json` beside this file,
which the unit's image build refuses to contain, so a
production unit, which runs the pinned image, cannot point Jev elsewhere.

Neither the key, the request nor the provider's error body is logged; a
failure is recorded by status only. Transient failures (network, timeout,
429, 5xx) are retried a bounded number of times; anything else, or a
malformed answer, is a failure the caller treats as refused (leak gate) or as
unscored (note scoring).
"""

from __future__ import annotations

import time
from typing import Any, Callable, Optional

from .transport import HttpFailure, request_json

JEV_URL = "https://api.typesafe.ai/v1/systemone"
ATTEMPTS = 3
TIMEOUT_SECONDS = 20.0


class JevFailure(Exception):
    """No valid answer: `status` is the last HTTP status (0 network/timeout, -1 malformed)."""

    def __init__(self, status: int):
        super().__init__(f"jev {status}")
        self.status = status


def valid_questions(questions: Any) -> bool:
    if not isinstance(questions, dict) or not questions:
        return False
    for name, question in questions.items():
        if not isinstance(name, str) or not name or not isinstance(question, dict):
            return False
        if question.get("type") != "score":
            return False
        criteria = question.get("criteria")
        if not isinstance(question.get("instructions"), str):
            return False
        if not isinstance(criteria, list) or len(criteria) < 2:
            return False
        if not all(isinstance(item, str) for item in criteria):
            return False
    return True


def valid_body(body: Any) -> bool:
    """A noteScoring or leakCheck `body`: `{model, state: {str: str}, questions}` and nothing else."""
    if not isinstance(body, dict) or set(body) != {"model", "state", "questions"}:
        return False
    if not isinstance(body["model"], str) or not body["model"]:
        return False
    state = body["state"]
    if not isinstance(state, dict) or not all(
        isinstance(k, str) and isinstance(v, str) for k, v in state.items()
    ):
        return False
    return valid_questions(body["questions"])


class JevClient:
    def __init__(
        self,
        api_key: str,
        *,
        url: str = JEV_URL,
        sleep: Callable[[float], None] = time.sleep,
        clock: Callable[[], float] = time.monotonic,
    ):
        self._api_key = api_key
        self._url = url
        self._sleep = sleep
        self._clock = clock
        self.calls = 0
        self.seconds = 0.0

    def score(self, body: dict, extra_state: dict[str, str], deadline: Optional[float] = None) -> dict[str, float]:
        """Levels per question of `body` with `extra_state` added to its state."""
        request = {
            "model": body["model"],
            "state": {**body["state"], **extra_state},
            "questions": body["questions"],
        }
        names = list(body["questions"])
        last = 0
        for attempt in range(ATTEMPTS):
            if attempt:
                self._sleep(0.5 * attempt)
            timeout = TIMEOUT_SECONDS
            if deadline is not None:
                timeout = min(timeout, deadline - self._clock())
                if timeout <= 0:
                    break
            self.calls += 1
            started = self._clock()
            try:
                answer = request_json(
                    "POST",
                    self._url,
                    headers={"authorization": f"Bearer {self._api_key}"},
                    body=request,
                    timeout=timeout,
                )
            except HttpFailure as failure:
                last = failure.status
                if failure.status in (0, 429) or failure.status >= 500:
                    continue
                raise JevFailure(failure.status) from None
            finally:
                self.seconds += self._clock() - started
            answers = answer.get("answers") if isinstance(answer, dict) else None
            levels: dict[str, float] = {}
            for name in names:
                entry = answers.get(name) if isinstance(answers, dict) else None
                score = entry.get("score") if isinstance(entry, dict) else None
                if isinstance(score, bool) or not isinstance(score, (int, float)):
                    raise JevFailure(-1)
                levels[name] = float(score)
            return levels
        raise JevFailure(last)
