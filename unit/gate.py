"""The leak gate: the only path from a launchpad run to launchpad.

`LeakGate` alone holds the launchpad client (`_Launchpad`, private to this
module): tool calls, thoughts, private replies and the finish report leave the
unit only through its methods, and each public item passes `_allowed` first.
`fetch_tools` (the tool list and ready probe) sends no run content.

Step 1, in code: a copied stretch of a kept note (24+ normalized
characters, so a whole note of that length too) or a note author's address
refuses the item, unless the same text is in the public context. A shorter
note is left to Jev, which sees it in `notes`: a short common phrase sent as
a note must not silence every item that uses it. Normalization: NFKC,
case folding, and only letters, digits and marks kept (whitespace,
punctuation, symbols and zero-width characters drop out). A stretch counts
as copied when every 8-character piece of it appears in the item, alone or in
the item's strings joined, so a note cut over several arguments is caught; a
string that is itself JSON is checked with its decoded strings too.

Step 2, Jev: an item with free text (a string that is not a member of its
schema's enum, a number, or a hex address or hash; an object key outside its
schema) is scored with the run's `leakCheck`, adding `notes`,
`private_memory`, `already_published` and `candidate` to its state; a level
at or above `blockAt` for any question, or no valid answer, refuses it. Object
keys count as strings in both steps.

The gate always runs, also with no note and an empty memory: public output
must not say that private notes exist or that there were none. Refused text
is never logged or sent; only `refused` counts.

Delivery (shared contract v10 item 6): a tool call or thought is sent again
with the SAME `callId` after a network error, timeout, 429 or 5xx, honouring
`Retry-After`, until the run's deadline; one attempt may take 120 s. When the
deadline passes first the result is unknown, and `DeadlinePassed` ends the
run (stop `timeout`) instead of telling the model the call failed.

Private replies (shared contract v14): `send_reply` takes the visible text of
a reply written for one sealed note, trimmed, 1-1000 characters, and scores it
with the run's `noteReply.check` through Jev, adding `holder_note`,
`already_published` and `candidate`; a level at or above `blockAt`, or no
valid answer, refuses it. `send_withheld_reply` sends the run's
`withheldText` with no Jev call. Both seal the reply to the note's
`replyKey` (`reply.py`) before `POST /v1/runs/:runId/replies`, delivered as
thoughts are; a 4xx leaves the reply unsent and the run goes on. No method
sends a reply unsealed, and a reply is never logged.
"""

from __future__ import annotations

import json
import re
import time
import unicodedata
from typing import Any, Callable, Optional

from .transport import HttpFailure, request_json
from .jev import JevClient, JevFailure
from .reply import seal_reply

ADDRESS_OR_HASH = re.compile(r"^0x(?:[0-9a-fA-F]{40}|[0-9a-fA-F]{64})$")
NUMBER = re.compile(r"^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$")
STRETCH = 24
SHINGLE = 8
PUBLISHED_STATE_CHARACTERS = 8000
LAUNCHPAD_TIMEOUT_SECONDS = 30.0
# One attempt of a tool call or thought: launchpad's proxy and call hold use the same value.
ATTEMPT_SECONDS = 120.0
RETRY_BASE_SECONDS = 1.0
RETRY_MAX_SECONDS = 30.0
FINISH_ATTEMPTS = 5
MAX_REPLY_CHARACTERS = 1000

REFUSED_TOOL_RESULT = (
    "refused: this call would reveal private notes. Leave out any private note content, any "
    "mention of private notes or what their holders asked for and any private note author, and "
    "give your own public reasons. Private notes are answered separately after the run; public "
    "notes from the context are not affected."
)

# `finish.error` is always one of these codes, never free text.
FINISH_ERRORS = frozenset(
    {
        "invalid_run",
        "invalid_leak_check",
        "jev_key_missing",
        "tools_unavailable",
        "usage_unavailable",
        "model_unavailable",
        "internal_error",
        "activity_unavailable",
        "note_store_unreadable",
        "withheld",
    }
)


class RunNotActive(Exception):
    """Launchpad answered 409 `run_not_active`: the run lost its lease and stops."""


class DeadlinePassed(Exception):
    """The run's deadline passed before launchpad answered: the result is unknown."""


class LaunchpadUnavailable(Exception):
    def __init__(self, status: int):
        super().__init__(f"launchpad {status}")
        self.status = status


def normalize(text: str) -> str:
    folded = unicodedata.normalize("NFKC", text).casefold()
    return "".join(ch for ch in folded if unicodedata.category(ch)[0] in "LNM")


def _strings(value: Any, depth: int = 0) -> list[str]:
    """Every string in a JSON value, and the strings of a string that is itself JSON."""
    if isinstance(value, str):
        found = [value]
        stripped = value.strip()
        if depth < 3 and stripped[:1] in ('{', '[', '"'):
            try:
                found += _strings(json.loads(stripped), depth + 1)
            except ValueError:
                pass
        return found
    if isinstance(value, dict):
        return [s for key, item in value.items() for s in _strings(key, depth) + _strings(item, depth)]
    if isinstance(value, list):
        return [s for item in value for s in _strings(item, depth)]
    return []


def _enums(schema: Any) -> list[Any]:
    if not isinstance(schema, dict):
        return []
    found = list(schema["enum"]) if isinstance(schema.get("enum"), list) else []
    if "const" in schema:
        found.append(schema["const"])
    for key in ("anyOf", "oneOf", "allOf"):
        for alternative in schema.get(key) or []:
            found += _enums(alternative)
    return found


def _child(schema: Any, key: Optional[str]) -> Any:
    if not isinstance(schema, dict):
        return None
    if key is None:
        return schema.get("items")
    properties = schema.get("properties")
    if isinstance(properties, dict) and key in properties:
        return properties[key]
    extra = schema.get("additionalProperties")
    return extra if isinstance(extra, dict) else None


def _declared(schema: Any, key: str) -> bool:
    properties = schema.get("properties") if isinstance(schema, dict) else None
    return isinstance(properties, dict) and key in properties


def has_free_text(value: Any, schema: Any) -> bool:
    """Whether a value holds a string that is not an enum member, a number, or a hex address or
    hash, or an object key its schema does not declare."""
    if isinstance(value, str):
        if value in _enums(schema):
            return False
        stripped = value.strip()
        return not (NUMBER.match(stripped) or ADDRESS_OR_HASH.match(stripped))
    if isinstance(value, dict):
        return any(
            not _declared(schema, key) or has_free_text(item, _child(schema, key))
            for key, item in value.items()
        )
    if isinstance(value, list):
        return any(has_free_text(item, _child(schema, None)) for item in value)
    return False


class _Launchpad:
    """The run's launchpad client. Only `LeakGate` constructs and holds one."""

    def __init__(
        self,
        tools_url: str,
        token: str,
        clock: Callable[[], float] = time.monotonic,
        sleep: Callable[[float], None] = time.sleep,
    ):
        self._base = tools_url.rstrip("/")
        self._headers = {"authorization": f"Bearer {token}"}
        self._clock = clock
        self._sleep = sleep

    def _once(self, path: str, body: dict, timeout: float) -> Any:
        try:
            return request_json("POST", self._base + path, headers=self._headers, body=body, timeout=timeout)
        except HttpFailure as failure:
            if failure.status == 409 and (failure.body or {}).get("error") == "run_not_active":
                raise RunNotActive() from None
            raise

    def _wait(self, failure: HttpFailure, attempt: int) -> float:
        if failure.retry_after is not None:
            return failure.retry_after
        return min(RETRY_MAX_SECONDS, RETRY_BASE_SECONDS * 2**attempt)

    def post_until(self, path: str, body: dict, deadline: float) -> Any:
        """One call, sent again unchanged after a transient failure until `deadline`."""
        attempt = 0
        while True:
            remaining = deadline - self._clock()
            if remaining <= 0:
                raise DeadlinePassed()
            try:
                return self._once(path, body, min(ATTEMPT_SECONDS, remaining))
            except HttpFailure as failure:
                if not failure.transient:
                    raise LaunchpadUnavailable(failure.status) from None
                wait = self._wait(failure, attempt)
                if self._clock() + wait >= deadline:
                    raise DeadlinePassed() from None
                self._sleep(wait)
                attempt += 1

    def post_finish(self, path: str, body: dict) -> Any:
        """`finish`, sent again after a transient failure a bounded number of times."""
        for attempt in range(FINISH_ATTEMPTS):
            try:
                return self._once(path, body, LAUNCHPAD_TIMEOUT_SECONDS)
            except HttpFailure as failure:
                if not failure.transient or attempt == FINISH_ATTEMPTS - 1:
                    raise LaunchpadUnavailable(failure.status) from None
                self._sleep(min(RETRY_MAX_SECONDS, self._wait(failure, attempt)))


def fetch_tools(tools_url: str, token: str, timeout: float = LAUNCHPAD_TIMEOUT_SECONDS) -> list[dict]:
    """`GET /v1/tools`: the coin's tools, and launchpad's ready probe. Sends no run content."""
    try:
        answer = request_json(
            "GET",
            tools_url.rstrip("/") + "/v1/tools",
            headers={"authorization": f"Bearer {token}"},
            timeout=timeout,
        )
    except HttpFailure as failure:
        raise LaunchpadUnavailable(failure.status) from None
    tools = answer.get("tools") if isinstance(answer, dict) else None
    if not isinstance(tools, list):
        raise LaunchpadUnavailable(-1)
    valid = []
    for tool in tools:
        if (
            isinstance(tool, dict)
            and isinstance(tool.get("name"), str)
            and re.fullmatch(r"[A-Za-z0-9_-]{1,64}", tool["name"])
            and isinstance(tool.get("description"), str)
            and isinstance(tool.get("parameters"), dict)
        ):
            valid.append(
                {"name": tool["name"], "description": tool["description"], "parameters": tool["parameters"]}
            )
    return valid


def valid_leak_check(leak_check: Any) -> bool:
    from .jev import valid_body

    if not isinstance(leak_check, dict) or not valid_body(leak_check.get("body")):
        return False
    block_at = leak_check.get("blockAt")
    questions = leak_check["body"]["questions"]
    return isinstance(block_at, dict) and all(
        isinstance(block_at.get(name), (int, float)) and not isinstance(block_at.get(name), bool)
        for name in questions
    )


def valid_note_reply(note_reply: Any) -> bool:
    """A run's `noteReply`: without a valid one the run writes no private reply."""
    if not isinstance(note_reply, dict):
        return False
    withheld = note_reply.get("withheldText")
    return (
        isinstance(note_reply.get("instructions"), str)
        and bool(note_reply["instructions"].strip())
        and isinstance(withheld, str)
        and 1 <= len(withheld.strip()) <= MAX_REPLY_CHARACTERS
        and all(
            isinstance(note_reply.get(key), int) and not isinstance(note_reply[key], bool) and note_reply[key] >= 1
            for key in ("max", "maxTokens")
        )
        and valid_leak_check(note_reply.get("check"))
    )


class LeakGate:
    def __init__(
        self,
        *,
        tools_url: str,
        token: str,
        run_id: int,
        jev: Optional[JevClient],
        leak_check: Any,
        notes: list[dict],
        public_context: str,
        memory: Callable[[], str],
        tool_schemas: dict[str, Any],
        deadline: float,
        note_reply: Any = None,
        clock: Callable[[], float] = time.monotonic,
        sleep: Callable[[float], None] = time.sleep,
    ):
        self.__launchpad = _Launchpad(tools_url, token, clock, sleep)
        self._run = run_id
        self._jev = jev
        self._leak_check = leak_check if valid_leak_check(leak_check) else None
        self._notes = [n for n in notes if isinstance(n.get("text"), str)]
        self._public = normalize(public_context)
        self._memory = memory
        self._schemas = tool_schemas
        self._note_reply = note_reply if valid_note_reply(note_reply) else None
        # Calls and checks end here; the runner moves it from the main loop's end
        # to the run's own before the private replies.
        self.deadline = deadline
        self._clock = clock
        # What this run published, in order: Jev's `already_published` and the
        # public record a refused closing line is rewritten from (`published`).
        self._published: list[Published] = []
        self.refused = 0
        self.checked = 0

    # -- the check ---------------------------------------------------------

    def _copies_note(self, strings: list[str]) -> bool:
        texts = [normalize(s) for s in strings]
        texts.append("".join(texts))
        for note in self._notes:
            text = normalize(note["text"])
            # Positions of the note covered by any of its SHINGLE-character pieces found
            # in the item, so a copy cut into pieces (between other arguments) still counts.
            covered = [False] * len(text)
            for start in range(0, len(text) - SHINGLE + 1):
                piece = text[start : start + SHINGLE]
                if any(piece in t for t in texts):
                    covered[start : start + SHINGLE] = [True] * SHINGLE
            run = 0
            for end, hit in enumerate(covered, 1):
                run = run + 1 if hit else 0
                if run >= STRETCH and text[end - STRETCH : end] not in self._public:
                    return True
            author = str(note.get("author", "")).lower().removeprefix("0x")
            if len(author) == 40 and any(author in t for t in texts) and author not in self._public:
                return True
        return False

    def _allowed(self, strings: list[str], candidate: str, free_text: bool) -> bool:
        memory = self._memory()
        self.checked += 1
        if self._copies_note(strings):
            return False
        if not free_text:
            return True
        if self._jev is None or self._leak_check is None:
            return False
        state = {
            "notes": "\n".join(
                f"#{n.get('id')} from {n.get('author')}: {n['text']}" for n in self._notes
            ),
            "private_memory": memory,
            "already_published": self._published_text(),
            "candidate": candidate,
        }
        try:
            levels = self._jev.score(self._leak_check["body"], state, self.deadline)
        except JevFailure:
            return False
        block_at = self._leak_check["blockAt"]
        return all(levels[name] < float(block_at[name]) for name in levels)

    def _published_text(self) -> str:
        return "\n".join(p.text for p in self._published)[-PUBLISHED_STATE_CHARACTERS:]

    # -- the outputs ---------------------------------------------------------

    def call_tool(self, name: str, call_id: str, step: int, arguments: dict) -> str:
        """Send one tool call, or answer the model the fixed refusal."""
        schema = self._schemas.get(name)
        candidate = f"{name} {json.dumps(arguments, ensure_ascii=False)}"
        if not self._allowed(_strings(arguments), candidate, has_free_text(arguments, schema)):
            self.refused += 1
            return REFUSED_TOOL_RESULT
        answer = self.__launchpad.post_until(
            f"/v1/runs/{self._run}/tools/{name}",
            {"callId": call_id, "step": step, "arguments": arguments},
            self.deadline,
        )
        result = answer.get("result") if isinstance(answer, dict) else None
        result = result if isinstance(result, str) else ""
        self._published.append(Published(candidate, result=result))
        return result

    def publish_thought(self, call_id: str, content: str, *, closing: bool = False) -> "Thought":
        """Publish one thought, or a reply with no tool call as the run's closing line.

        A refused thought is not published at all. Launchpad may answer a closing
        line with `continue`: it was not taken as the closing line, and the run
        goes on with that text as the next user message.
        """
        if not content.strip():
            return Thought(published=False)
        if not self._allowed([content], content, True):
            self.refused += 1
            return Thought(published=False, refused=True)
        body: dict[str, Any] = {"callId": call_id, "content": content}
        if closing:
            body["closing"] = True
        try:
            answer = self.__launchpad.post_until(f"/v1/runs/{self._run}/thoughts", body, self.deadline)
        except LaunchpadUnavailable as failure:
            # Launchpad refused it (4xx): not published, and the run goes on.
            return Thought(published=False, status=failure.status)
        self._published.append(Published(content))
        follow = answer.get("continue") if isinstance(answer, dict) else None
        return Thought(published=True, continue_text=follow if isinstance(follow, str) and follow.strip() else None)

    def send_reply(self, note: dict, text: str) -> str:
        """Check a private reply written for one note, then seal and send it.

        `note` is `{id, text, ref, key}` (`key` from `reply.reply_key`). Returns
        `sent`, `refused` (not sent: empty, too long, or refused by the check) or
        `not_sent` (launchpad refused it, or it could not be sealed).
        """
        if self._note_reply is None:
            return "not_sent"
        reply = text.strip()
        if not 1 <= len(reply) <= MAX_REPLY_CHARACTERS or self._jev is None:
            return "refused"
        check = self._note_reply["check"]
        state = {"holder_note": note["text"], "already_published": self._published_text(), "candidate": reply}
        try:
            levels = self._jev.score(check["body"], state, self.deadline)
        except JevFailure:
            return "refused"
        if not all(levels[name] < float(check["blockAt"][name]) for name in levels):
            return "refused"
        return self._send_reply(note, reply)

    def send_withheld_reply(self, note: dict) -> str:
        """Send the run's `withheldText` as the reply to a withheld note (no Jev call)."""
        if self._note_reply is None:
            return "not_sent"
        return self._send_reply(note, self._note_reply["withheldText"].strip())

    def _send_reply(self, note: dict, reply: str) -> str:
        try:
            sealed = seal_reply(note["key"], note["ref"], note["text"], reply)
        except ValueError:
            return "not_sent"
        try:
            self.__launchpad.post_until(
                f"/v1/runs/{self._run}/replies",
                {"callId": f"{self._run}:reply:{note['id']}", "noteId": note["id"], "sealed": sealed},
                self.deadline,
            )
        except LaunchpadUnavailable:
            return "not_sent"
        return "sent"

    def published(self) -> list[Published]:
        """This run's published items, in order (gate-checked, nothing private)."""
        return list(self._published)

    def finish(self, *, status: str, stop: str, error: Optional[str], read_note_ids: list[int], usage: dict) -> None:
        body: dict[str, Any] = {
            "status": status,
            "stop": stop,
            "readNoteIds": read_note_ids,
            "usage": usage,
        }
        if error is not None:
            code = error if error in FINISH_ERRORS else "withheld"
            if not self._allowed([code], code, False):
                self.refused += 1
                code = "withheld"
            body["error"] = code
        self.__launchpad.post_finish(f"/v1/runs/{self._run}/finish", body)


class Published:
    """One published item: a thought's text, or a tool call as `<name> <arguments JSON>`
    with launchpad's answer."""

    __slots__ = ("text", "result")

    def __init__(self, text: str, *, result: Optional[str] = None):
        self.text = text
        self.result = result


class Thought:
    __slots__ = ("published", "refused", "status", "continue_text")

    def __init__(
        self,
        *,
        published: bool,
        refused: bool = False,
        status: Optional[int] = None,
        continue_text: Optional[str] = None,
    ):
        self.published = published
        self.refused = refused
        self.status = status
        self.continue_text = continue_text
