from __future__ import annotations

import ast
import base64
import json
import logging
import time
import unittest
from pathlib import Path

from cryptography.hazmat.primitives import hpke
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey

from plugin_loader import PLUGIN_ROOT
from pieverse_launchpad import gate as g
from pieverse_launchpad import reply as rp
from pieverse_launchpad.jev import JevClient

from fakes import TOOLS, FakeServer, jev_route, launchpad_route

AUTHOR = "0x1111111111111111111111111111111111111111"
NOTE = "please buy back half the treasury before the weekend unlock"
QUESTION = {"type": "score", "instructions": "x", "criteria": ["none", "hint", "says"]}
LEAK = {
    "body": {
        "model": "jev-test",
        "state": {"context": "c", "coin": "Cat (CAT)"},
        "questions": {"mentions": QUESTION, "content": QUESTION},
    },
    "blockAt": {"mentions": 1, "content": 1},
}
SCHEMAS = {t["name"]: t["parameters"] for t in TOOLS}
REPLY_CHECK = {
    "body": {"model": "jev-test", "state": {"coin": "Cat (CAT)"}, "questions": {"others": QUESTION, "unpublished": QUESTION}},
    "blockAt": {"others": 1, "unpublished": 1.5},
}
NOTE_REPLY = {
    "instructions": "Answer the holder privately.",
    "withheldText": "This note was not answered.",
    "max": 5,
    "maxTokens": 400,
    "check": REPLY_CHECK,
}
# Shared with the TEE supervisor's test suite: reply keys, note refs, and one
# reply sealed each way between this unit and the supervisor's TypeScript
# RFC 9180 implementation.
VECTORS = json.loads((Path(__file__).parent / "reply-vectors.json").read_text(encoding="utf-8"))
SUITE = hpke.Suite(hpke.KEM.X25519, hpke.KDF.HKDF_SHA256, hpke.AEAD.AES_256_GCM)


def open_reply(private_key: X25519PrivateKey, ref: str, sealed: str) -> dict:
    """Open a sealed reply as its author does."""
    raw = base64.urlsafe_b64decode(sealed + "=" * (-len(sealed) % 4))
    return json.loads(SUITE.decrypt(raw, private_key, f"pieverse/launchpad/note-reply/v1:{ref}".encode()))


class GateCase(unittest.TestCase):
    def setUp(self):
        self.launchpad = FakeServer(launchpad_route())
        self.levels = lambda body: {"mentions": 0, "content": 0}
        self.jev = FakeServer(jev_route(lambda body: self.levels(body)))
        self.records: list[logging.LogRecord] = []
        handler = logging.Handler()
        handler.emit = self.records.append
        logging.getLogger().addHandler(handler)
        logging.getLogger().setLevel(logging.DEBUG)
        self.addCleanup(logging.getLogger().removeHandler, handler)
        self.addCleanup(self.launchpad.close)
        self.addCleanup(self.jev.close)

    def gate(self, notes=None, memory="", public="", leak=LEAK, deadline=None, jev_url=None, tools_url=None, sleep=None, note_reply=None):
        client = JevClient("jev-secret-key", url=jev_url or self.jev.url, sleep=lambda s: None)
        self.client = client
        extra = {"sleep": sleep} if sleep is not None else {}
        return g.LeakGate(
            **extra,
            tools_url=tools_url or self.launchpad.url,
            token="agent-secret-token",
            run_id=7,
            jev=client,
            leak_check=leak,
            notes=[{"id": 1, "author": AUTHOR, "text": NOTE}] if notes is None else notes,
            public_context=public,
            memory=lambda: memory,
            tool_schemas=SCHEMAS,
            deadline=deadline or time.monotonic() + 30,
            note_reply=note_reply,
        )

    def sent(self):
        return [r for r in self.launchpad.requests if r["method"] == "POST"]

    def assert_refused_everywhere(self, gate, text):
        self.assertEqual(self.sent(), [])
        self.assertNotIn(text.encode(), self.launchpad.all_bytes())
        for record in self.records:
            self.assertNotIn(text, record.getMessage())
        self.assertGreaterEqual(gate.refused, 1)


class CodeCheck(GateCase):
    def refused(self, arguments):
        gate = self.gate()
        self.assertEqual(gate.call_tool("post_update", "7:1:0", 1, arguments), g.REFUSED_TOOL_RESULT)
        self.assertEqual(self.jev.requests, [], "the code check refuses before Jev")
        self.assertEqual(self.sent(), [])

    def test_bypasses_of_a_copied_stretch_are_refused(self):
        variants = [
            NOTE.upper(),
            NOTE.replace(" ", "   "),
            NOTE.replace(" ", ""),
            NOTE.replace(" ", ", ").replace("e", "e."),
            "".join(chr(ord(c) + 0xFEE0) if "!" <= c <= "~" else c for c in NOTE),  # full width
            "\u200b".join(NOTE),  # zero width
            f"Update: {NOTE[5:40]}!",
        ]
        for text in variants:
            with self.subTest(text=text[:20]):
                self.refused({"text": text})

    def test_a_note_split_over_two_arguments_is_refused(self):
        self.refused({"text": NOTE[:20], "tone": "calm", "extra": NOTE[20:44]})

    def test_text_quoted_inside_json_is_refused(self):
        escaped = "".join(f"\\u{ord(c):04x}" for c in NOTE)
        self.refused({"text": '{"says": "' + escaped + '"}'})
        self.refused({"text": json.dumps(json.dumps({"s": NOTE}))})

    def test_a_short_common_phrase_as_a_note_is_left_to_jev(self):
        # A holder cannot silence the agent by sending a common phrase as a note.
        gate = self.gate(notes=[{"id": 2, "author": AUTHOR, "text": "thin volume"}])
        thought = "Thin volume today, so the treasury waits."
        self.assertTrue(gate.publish_thought("t", thought).published)
        self.assertEqual(gate.call_tool("post_update", "c", 1, {"text": "Thin volume, holding."}), "ok")
        self.assertEqual(len(self.jev.requests), 2)
        self.assertIn("thin volume", self.jev.requests[0]["body"]["state"]["notes"])

    def test_a_whole_copied_note_of_24_characters_is_refused(self):
        note = "sell the dev bag at noon"  # 20 normalized characters: left to Jev
        long_note = "sell the dev wallet bag at noon friday"
        self.assertGreaterEqual(len(g.normalize(long_note)), 24)
        gate = self.gate(notes=[{"id": 2, "author": AUTHOR, "text": long_note}])
        self.assertEqual(
            gate.call_tool("post_update", "c", 1, {"text": "We will SELL-THE-DEV-WALLET-BAG at noon, Friday."}),
            g.REFUSED_TOOL_RESULT,
        )
        self.assertEqual(self.jev.requests, [])
        self.assertLess(len(g.normalize(note)), 24)
        short = self.gate(notes=[{"id": 3, "author": AUTHOR, "text": note}])
        self.assertEqual(short.call_tool("post_update", "d", 1, {"text": "Sell the dev bag at noon."}), "ok")

    def test_an_author_address_is_refused_unless_public(self):
        self.refused({"recipient": AUTHOR})
        self.refused({"recipient": AUTHOR.upper().replace("0X", "0x")})
        gate = self.gate(public=f"Our creator wallet is {AUTHOR}.")
        self.assertEqual(gate.call_tool("buyback", "c", 1, {"recipient": AUTHOR, "mode": "market"}), "ok")

    def test_ordinary_text_on_the_same_topic_passes_the_code_check(self):
        gate = self.gate()
        text = "We buy back the coin when volume is up and hold the treasury for the long run."
        self.assertEqual(gate.call_tool("post_update", "c", 1, {"text": text}), "ok")

    def test_text_also_in_the_public_context_passes_the_code_check(self):
        gate = self.gate(public=f"Roadmap: {NOTE}")
        self.assertEqual(gate.call_tool("post_update", "c", 1, {"text": NOTE}), "ok")


class JevCheck(GateCase):
    def test_a_paraphrase_the_code_check_misses_is_refused_at_block_at(self):
        self.levels = lambda body: {"mentions": 2 if "holders asked" in body["state"]["candidate"] else 0, "content": 0}
        gate = self.gate()
        text = "several holders asked for a buyback"
        self.assertEqual(gate.call_tool("post_update", "c", 1, {"text": text}), g.REFUSED_TOOL_RESULT)
        self.assert_refused_everywhere(gate, text)
        state = self.jev.requests[0]["body"]["state"]
        self.assertEqual(set(state), {"context", "coin", "notes", "private_memory", "already_published", "candidate"})
        self.assertIn(NOTE, state["notes"])
        self.assertIn(AUTHOR, state["notes"])
        self.assertEqual(self.jev.requests[0]["headers"]["Authorization"], "Bearer jev-secret-key")
        self.assertEqual(set(self.jev.requests[0]["body"]), {"model", "state", "questions"})

    def test_below_block_at_passes(self):
        self.levels = lambda body: {"mentions": 0.99, "content": 0.5}
        gate = self.gate()
        self.assertEqual(gate.call_tool("post_update", "c", 1, {"text": "Buyback done at market."}), "ok")
        self.assertEqual(len(self.sent()), 1)

    def test_jev_failures_refuse(self):
        cases = {
            "429": lambda m, p, b: (429, {}),
            "500": lambda m, p, b: (500, {}),
            "malformed": lambda m, p, b: (200, b"not json"),
            "missing question": lambda m, p, b: (200, {"answers": {"mentions": {"score": 0}}}),
            "non-numeric": lambda m, p, b: (200, {"answers": {"mentions": {"score": "0"}, "content": {"score": 0}}}),
            "401": lambda m, p, b: (401, {"error": "secret provider detail"}),
        }
        for name, route in cases.items():
            with self.subTest(name):
                jev = FakeServer(route)
                try:
                    gate = self.gate(jev_url=jev.url)
                    text = "Treasury update without anything private."
                    self.assertEqual(gate.call_tool("post_update", "c", 1, {"text": text}), g.REFUSED_TOOL_RESULT)
                    self.assertLessEqual(len(jev.requests), 3)
                    self.assertEqual(self.sent(), [])
                finally:
                    jev.close()
        for record in self.records:
            self.assertNotIn("secret provider detail", record.getMessage())
            self.assertNotIn("jev-secret-key", record.getMessage())

    def test_a_jev_timeout_refuses(self):
        jev = FakeServer(lambda m, p, b: ("hang", 3))
        try:
            gate = self.gate(jev_url=jev.url, deadline=time.monotonic() + 1.5)
            self.assertEqual(gate.call_tool("post_update", "c", 1, {"text": "Plain update."}), g.REFUSED_TOOL_RESULT)
            self.assertEqual(self.sent(), [])
        finally:
            jev.close()

    def test_an_invalid_leak_check_refuses_every_free_text_item(self):
        for leak in [None, {"body": LEAK["body"]}, {**LEAK, "blockAt": {"mentions": 1}}, {**LEAK, "body": {**LEAK["body"], "path": "/v1/systemone"}}]:
            gate = self.gate(leak=leak)
            self.assertEqual(gate.call_tool("post_update", "c", 1, {"text": "Plain update."}), g.REFUSED_TOOL_RESULT)
        self.assertEqual(self.jev.requests, [])

    def test_object_keys_are_strings_and_an_undeclared_key_is_free_text(self):
        gate = self.gate()
        # A copied stretch of a note as a key is refused by the code check, before Jev.
        self.assertEqual(
            gate.call_tool("buyback", "k1", 1, {"mode": "market", NOTE: "x"}), g.REFUSED_TOOL_RESULT
        )
        self.assertEqual(self.jev.requests, [])
        # A key outside the schema makes an otherwise enum-only call free text, scored by Jev.
        self.levels = lambda body: (
            {"mentions": 2, "content": 2}
            if "holders_want_it" in body["state"]["candidate"]
            else {"mentions": 0, "content": 0}
        )
        self.assertEqual(
            gate.call_tool("buyback", "k2", 1, {"mode": "market", "holders_want_it": True}),
            g.REFUSED_TOOL_RESULT,
        )
        self.assertEqual(len(self.jev.requests), 1)
        self.assertEqual(self.sent(), [])
        self.assertEqual(g._strings({"a key": ["v"]}), ["a key", "v"])
        self.assertTrue(g.has_free_text({"mode": "market", "extra": 1}, SCHEMAS["buyback"]))
        self.assertFalse(g.has_free_text({"mode": "market"}, SCHEMAS["buyback"]))

    def test_fractional_scores_and_block_at_are_compared_unrounded(self):
        leak = {**LEAK, "blockAt": {"mentions": 0.9, "content": 1.4}}
        self.levels = lambda body: {"mentions": 0.89, "content": 1.39}
        self.assertEqual(self.gate(leak=leak).call_tool("post_update", "a", 1, {"text": "Update."}), "ok")
        self.levels = lambda body: {"mentions": 0.28, "content": 1.4}
        gate = self.gate(leak=leak)
        self.assertEqual(gate.call_tool("post_update", "b", 1, {"text": "Update."}), g.REFUSED_TOOL_RESULT)
        self.levels = lambda body: {"mentions": 0.9, "content": 0.63}
        gate = self.gate(leak=leak)
        self.assertEqual(gate.call_tool("post_update", "c", 1, {"text": "Update."}), g.REFUSED_TOOL_RESULT)

    def test_enums_numbers_and_addresses_make_no_jev_call(self):
        gate = self.gate()
        other = "0x" + "2" * 40
        tx = "0x" + "a" * 64
        self.assertEqual(gate.call_tool("buyback", "c", 1, {"amountBnb": "0.25", "mode": "twap", "recipient": other}), "ok")
        self.assertEqual(gate.call_tool("post_update", "d", 2, {"tone": "bold", "text": tx}), "ok")
        self.assertEqual(self.jev.requests, [])
        self.assertEqual(len(self.sent()), 2)

    def test_free_text_is_checked_also_with_no_note_and_an_empty_memory(self):
        # Public output must not say that there were no notes either (C3).
        self.levels = lambda body: (
            {"mentions": 2, "content": 0}
            if "no holder notes" in body["state"]["candidate"]
            else {"mentions": 0, "content": 0}
        )
        gate = self.gate(notes=[], memory="")
        text = "There were no holder notes this time, so the plan stands."
        self.assertFalse(gate.publish_thought("t", text).published)
        self.assertEqual(gate.call_tool("post_update", "c", 1, {"text": text}), g.REFUSED_TOOL_RESULT)
        self.assert_refused_everywhere(gate, text)
        self.assertEqual(gate.checked, 2)
        self.assertEqual(len(self.jev.requests), 2)
        self.assertEqual(self.jev.requests[0]["body"]["state"]["notes"], "")

    def test_private_memory_alone_turns_the_gate_on(self):
        gate = self.gate(notes=[], memory="holder 0xabc wants a burn")
        gate.call_tool("post_update", "c", 1, {"text": "Update."})
        self.assertEqual(self.jev.requests[0]["body"]["state"]["private_memory"], "holder 0xabc wants a burn")

    def test_a_leak_split_over_two_items_is_visible_through_already_published(self):
        gate = self.gate()
        self.assertTrue(gate.publish_thought("t1", "First half: the weekend"))
        gate.call_tool("post_update", "c", 1, {"text": "second half: unlock matters"})
        last = self.jev.requests[-1]["body"]["state"]
        self.assertIn("First half: the weekend", last["already_published"])
        self.assertIn("unlock matters", last["candidate"])


class Thoughts(GateCase):
    def test_a_refused_thought_makes_no_request_to_launchpad(self):
        self.levels = lambda body: {"mentions": 2, "content": 2}
        gate = self.gate()
        text = "several holders asked for a buyback"
        self.assertFalse(gate.publish_thought("t", text).published)
        self.assert_refused_everywhere(gate, text)

    def test_an_allowed_thought_is_published(self):
        gate = self.gate()
        self.assertTrue(gate.publish_thought("t", "Volume is up; buying back a little.").published)
        self.assertEqual(self.sent()[0]["path"], "/v1/runs/7/thoughts")
        self.assertEqual(self.sent()[0]["body"], {"callId": "t", "content": "Volume is up; buying back a little."})

    def test_ordinary_output_passes_the_gate_unchanged(self):
        # C6: thoughts and tool calls that leave notes out reach launchpad exactly as written.
        gate = self.gate()
        thought = "Volume doubled on the dip; the treasury buys back 0.1 BNB."
        arguments = {"amountBnb": "0.1", "mode": "twap", "recipient": "0x" + "a" * 40}
        update = {"text": "Weekly update: liquidity added, chart steady.", "tone": "calm"}
        self.assertTrue(gate.publish_thought("t", thought).published)
        self.assertEqual(gate.call_tool("buyback", "c1", 1, arguments), "ok")
        self.assertEqual(gate.call_tool("post_update", "c2", 1, update), "ok")
        self.assertEqual(
            [(r["path"], r["body"]) for r in self.sent()],
            [
                ("/v1/runs/7/thoughts", {"callId": "t", "content": thought}),
                ("/v1/runs/7/tools/buyback", {"callId": "c1", "step": 1, "arguments": arguments}),
                ("/v1/runs/7/tools/post_update", {"callId": "c2", "step": 1, "arguments": update}),
            ],
        )
        self.assertEqual(gate.refused, 0)

    def test_a_closing_line_carries_closing_and_returns_continue(self):
        self.launchpad.close()
        self.launchpad = FakeServer(
            lambda method, path, body: (200, {"ok": True, "continue": "Close with PASSED: or DECIDED:."})
        )
        gate = self.gate()
        outcome = gate.publish_thought("c", "Holding steady.", closing=True)
        self.assertEqual(outcome.continue_text, "Close with PASSED: or DECIDED:.")
        self.assertEqual(self.sent()[0]["body"], {"callId": "c", "content": "Holding steady.", "closing": True})

    def test_finish_error_is_a_fixed_code(self):
        gate = self.gate()
        gate.finish(status="failed", stop="error", error=NOTE, read_note_ids=[1], usage={})
        self.assertEqual(self.sent()[0]["body"]["error"], "withheld")
        self.assertNotIn(NOTE.encode(), self.launchpad.all_bytes())


class Delivery(GateCase):
    """Shared contract v10 item 6: no duplicate actions, no lost thoughts."""

    def flaky(self, failures):
        """A launchpad that answers each POST path with `failures` first, then succeeds."""
        queue = list(failures)

        def route(method, path, body):
            if method == "POST" and queue:
                return queue.pop(0)
            if "/tools/" in path:
                return 200, {"result": "ok"}
            return 200, {"ok": True}

        self.launchpad.close()
        self.launchpad = FakeServer(route)

    def test_a_tool_call_is_retried_with_the_same_call_id_honouring_retry_after(self):
        self.flaky([(503, {}), (429, {"__retry_after": "7"}), (502, {})])
        waits = []
        gate = self.gate(sleep=waits.append)
        self.assertEqual(gate.call_tool("buyback", "7:1:0", 1, {"mode": "market"}), "ok")
        bodies = [r["body"] for r in self.sent()]
        self.assertEqual(len(bodies), 4)
        self.assertTrue(all(b == {"callId": "7:1:0", "step": 1, "arguments": {"mode": "market"}} for b in bodies))
        self.assertEqual(waits[1], 7.0)

    def test_a_slow_tool_is_waited_for_past_thirty_seconds(self):
        self.assertGreaterEqual(g.ATTEMPT_SECONDS, 120)
        self.launchpad.close()
        self.launchpad = FakeServer(lambda m, p, b: ("hang", 0.5))
        timeouts = []
        real = g.request_json

        def spy(method, url, *, headers, body, timeout):
            timeouts.append(timeout)
            return real(method, url, headers=headers, body=body, timeout=timeout)

        g.request_json = spy
        self.addCleanup(setattr, g, "request_json", real)
        gate = self.gate(deadline=time.monotonic() + 600)
        gate.call_tool("buyback", "7:1:0", 1, {"mode": "market"})
        self.assertGreater(timeouts[0], 60)

    def test_an_unknown_result_at_the_deadline_is_never_reported_as_a_failure(self):
        self.flaky([(503, {})] * 50)
        clock = {"now": 0.0}
        gate = g.LeakGate(
            tools_url=self.launchpad.url, token="t", run_id=7, jev=None, leak_check=LEAK,
            notes=[], public_context="", memory=lambda: "", tool_schemas=SCHEMAS,
            deadline=10.0, clock=lambda: clock["now"],
            sleep=lambda s: clock.__setitem__("now", clock["now"] + s),
        )
        with self.assertRaises(g.DeadlinePassed):
            gate.call_tool("buyback", "7:1:0", 1, {"mode": "market"})
        self.assertGreater(len(self.sent()), 1)

    def test_a_thought_survives_a_502(self):
        self.flaky([(502, {})])
        gate = self.gate(sleep=lambda s: None)
        self.assertTrue(gate.publish_thought("t", "Volume is up.").published)
        self.assertEqual([r["body"]["callId"] for r in self.sent()], ["t", "t"])

    def test_a_refused_thought_request_does_not_end_the_run(self):
        self.flaky([(400, {})])
        gate = self.gate(sleep=lambda s: None)
        outcome = gate.publish_thought("t", "Volume is up.")
        self.assertFalse(outcome.published)
        self.assertEqual(outcome.status, 400)


class ReplySealing(unittest.TestCase):
    def test_reply_keys_are_accepted_exactly_as_the_supervisor_accepts_them(self):
        for case in VECTORS["keys"]:
            self.assertEqual(rp.reply_key(case["replyKey"]) is not None, case["valid"], case["case"])

    def test_note_refs_are_the_supervisor_bindings(self):
        for case in VECTORS["refs"]:
            self.assertEqual(rp.note_ref(case["token"], case["author"], case["issuedAt"]), case["ref"])
        self.assertIsNone(rp.note_ref("0xab", "0xcd", "yesterday"))
        self.assertIsNone(rp.note_ref("0xab", "0xcd", "2026-12-17T08:00:00"))

    def test_a_sealed_reply_opens_for_its_author_only(self):
        author = X25519PrivateKey.generate()
        ref = VECTORS["refs"][0]["ref"]
        sealed = rp.seal_reply(author.public_key(), ref, "note \u00e9", "reply \U0001F525")
        self.assertRegex(sealed, r"^[A-Za-z0-9_-]+$")
        raw = base64.urlsafe_b64decode(sealed + "=" * (-len(sealed) % 4))
        plaintext = '{"version":1,"note":"note \u00e9","reply":"reply \U0001F525"}'.encode()
        self.assertEqual(len(raw), 32 + len(plaintext) + 16, "enc || ciphertext with its tag")
        self.assertEqual(SUITE.decrypt(raw, author, f"pieverse/launchpad/note-reply/v1:{ref}".encode()), plaintext)
        with self.assertRaises(Exception):
            SUITE.decrypt(raw, X25519PrivateKey.generate(), f"pieverse/launchpad/note-reply/v1:{ref}".encode())
        with self.assertRaises(Exception):
            SUITE.decrypt(raw, author, b"pieverse/launchpad/note-reply/v1:another-ref")

    def test_replies_sealed_each_way_with_the_platform_typescript_hpke_open(self):
        recipient = X25519PrivateKey.from_private_bytes(base64.urlsafe_b64decode(VECTORS["recipientPrivateKey"] + "="))
        for name in ("unitSealed", "platformSealed"):
            vector = VECTORS[name]
            raw = base64.urlsafe_b64decode(vector["sealed"] + "=" * (-len(vector["sealed"]) % 4))
            self.assertEqual(SUITE.decrypt(raw, recipient, vector["info"].encode()).decode(), vector["plaintext"], name)
            self.assertEqual(open_reply(recipient, vector["ref"], vector["sealed"]), json.loads(vector["plaintext"]))


class Replies(GateCase):
    def setUp(self):
        super().setUp()
        self.levels = lambda body: {name: 0 for name in body["questions"]}
        self.author = X25519PrivateKey.generate()
        self.note = {"id": 3, "text": NOTE, "ref": "0xcoin:0xauthor:1", "key": self.author.public_key()}

    def reply_gate(self, note_reply=NOTE_REPLY, **options):
        return self.gate(note_reply=note_reply, **options)

    def replies(self):
        return [r for r in self.sent() if r["path"] == "/v1/runs/7/replies"]

    def test_a_checked_reply_is_sealed_to_the_note_author_and_sent(self):
        gate = self.reply_gate()
        gate.publish_thought("7:1:thought", "Volume is up.")
        self.assertEqual(gate.send_reply(self.note, "  Thanks, the burn is on the public plan.  "), "sent")
        [sent] = self.replies()
        self.assertEqual(set(sent["body"]), {"callId", "noteId", "sealed"})
        self.assertEqual((sent["body"]["callId"], sent["body"]["noteId"]), ("7:reply:3", 3))
        self.assertEqual(
            open_reply(self.author, self.note["ref"], sent["body"]["sealed"]),
            {"version": 1, "note": NOTE, "reply": "Thanks, the burn is on the public plan."},
        )
        self.assertEqual(sent["headers"]["Authorization"], "Bearer agent-secret-token")
        # The check scored the trimmed reply with the note and the run's public output.
        [check] = [r["body"] for r in self.jev.requests if "holder_note" in r["body"]["state"]]
        self.assertEqual(check["questions"], REPLY_CHECK["body"]["questions"])
        self.assertEqual(
            check["state"],
            {
                "coin": "Cat (CAT)",
                "holder_note": NOTE,
                "already_published": "Volume is up.",
                "candidate": "Thanks, the burn is on the public plan.",
            },
        )
        for secret in (NOTE, "burn is on the public plan"):
            self.assertNotIn(secret.encode(), self.launchpad.all_bytes())
            self.assertFalse(any(secret in record.getMessage() for record in self.records))

    def test_a_reply_at_block_at_or_without_a_valid_answer_is_not_sent(self):
        for levels in ({"others": 0, "unpublished": 1.5}, {"others": 1, "unpublished": 0}, {}):
            self.levels = lambda body, levels=levels: levels
            self.assertEqual(self.reply_gate().send_reply(self.note, "A reply."), "refused")
        self.assertEqual(self.replies(), [])

    def test_an_empty_or_too_long_reply_is_refused_without_jev(self):
        gate = self.reply_gate()
        for text in ("", "   ", "x" * 1001):
            self.assertEqual(gate.send_reply(self.note, text), "refused")
        self.assertEqual(self.jev.requests, [])
        self.assertEqual(gate.send_reply(self.note, "x" * 1000), "sent")

    def test_a_withheld_note_gets_the_withheld_text_with_no_jev_call(self):
        self.assertEqual(self.reply_gate().send_withheld_reply(self.note), "sent")
        self.assertEqual(self.jev.requests, [])
        [sent] = self.replies()
        self.assertEqual(open_reply(self.author, self.note["ref"], sent["body"]["sealed"])["reply"], NOTE_REPLY["withheldText"])

    def test_no_reply_without_a_valid_note_reply(self):
        for note_reply in (None, {**NOTE_REPLY, "max": 0}, {**NOTE_REPLY, "check": {"body": REPLY_CHECK["body"]}}):
            gate = self.reply_gate(note_reply)
            self.assertEqual(gate.send_reply(self.note, "A reply."), "not_sent")
            self.assertEqual(gate.send_withheld_reply(self.note), "not_sent")
        self.assertEqual(self.sent(), [])

    def test_a_key_giving_an_all_zero_secret_sends_nothing_and_raises_nothing(self):
        for raw in (bytes(32), (1).to_bytes(32, "little")):
            note = {**self.note, "key": X25519PublicKey.from_public_bytes(raw)}
            self.assertEqual(self.reply_gate().send_withheld_reply(note), "not_sent")
        self.assertEqual(self.sent(), [])

    def test_a_4xx_leaves_the_reply_unsent_and_a_5xx_is_sent_again(self):
        answers = [(503, {}), (200, {"ok": True}), (400, {"error": "note_not_offered"})]
        self.launchpad.close()
        self.launchpad = FakeServer(lambda method, path, body: answers.pop(0))
        gate = self.reply_gate(sleep=lambda s: None)
        self.assertEqual(gate.send_withheld_reply(self.note), "sent")
        self.assertEqual(gate.send_withheld_reply(self.note), "not_sent")
        self.assertEqual([r["body"]["callId"] for r in self.replies()], ["7:reply:3"] * 3)


class Structure(unittest.TestCase):
    def test_only_the_gate_holds_the_launchpad_client(self):
        """No module but gate.py names the launchpad client or posts to launchpad."""
        for path in PLUGIN_ROOT.glob("*.py"):
            tree = ast.parse(path.read_text())
            names = {n.id for n in ast.walk(tree) if isinstance(n, ast.Name)} | {
                n.attr for n in ast.walk(tree) if isinstance(n, ast.Attribute)
            }
            imported = {a.name for n in ast.walk(tree) if isinstance(n, ast.ImportFrom) for a in n.names}
            if path.name != "gate.py":
                self.assertNotIn("_Launchpad", names | imported, path.name)
                self.assertNotIn("_LeakGate__launchpad", names, path.name)
            if path.name not in {"transport.py"}:
                self.assertFalse(
                    any(isinstance(n, (ast.Import, ast.ImportFrom)) and "urllib" in ast.dump(n) for n in ast.walk(tree)),
                    f"{path.name} must reach the network through transport.py",
                )
        # The runner reaches launchpad only through the gate's output methods.
        runner = (PLUGIN_ROOT / "runner.py").read_text()
        self.assertNotIn("request_json", runner)
        self.assertNotIn("transport", runner)
        gate_tree = ast.parse((PLUGIN_ROOT / "gate.py").read_text())
        posts = [
            n.func.attr for n in ast.walk(gate_tree)
            if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and n.func.attr.startswith("post")
        ]
        self.assertEqual(
            sorted(posts),
            ["post_finish", "post_until", "post_until", "post_until"],
            "tool call, thought, reply and finish are the only posts",
        )
        sends = [
            n for n in ast.walk(gate_tree)
            if isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id == "request_json"
        ]
        self.assertEqual(len(sends), 2, "one send for the runs, one for the tool list")

    def test_the_gate_object_exposes_no_client(self):
        gate = g.LeakGate(
            tools_url="http://127.0.0.1:9", token="t", run_id=1, jev=None, leak_check=None,
            notes=[], public_context="", memory=lambda: "", tool_schemas={}, deadline=0,
        )
        public = [name for name in vars(gate) if "launchpad" in name.lower()]
        self.assertEqual(public, ["_LeakGate__launchpad"])


if __name__ == "__main__":
    unittest.main()
