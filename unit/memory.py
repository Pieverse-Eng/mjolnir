"""The agent's private memory and the notes it has opened.

Both live under `$HERMES_HOME/launchpad/`, which the unit's sealed archive
carries across stop and start, and never leave the unit.

- `MemoryStore`: one text of at most 4,000 characters, read by the run and the
  leak gate.
- `NoteStore`: the newest 100 notes the unit opened (id, author, text), for the
  leak gate only (shared contract v11 item 2): a holder's claim saved in the
  private memory in one run must still be recognised in the next. The model is
  never given an earlier run's notes from it.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

MAX_MEMORY_CHARACTERS = 4000
KEPT_NOTES = 100


def _write_private(path: Path, text: str) -> None:
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as handle:
        handle.write(text)
    os.replace(temporary, path)


class MemoryStore:
    def __init__(self, path: Path):
        self._path = path

    def read(self) -> str:
        try:
            return self._path.read_text(encoding="utf-8")
        except FileNotFoundError:
            return ""

    def save(self, text: str) -> bool:
        if len(text) > MAX_MEMORY_CHARACTERS:
            return False
        _write_private(self._path, text)
        return True


class NoteStoreUnreadable(Exception):
    """The kept notes cannot be read: the gate would lose them, so the run does not start."""


def _note(value: Any) -> bool:
    return isinstance(value, dict) and isinstance(value.get("text"), str)


class NoteStore:
    def __init__(self, path: Path):
        self._path = path

    def read(self) -> list[dict]:
        try:
            kept = json.loads(self._path.read_text(encoding="utf-8"))
        except FileNotFoundError:
            return []
        except ValueError:
            raise NoteStoreUnreadable() from None
        if not isinstance(kept, list) or not all(_note(n) for n in kept):
            raise NoteStoreUnreadable()
        return kept

    def remember(self, opened: list[dict]) -> list[dict]:
        """Add this run's opened notes (a note seen again moves to the newest end);
        keep the newest `KEPT_NOTES` and return them."""
        fresh = [{"id": n.get("id"), "author": n.get("author"), "text": n["text"]} for n in opened if _note(n)]
        seen = {(n["id"], n["author"], n["text"]) for n in fresh}
        kept = [n for n in self.read() if (n.get("id"), n.get("author"), n["text"]) not in seen] + fresh
        kept = kept[-KEPT_NOTES:]
        _write_private(self._path, json.dumps(kept, ensure_ascii=False))
        return kept
