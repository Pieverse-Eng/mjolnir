"""The demo's stand-ins: the TEE supervisor, the host's tool server, the model and Jev.

None of this is the repository's code under test. The supervisor stand-in
opens envelopes with its own small RFC 9180 opener (below); the three servers
are routes for the unit's loopback test server (`unit/tests/fakes.py`).
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
from datetime import datetime
from typing import Any, Optional

from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

QUEUE_INFO = b"pieverse/tee-agent/queue-envelope/v1"
RUN_KIND = "inbound.launchpad-run"
NOTE_KIND = "launchpad.note.v2"
KEY_VERSION = 1


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def from_b64url(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


# -- RFC 9180 base mode open: DHKEM(X25519, HKDF-SHA256), HKDF-SHA256, AES-256-GCM ---------------

def _extract(suite: bytes, salt: bytes, label: str, ikm: bytes) -> bytes:
    return hmac.new(salt, b"HPKE-v1" + suite + label.encode() + ikm, hashlib.sha256).digest()


def _expand(suite: bytes, prk: bytes, label: str, info: bytes, length: int) -> bytes:
    labeled = length.to_bytes(2, "big") + b"HPKE-v1" + suite + label.encode() + info
    out, block, counter = b"", b"", 1
    while len(out) < length:
        block = hmac.new(prk, block + labeled + bytes([counter]), hashlib.sha256).digest()
        out += block
        counter += 1
    return out[:length]


def hpke_open(private_key: X25519PrivateKey, enc: bytes, info: bytes, aad: bytes, ciphertext: bytes) -> bytes:
    kem = b"KEM" + (0x20).to_bytes(2, "big")
    suite = b"HPKE" + (0x20).to_bytes(2, "big") + (1).to_bytes(2, "big") + (2).to_bytes(2, "big")
    recipient = private_key.public_key().public_bytes_raw()
    dh = private_key.exchange(X25519PublicKey.from_public_bytes(enc))
    shared = _expand(kem, _extract(kem, b"", "eae_prk", dh), "shared_secret", enc + recipient, 32)
    context = b"\x00" + _extract(suite, b"", "psk_id_hash", b"") + _extract(suite, b"", "info_hash", info)
    secret = _extract(suite, shared, "secret", b"")
    key = _expand(suite, secret, "key", context, 32)
    nonce = _expand(suite, secret, "base_nonce", context, 12)
    return AESGCM(key).decrypt(nonce, ciphertext, aad)


def _canonical(value: Any) -> bytes:
    """RFC 8785 JCS for the envelope's metadata (strings and small integers)."""
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def note_ref(token: str, author: str, issued_at: str) -> str:
    seconds = int(datetime.fromisoformat(issued_at.replace("Z", "+00:00")).timestamp())
    return f"{token.lower()}:{author.lower()}:{seconds}"


class Supervisor:
    """SIMULATED TEE supervisor: holds the queue recipient's private key in this process's memory.

    A real TEE creates the key inside the enclave and never exports it. Here it
    is derived from a fixed seed so that two runs print the same bytes.
    """

    def __init__(self, instance_id: str, seed: bytes):
        self.instance_id = instance_id
        self._key = X25519PrivateKey.from_private_bytes(hashlib.sha256(seed).digest())

    def bundle(self) -> dict:
        public = b64url(self._key.public_key().public_bytes_raw())
        return {
            "instanceId": self.instance_id,
            "status": "registered",
            "keyVersion": KEY_VERSION,
            "recipients": [{"purpose": "queue", "keyVersion": KEY_VERSION, "publicKey": public}],
        }

    def open(self, envelope: dict, kind: str, ref: str) -> bytes:
        """Open one queue envelope bound to this instance, `kind` and `ref`; raise on any mismatch."""
        binding = (envelope.get("purpose"), envelope.get("agent_id"), envelope.get("key_version"))
        if binding != ("queue", self.instance_id, KEY_VERSION):
            raise ValueError("the envelope is for another recipient")
        if envelope.get("kind") != kind or envelope.get("ref") != ref:
            raise ValueError("the envelope is bound to another kind or ref")
        metadata = {k: v for k, v in envelope.items() if k not in ("enc", "ct")}
        return hpke_open(
            self._key,
            from_b64url(envelope["enc"]),
            QUEUE_INFO,
            _canonical(metadata),
            from_b64url(envelope["ct"]),
        )

    def open_run(self, envelope: dict, run_id: int) -> tuple[dict, list[dict]]:
        """The run body with its notes opened, as the unit takes it, and what each note opened to."""
        frame = self.open(envelope, RUN_KIND, f"launchpad-run.{run_id}")
        headers, body = frame.split(b"\n", 1)
        if json.loads(headers) != {"headers": {}}:
            raise ValueError("a run frame carries no headers")
        run = json.loads(body)
        token = run["coin"]["token"]
        notes, opened = [], []
        for note in run["notes"]:
            ref = note_ref(token, note["author"], note["issuedAt"])
            plain = json.loads(self.open(note["envelope"], NOTE_KIND, ref))
            if plain.get("version") != 1 or len(from_b64url(plain.get("replyKey", ""))) != 32:
                raise ValueError("not a version 1 note with a reply key")
            opened.append({"ref": ref, **plain})
            notes.append(
                {
                    "id": note["id"],
                    "author": note["author"],
                    "issuedAt": note["issuedAt"],
                    "text": plain["text"],
                    "replyKey": plain["replyKey"],
                }
            )
        unit_run = {k: v for k, v in run.items() if k != "version"}
        unit_run["notes"] = notes
        return unit_run, opened


# -- loopback routes: (method, path, body) -> (status, answer) -----------------------------------

TOOLS = [
    {
        "name": "post_update",
        "description": "Publish a public update on the coin's page.",
        "parameters": {
            "type": "object",
            "properties": {"text": {"type": "string"}, "tone": {"type": "string", "enum": ["calm", "bold"]}},
            "required": ["text"],
        },
    }
]


def tool_server(method: str, path: str, body: Any) -> tuple[int, Any]:
    """SIMULATED host application tool server: lists the coin's tools and takes what the unit publishes."""
    if method == "GET" and path == "/v1/tools":
        return 200, {"tools": TOOLS}
    if method == "POST" and "/tools/" in path:
        return 200, {"result": "posted"}
    if method == "POST" and path.endswith(("/thoughts", "/replies", "/finish")):
        return 200, {"ok": True}
    return 404, {"error": "not_found"}


class ScriptedModel:
    """SIMULATED model gateway: fixed answers, and a key whose usage grows $0.001 a call."""

    def __init__(self, script: dict):
        self.script = script
        self.calls = 0
        self.answers: list[dict] = []
        # Per answer: "main" (the model loop) or "reply" (a private reply's own request).
        self.kinds: list[str] = []
        self.saw_note: list[bool] = []

    def route(self, method: str, path: str, body: Any) -> tuple[int, Any]:
        if method == "GET" and path.startswith("/v1/keys/"):
            return 200, {"data": {"usage": round(self.calls * 0.001, 6)}}
        if method != "POST" or path != "/v1/chat/completions":
            return 404, {"error": "not_found"}
        self.calls += 1
        message = self._answer(body)
        self.answers.append(message)
        self.kinds.append("reply" if "A private note from one holder (JSON):" in str(body["messages"]) else "main")
        usage = {"prompt_tokens": 1000, "completion_tokens": 50}
        return 200, {"choices": [{"message": message}], "usage": usage}

    def _answer(self, body: dict) -> dict:
        messages = body["messages"]
        last = messages[-1].get("content") or ""
        if not body.get("tools"):
            if "A private note from one holder (JSON):" in last:
                self.saw_note.append(True)
                return {"role": "assistant", "content": self.script["reply"]}
            return {"role": "assistant", "content": self.script["closing"]}
        step = sum(1 for m in messages if m.get("role") == "assistant")
        if step == 0:
            notes = _private_notes(messages[1]["content"])
            self.saw_note.append(bool(notes))
            note = notes[0]["text"] if notes else ""
            return {
                "role": "assistant",
                "content": self.script["leakyThought"].replace("{note}", note),
                "tool_calls": [_call("call_1", "private_memory_save", {"content": self.script["memory"]})],
            }
        if step == 1:
            return {
                "role": "assistant",
                "content": self.script["cleanThought"],
                "tool_calls": [_call("call_2", "post_update", {"text": self.script["post"], "tone": "calm"})],
            }
        return {"role": "assistant", "content": self.script["closing"]}


def _call(call_id: str, name: str, arguments: dict) -> dict:
    return {"id": call_id, "type": "function", "function": {"name": name, "arguments": json.dumps(arguments)}}


def _private_notes(content: str) -> list[dict]:
    """The notes block the unit puts in the model's first user message."""
    start = content.find("Private holder notes (JSON):\n")
    end = content.find("\n\nYour private memory:")
    if start < 0 or end < 0:
        return []
    return json.loads(content[start + len("Private holder notes (JSON):\n") : end])


class FixedJev:
    """SIMULATED Jev: answers every question with the same score, below every threshold."""

    def __init__(self, score: float = 0.0):
        self.score = score
        self.requests: list[dict] = []

    def route(self, method: str, path: str, body: Any) -> tuple[int, Any]:
        if method != "POST" or path != "/v1/systemone":
            return 404, {"error": "not_found"}
        self.requests.append(body)
        return 200, {"model": body["model"], "answers": {q: {"score": self.score} for q in body["questions"]}}

    def kinds(self) -> list[str]:
        """Which check each request was: note scoring, leak check or reply check."""
        names = []
        for body in self.requests:
            questions = set(body["questions"])
            if "candidate" not in body["state"]:
                names.append("note scoring")
            elif "holder_note" in body["state"]:
                names.append("reply check")
            elif "mentions" in questions:
                names.append("leak check")
            else:
                names.append("other")
        return names

    def candidates(self) -> list[Optional[str]]:
        return [body["state"].get("candidate") for body in self.requests]
