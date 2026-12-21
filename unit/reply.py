"""Sealing a private reply to its note's author (shared contract v14, "The reply").

A sealed note (`launchpad.note.v2`) carries its author's X25519 public key,
`replyKey`; the TEE supervisor checks it and forwards it with the opened
text. `reply_key` accepts exactly what the
supervisor accepts: 43 characters of base64url without padding that decode
canonically to 32 bytes, top bit clear, below 2^255-19, and not of low order
(an all-zero shared secret).

A reply is sealed with HPKE base mode (RFC 9180): DHKEM(X25519, HKDF-SHA256),
HKDF-SHA256, AES-256-GCM, empty aad, `info` = UTF-8 of
`pieverse/launchpad/note-reply/v1:<the note's ref>`. The plaintext is UTF-8
JSON `{"version":1,"note":"<the note>","reply":"<the reply>"}`; the output is
base64url without padding of `enc || ciphertext`. Only the leak gate seals and
sends a reply (`gate.py`).
"""

from __future__ import annotations

import base64
import json
import re
from datetime import datetime
from typing import Any, Optional

from cryptography.hazmat.primitives import hpke
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey

INFO_PREFIX = "pieverse/launchpad/note-reply/v1:"
_SUITE = hpke.Suite(hpke.KEM.X25519, hpke.KDF.HKDF_SHA256, hpke.AEAD.AES_256_GCM)
_KEY = re.compile(r"[A-Za-z0-9_-]{43}")
_P = 2**255 - 19
_FRACTION = re.compile(r"\.\d+")


def reply_key(value: Any) -> Optional[X25519PublicKey]:
    """A note's `replyKey` as a public key, or None for one the supervisor refuses."""
    if not isinstance(value, str) or not _KEY.fullmatch(value):
        return None
    raw = base64.urlsafe_b64decode(value + "=")
    if base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii") != value:
        return None
    if raw[31] & 0x80 or int.from_bytes(raw, "little") >= _P:
        return None
    key = X25519PublicKey.from_public_bytes(raw)
    try:
        # A low-order point gives an all-zero shared secret, which OpenSSL refuses.
        X25519PrivateKey.generate().exchange(key)
    except ValueError:
        return None
    return key


def note_ref(token: Any, author: Any, issued_at: Any) -> Optional[str]:
    """The note envelope's `ref`, as the supervisor binds it:
    `<token lower case>:<author lower case>:<issuedAt unix seconds>`."""
    if not all(isinstance(value, str) for value in (token, author, issued_at)):
        return None
    try:
        parsed = datetime.fromisoformat(_FRACTION.sub("", issued_at, count=1).replace("Z", "+00:00"))
    except ValueError:
        return None
    if parsed.tzinfo is None:
        return None
    return f"{token.lower()}:{author.lower()}:{int(parsed.timestamp())}"


def seal_reply(key: X25519PublicKey, ref: str, note: str, reply: str) -> str:
    """The sealed reply: base64url without padding of `enc || ciphertext`."""
    plaintext = json.dumps(
        {"version": 1, "note": note, "reply": reply}, ensure_ascii=False, separators=(",", ":")
    ).encode("utf-8")
    sealed = _SUITE.encrypt(plaintext, key, (INFO_PREFIX + ref).encode("utf-8"))
    return base64.urlsafe_b64encode(sealed).rstrip(b"=").decode("ascii")
