from __future__ import annotations

import base64
import json
import logging
import os
import socket
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path
from unittest import mock

from plugin_loader import plugin  # noqa: F401
from pieverse_launchpad import runner as r
from pieverse_launchpad.gate import REFUSED_TOOL_RESULT
from pieverse_launchpad.jev import JevClient
from pieverse_launchpad.memory import KEPT_NOTES, MemoryStore, NoteStore
from pieverse_launchpad.activity import RunActivity
from pieverse_launchpad.model import ModelClient, ModelFailure
from pieverse_launchpad.service import LaunchpadService, read_settings

from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

from pieverse_launchpad.reply import note_ref
from fakes import TOOLS, FakeServer, jev_route, launchpad_route
from test_gate import AUTHOR, LEAK, NOTE, NOTE_REPLY, open_reply

SECRET_NOTE = "my secret plan: sell the dev wallet into the rally"
SCORING = {
    "body": {
        "model": "jev-test",
        "state": {"context": "notes", "coin": "Cat (CAT)"},
        "questions": {"authority": {"type": "score", "instructions": "x", "criteria": ["a", "b", "c"]}},
    }
}


def run_body(**overrides):
    body = {
        "version": 1,
        "runId": 42,
        "coin": {"token": "0x" + "c" * 40, "name": "Cat", "symbol": "CAT"},
        "model": "test/model",
        "system": "You are the Cat agent.",
        "context": "Price 1.2, volume up.",
        "notes": [
            {"id": 1, "author": AUTHOR, "issuedAt": "2026-12-17T00:00:00Z", "text": NOTE},
            {"id": 2, "author": AUTHOR, "issuedAt": "2026-12-17T00:00:01Z", "text": SECRET_NOTE},
            {"id": 3, "author": AUTHOR, "issuedAt": "2026-12-17T00:00:02Z", "unread": True},
        ],
        "noteScoring": SCORING,
        "leakCheck": LEAK,
        "maxSeconds": 30,
        "maxCostUsd": 1.0,
    }
    body.update(overrides)
    return body


def tool_call(call_id, name, arguments):
    return {"id": call_id, "type": "function", "function": {"name": name, "arguments": json.dumps(arguments)}}


class FakeModel:
    def __init__(self, replies, cost_per_call=0.01):
        self.replies = list(replies)
        self.requests: list[dict] = []
        self.cost = 0.0
        self.cost_per_call = cost_per_call

    def chat(self, model, messages, tools, deadline, *, options=None, tool_choice="auto"):
        self.requests.append(
            {
                "model": model,
                "messages": json.loads(json.dumps(messages)),
                "tools": tools,
                "options": options,
                "tool_choice": tool_choice,
                "deadline": deadline,
            }
        )
        self.cost += self.cost_per_call
        if not self.replies:
            return {"content": ""}, {"prompt_tokens": 1, "completion_tokens": 1}
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply, {"prompt_tokens": 10, "completion_tokens": 5}

    def key_usage(self, deadline):
        return 5.0 + self.cost


class RunnerCase(unittest.TestCase):
    def setUp(self):
        self.home = Path(tempfile.mkdtemp())
        self.memory = MemoryStore(self.home / "launchpad" / "private-memory.txt")
        self.notes = NoteStore(self.home / "launchpad" / "opened-notes.json")
        self.launchpad = FakeServer(launchpad_route())
        self.levels = lambda body: {k: 0 for k in body["questions"]}
        self.jev = FakeServer(jev_route(lambda body: self.levels(body)))
        self.addCleanup(self.launchpad.close)
        self.addCleanup(self.jev.close)
        self.records: list[logging.LogRecord] = []
        handler = logging.Handler()
        handler.emit = self.records.append
        logging.getLogger().addHandler(handler)
        logging.getLogger().setLevel(logging.DEBUG)
        self.addCleanup(logging.getLogger().removeHandler, handler)

    def settings(self, **overrides):
        values = dict(
            tools_url=self.launchpad.url,
            token="agent-secret-token",
            jev_key="jev-secret-key",
            gateway_url="http://gateway.invalid/v1",
            gateway_key="sk-coin",
        )
        values.update(overrides)
        return r.Settings(**values)

    def execute(self, model, body=None, activity=None, **settings):
        self.model = model
        return r.execute(
            body or run_body(),
            self.settings(**settings),
            self.memory,
            note_store=self.notes,
            jev_factory=lambda key: JevClient(key, url=self.jev.url, sleep=lambda s: None),
            model_factory=lambda url, key: model,
            activity_factory=lambda: activity,
            sleep=lambda s: None,
        )

    def serve(self, route):
        self.launchpad.close()
        self.launchpad = FakeServer(route)

    def posts(self, kind):
        return [q for q in self.launchpad.requests if q["method"] == "POST" and q["path"].split("/")[-1 if kind != "tools" else -2] == kind]

    def finish(self):
        finishes = self.posts("finish")
        self.assertEqual(len(finishes), 1)
        return finishes[0]["body"]

    def assert_no_leak(self):
        logs = "\n".join(rec.getMessage() for rec in self.records)
        for secret in (NOTE, SECRET_NOTE, "agent-secret-token", "jev-secret-key", "sk-coin"):
            self.assertNotIn(secret, logs)
        for secret in (NOTE, SECRET_NOTE):
            self.assertNotIn(secret.encode(), self.launchpad.all_bytes())


class Runs(RunnerCase):
    def test_a_run_scores_notes_calls_tools_withholds_a_thought_and_finishes(self):
        self.levels = lambda body: (
            {k: 2 for k in body["questions"]}
            if "holders asked" in body["state"].get("candidate", "")
            else {k: 0 for k in body["questions"]}
        )
        model = FakeModel(
            [
                {
                    "content": "several holders asked for a buyback",
                    "tool_calls": [tool_call("a", "buyback", {"amountBnb": "0.1", "mode": "market"})],
                },
                {"content": None, "tool_calls": [tool_call("b", "post_update", {"text": NOTE})]},
                {"content": "Volume is up, so the treasury buys back a little."},
            ]
        )
        report = self.execute(model)
        self.assertEqual(report.stop, "model")
        # The model saw both opened notes with their scores, and the unread one not at all.
        prompt = model.requests[0]["messages"][1]["content"]
        self.assertIn(NOTE, prompt)
        self.assertIn(SECRET_NOTE, prompt)
        self.assertIn('"scores": {"authority": 0', prompt)
        self.assertEqual([t["function"]["name"] for t in model.requests[0]["tools"]], ["post_update", "buyback", "private_memory_save"])
        # Note scoring added only holder_note.
        scoring = [q["body"] for q in self.jev.requests if "holder_note" in q["body"]["state"]]
        self.assertEqual(len(scoring), 2)
        self.assertEqual(set(scoring[0]["state"]), {"context", "coin", "holder_note"})
        # The withheld thought and the copied note never reached launchpad.
        self.assertEqual([q["path"] for q in self.posts("tools")], ["/v1/runs/42/tools/buyback"])
        self.assertEqual(model.requests[2]["messages"][-1]["content"], REFUSED_TOOL_RESULT)
        thoughts = [q["body"]["content"] for q in self.posts("thoughts")]
        self.assertEqual(thoughts, ["Volume is up, so the treasury buys back a little."])
        finish = self.finish()
        self.assertEqual(finish["status"], "done")
        self.assertEqual(finish["stop"], "model")
        self.assertEqual(finish["readNoteIds"], [1, 2])
        self.assertEqual(finish["usage"]["modelCalls"], 3)
        self.assertAlmostEqual(finish["usage"]["costUsd"], 0.03)
        self.assertEqual(report.refused, 2)
        self.assert_no_leak()

    def test_a_refused_closing_line_is_asked_for_once_then_dropped(self):
        self.levels = lambda body: (
            {k: 2 for k in body["questions"]} if "candidate" in body["state"] else {k: 0 for k in body["questions"]}
        )
        model = FakeModel([{"content": "several holders asked for a buyback"}, {"content": "holders want it, so buyback"}])
        self.execute(model)
        self.assertEqual(len(model.requests), 2)
        self.assertEqual(model.requests[1]["messages"], r.closing_request(run_body(), []))
        self.assertEqual(self.posts("thoughts"), [])
        self.assertEqual(self.finish()["status"], "done")
        self.assert_no_leak()

    def test_a_rewritten_closing_line_is_published(self):
        self.levels = lambda body: (
            {k: 2 for k in body["questions"]} if "holders" in body["state"].get("candidate", "") else {k: 0 for k in body["questions"]}
        )
        model = FakeModel([{"content": "holders asked, so buyback"}, {"content": "Bought back on the dip."}])
        self.execute(model)
        self.assertEqual([q["body"]["content"] for q in self.posts("thoughts")], ["Bought back on the dip."])

    def test_a_run_without_a_valid_leak_check_never_starts(self):
        for leak in [None, {"body": LEAK["body"]}, {"blockAt": LEAK["blockAt"]}]:
            self.launchpad.requests.clear()
            model = FakeModel([{"content": "x"}])
            self.execute(model, run_body(leakCheck=leak))
            self.assertEqual(model.requests, [])
            self.assertEqual(self.posts("tools"), [])
            finish = self.finish()
            self.assertEqual((finish["status"], finish["stop"], finish["error"]), ("failed", "error", "invalid_leak_check"))
            self.assertEqual(finish["readNoteIds"], [])

    def test_a_missing_jev_key_fails_the_run(self):
        model = FakeModel([{"content": "x"}])
        self.execute(model, jev_key=None)
        self.assertEqual(model.requests, [])
        self.assertEqual(self.jev.requests, [])
        self.assertEqual(self.finish()["error"], "jev_key_missing")

    def test_an_unscorable_note_stays_unread(self):
        self.levels = lambda body: (
            {} if body["state"].get("holder_note") == SECRET_NOTE else {k: 0 for k in body["questions"]}
        )
        model = FakeModel([{"content": "Done."}])
        self.execute(model)
        prompt = model.requests[0]["messages"][1]["content"]
        self.assertIn(NOTE, prompt)
        self.assertNotIn(SECRET_NOTE, prompt)
        self.assertEqual(self.finish()["readNoteIds"], [1])

    def test_run_not_active_stops_without_finish(self):
        self.launchpad.close()
        self.launchpad = FakeServer(launchpad_route(not_active=True))
        model = FakeModel([{"content": None, "tool_calls": [tool_call("a", "buyback", {"mode": "market"})]}, {"content": "more"}])
        report = self.execute(model)
        self.assertEqual(report.stop, "run_not_active")
        self.assertEqual(len(model.requests), 1)
        self.assertEqual(self.posts("finish"), [])

    def test_the_cost_cap_stops_the_run(self):
        model = FakeModel(
            [{"content": None, "tool_calls": [tool_call(str(i), "buyback", {"mode": "market"})]} for i in range(10)],
            cost_per_call=0.4,
        )
        self.execute(model)
        finish = self.finish()
        self.assertEqual((finish["status"], finish["stop"]), ("done", "cost_cap"))
        # One step leaves room for the closing call only; both stay within maxCostUsd.
        self.assertEqual(finish["usage"]["modelCalls"], 2)
        self.assertLessEqual(finish["usage"]["costUsd"], 1.0)
        self.assertEqual(model.requests[-1]["tool_choice"], "none")

    def test_max_steps_stops_the_run(self):
        model = FakeModel(
            [{"content": None, "tool_calls": [tool_call(str(i), "buyback", {"mode": "market"})]} for i in range(40)],
            cost_per_call=0,
        )
        self.execute(model)
        self.assertEqual(self.finish()["stop"], "max_steps")
        # The steps, then one closing call without tools.
        self.assertEqual(len(model.requests), r.MAX_STEPS + 1)
        self.assertEqual(model.requests[-1]["tool_choice"], "none")
        # A run's own maxSteps is honoured below the unit's ceiling.
        self.launchpad.requests.clear()
        model = FakeModel(
            [{"content": None, "tool_calls": [tool_call(str(i), "buyback", {"mode": "market"})]} for i in range(40)],
            cost_per_call=0,
        )
        self.execute(model, run_body(maxSteps=4))
        self.assertEqual(self.finish()["stop"], "max_steps")
        self.assertEqual(len(model.requests), 5)

    def test_a_model_failure_finishes_failed(self):
        self.execute(FakeModel([ModelFailure(502)]))
        finish = self.finish()
        self.assertEqual((finish["status"], finish["error"]), ("failed", "model_unavailable"))

    def test_private_memory_stays_in_the_unit(self):
        saved = "Remember: holder " + AUTHOR + " wants " + SECRET_NOTE
        model = FakeModel([{"content": None, "tool_calls": [tool_call("m", "private_memory_save", {"content": saved})]}, {"content": "Done."}])
        self.execute(model)
        self.assertEqual(self.memory.read(), saved)
        self.assertNotIn(saved.encode(), self.launchpad.all_bytes())
        too_long = FakeModel([{"content": None, "tool_calls": [tool_call("m", "private_memory_save", {"content": "x" * 4001})]}, {"content": "Done."}])
        self.launchpad.requests.clear()
        self.execute(too_long)
        self.assertEqual(self.memory.read(), saved)
        # The next run gives the model its memory back.
        self.assertIn(saved, too_long.requests[0]["messages"][1]["content"])

    def test_tools_unavailable_fails_the_run(self):
        def route(method, path, body):
            return (503, {}) if method == "GET" else (200, {"ok": True})

        self.launchpad.close()
        self.launchpad = FakeServer(route)
        model = FakeModel([{"content": "x"}])
        self.execute(model)
        self.assertEqual(model.requests, [])
        self.assertEqual(self.finish()["error"], "tools_unavailable")


class V10(RunnerCase):
    """Same behaviour as the coin's normal run (shared contract v10)."""

    def test_a_502_on_a_thought_still_reaches_finish(self):
        failed = {"left": 1}

        def route(method, path, body):
            if method == "GET":
                return 200, {"tools": TOOLS}
            if path.endswith("/thoughts") and failed["left"]:
                failed["left"] -= 1
                return 502, {}
            return (200, {"result": "ok"}) if "/tools/" in path else (200, {"ok": True})

        self.serve(route)
        model = FakeModel(
            [
                {"content": "Volume is up.", "tool_calls": [tool_call("a", "buyback", {"mode": "market"})]},
                {"content": "Bought back on the dip."},
            ]
        )
        report = self.execute(model)
        self.assertEqual((report.status, report.stop), ("done", "model"))
        self.assertEqual(self.finish()["stop"], "model")
        self.assertEqual(
            [q["body"]["content"] for q in self.posts("thoughts")],
            ["Volume is up.", "Volume is up.", "Bought back on the dip."],
        )

    def test_a_tool_result_unknown_at_the_deadline_finishes_timeout(self):
        def route(method, path, body):
            if method == "GET":
                return 200, {"tools": TOOLS}
            return (503, {}) if "/tools/" in path else (200, {"ok": True})

        self.serve(route)
        clock = {"now": 0.0}
        model = FakeModel([{"content": None, "tool_calls": [tool_call("a", "buyback", {"mode": "market"})]}, {"content": "x"}])
        r.execute(
            run_body(),
            self.settings(),
            self.memory,
            note_store=self.notes,
            jev_factory=lambda key: JevClient(key, url=self.jev.url, sleep=lambda s: None),
            model_factory=lambda url, key: model,
            activity_factory=lambda: None,
            clock=lambda: clock["now"],
            sleep=lambda s: clock.__setitem__("now", clock["now"] + s),
        )
        self.assertEqual(len(model.requests), 1, "the model is never told the call failed")
        finish = self.finish()
        self.assertEqual((finish["status"], finish["stop"]), ("done", "timeout"))
        self.assertGreater(len(self.posts("tools")), 1)
        self.assertEqual({q["body"]["callId"] for q in self.posts("tools")}, {"42:1:0"})

    def test_think_text_is_removed_before_check_and_publish(self):
        self.levels = lambda body: (
            {k: 2 for k in body["questions"]} if "holder" in body["state"].get("candidate", "") else {k: 0 for k in body["questions"]}
        )
        reply = {
            "content": "<think>holder 1 wants a buyback</think>Volume is up.",
            "reasoning": "kept",
            "tool_calls": [tool_call("a", "buyback", {"mode": "market"})],
        }
        model = FakeModel([reply, {"content": "<think>the holder notes</think>Bought back on the dip.<think>unclosed"}])
        self.execute(model)
        self.assertEqual(
            [q["body"]["content"] for q in self.posts("thoughts")], ["Volume is up.", "Bought back on the dip."]
        )
        candidates = [q["body"]["state"].get("candidate", "") for q in self.jev.requests]
        self.assertFalse(any("<think" in c or "holder" in c for c in candidates))
        # The assistant message goes back as returned, reasoning fields included.
        self.assertEqual(model.requests[1]["messages"][2], {**reply, "role": "assistant"})

    def test_request_options_go_with_every_model_call(self):
        request = {"max_tokens": 900, "reasoning": {"effort": "low"}}
        model = FakeModel([{"content": "Done."}])
        self.execute(model, run_body(request=request))
        self.assertEqual(model.requests[0]["options"], request)

    def test_a_closing_line_is_marked_and_continue_goes_on(self):
        answered = {"continue": 1}

        def route(method, path, body):
            if method == "GET":
                return 200, {"tools": TOOLS}
            if path.endswith("/thoughts") and body.get("closing") and answered["continue"]:
                answered["continue"] -= 1
                return 200, {"ok": True, "continue": "No treasury rules yet: set them, then close."}
            return (200, {"result": "ok"}) if "/tools/" in path else (200, {"ok": True})

        self.serve(route)
        model = FakeModel(
            [
                {"content": "PASSED: holding."},
                {"content": None, "tool_calls": [tool_call("a", "buyback", {"mode": "market"})]},
                {"content": "PASSED: rules set, holding."},
            ]
        )
        self.execute(model)
        self.assertEqual(model.requests[1]["messages"][-1], {"role": "user", "content": "No treasury rules yet: set them, then close."})
        thoughts = [q["body"] for q in self.posts("thoughts")]
        self.assertEqual([t.get("closing") for t in thoughts], [True, True])
        self.assertEqual(self.finish()["stop"], "model")
        self.assertEqual(len(model.requests), 3)

    def test_the_closing_call_after_the_steps_passes_the_gate(self):
        self.levels = lambda body: (
            {k: 2 for k in body["questions"]} if "holders" in body["state"].get("candidate", "") else {k: 0 for k in body["questions"]}
        )
        calls = [{"content": None, "tool_calls": [tool_call(str(i), "buyback", {"mode": "market"})]} for i in range(2)]
        model = FakeModel(calls + [{"content": "PASSED: holders asked, so nothing moved."}, {"content": "PASSED: market flat."}], cost_per_call=0)
        self.execute(model, run_body(maxSteps=2))
        self.assertEqual(model.requests[2]["messages"][-1]["content"], r.CLOSE_NOW)
        self.assertEqual(model.requests[2]["tool_choice"], "none")
        self.assertEqual(model.requests[3]["tools"], [])
        closing = [q["body"] for q in self.posts("thoughts")]
        self.assertEqual(closing, [{"callId": "42:close-retry", "content": "PASSED: market flat.", "closing": True}])
        self.assertEqual(self.finish()["stop"], "max_steps")
        self.assert_no_leak()

    def test_a_note_at_withhold_at_is_read_but_not_shown(self):
        scoring = {**SCORING, "withholdAt": {"authority": 2}}
        self.levels = lambda body: (
            {k: 3 for k in body["questions"]} if body["state"].get("holder_note") == SECRET_NOTE else {k: 0 for k in body["questions"]}
        )
        model = FakeModel([{"content": None, "tool_calls": [tool_call("p", "post_update", {"text": SECRET_NOTE})]}, {"content": "Done."}])
        self.execute(model, run_body(noteScoring=scoring))
        prompt = model.requests[0]["messages"][1]["content"]
        self.assertIn(NOTE, prompt)
        self.assertNotIn(SECRET_NOTE, prompt)
        self.assertEqual(self.finish()["readNoteIds"], [1, 2])
        # The withheld note still counts in the gate's checks.
        self.assertEqual(model.requests[1]["messages"][-1]["content"], REFUSED_TOOL_RESULT)
        self.assertEqual(self.posts("tools"), [])
        checks = [q["body"]["state"] for q in self.jev.requests if "candidate" in q["body"]["state"]]
        self.assertIn(SECRET_NOTE, checks[-1]["notes"])

    def test_an_expired_run_is_dropped_before_any_jev_or_model_call(self):
        model = FakeModel([{"content": "x"}])
        report = self.execute(model, run_body(expiresAt="2020-01-01T00:00:00Z"))
        self.assertEqual(report.stop, "expired")
        self.assertEqual(model.requests, [])
        self.assertEqual(self.jev.requests, [])
        self.assertEqual(self.launchpad.requests, [])

    def test_a_run_holds_the_activity_lease_until_finish(self):
        events = []

        class Lease:
            def start(self):
                events.append("start")

            def finish(self):
                events.append(("finish", len(self_.posts("finish"))))

        self_ = self
        self.execute(FakeModel([{"content": "Done."}]), activity=Lease())
        self.assertEqual(events, ["start", ("finish", 1)])

    def test_a_refused_lease_fails_the_run_before_any_model_call(self):
        model = FakeModel([{"content": "x"}])
        self.execute(model, activity=RunActivity("/nonexistent/activity.sock", timeout=1))
        self.assertEqual(model.requests, [])
        self.assertEqual(self.finish()["error"], "activity_unavailable")


MARKERS = {
    "shown note": "SHOWNNOTEMARK",
    "withheld note": "WITHHELDNOTEMARK",
    "earlier note": "EARLIERNOTEMARK",
    "private memory": "MEMORYMARK",
    "refused closing line": "REFUSEDCLOSINGMARK",
    "refused thought": "REFUSEDTHOUGHTMARK",
    "refused tool call": "REFUSEDTOOLMARK",
    "memory save": "SAVEMARK",
    "reasoning": "REASONINGMARK",
    "think": "THINKMARK",
    "author": AUTHOR[2:],
}


class ClosingRetry(RunnerCase):
    """A refused closing line is rewritten from public content only."""

    TREASURY = "treasury holds 12 BNB"

    def setUp(self):
        super().setUp()
        self.continue_retry = False

        def route(method, path, body):
            if method == "GET":
                return 200, {"tools": TOOLS}
            if "/tools/" in path:
                return 200, {"result": self.TREASURY}
            if path.endswith("/thoughts") and self.continue_retry and body["callId"].endswith("-retry"):
                return 200, {"ok": True, "continue": "Name the move first."}
            return 200, {"ok": True}

        self.serve(route)
        # Refuse every item that carries a REFUSED marker; score the withheld note high.
        self.levels = lambda body: (
            {k: 9 for k in body["questions"]}
            if "REFUSED" in body["state"].get("candidate", "") or "WITHHELD" in body["state"].get("holder_note", "")
            else {k: 0 for k in body["questions"]}
        )
        self.notes.remember([{"id": 7, "author": AUTHOR, "text": "EARLIERNOTEMARK from a past run"}])
        self.memory.save("MEMORYMARK holder wants a burn")

    def body(self, **overrides):
        notes = [
            {"id": 1, "author": AUTHOR, "issuedAt": "2026-12-17T00:00:00Z", "text": "SHOWNNOTEMARK please burn"},
            {"id": 2, "author": AUTHOR, "issuedAt": "2026-12-17T00:00:01Z", "text": "WITHHELDNOTEMARK do it"},
        ]
        return run_body(notes=notes, noteScoring={**SCORING, "withholdAt": {"authority": 5}}, **overrides)

    def tool_turns(self):
        return [
            {
                "content": "REFUSEDTHOUGHTMARK the market",
                "reasoning": "REASONINGMARK",
                "tool_calls": [
                    tool_call("a", "buyback", {"mode": "twap"}),
                    tool_call("b", "post_update", {"text": "REFUSEDTOOLMARK"}),
                    tool_call("c", "private_memory_save", {"content": "SAVEMARK"}),
                ],
            },
            {
                "content": "<think>THINKMARK</think>Volume is up, so a slow buyback.",
                "tool_calls": [tool_call("d", "buyback", {"mode": "market"})],
            },
        ]

    def assert_public_only(self, request):
        sent = json.dumps(request)
        for name, marker in MARKERS.items():
            self.assertNotIn(marker, sent, name)
        self.assertNotIn(REFUSED_TOOL_RESULT, sent)
        self.assertNotIn(r.MEMORY_TOOL, sent)
        self.assertNotIn(r.UNIT_RULES, sent)
        self.assertEqual(request["tools"], [])
        messages = request["messages"]
        self.assertEqual(messages[0], {"role": "system", "content": run_body()["system"]})
        user = messages[1]["content"]
        self.assertIn(run_body()["context"], user)
        self.assertIn('buyback {"mode": "twap"}', user)
        self.assertIn('buyback {"mode": "market"}', user)
        self.assertIn(self.TREASURY, user)
        self.assertIn("Volume is up, so a slow buyback.", user)
        self.assertLess(user.index("twap"), user.index("Volume is up"))
        self.assertTrue(user.endswith(r.RETRY_CLOSING))
        self.assertEqual(len(messages), 2)

    def test_the_retry_carries_public_content_only(self):
        model = FakeModel(self.tool_turns() + [{"content": "REFUSEDCLOSINGMARK"}, {"content": "PASSED: slow buyback."}])
        self.execute(model, self.body())
        self.assert_public_only(model.requests[3])
        closing = [q["body"] for q in self.posts("thoughts") if q["body"].get("closing")]
        self.assertEqual(closing, [{"callId": "42:3:closing-retry", "content": "PASSED: slow buyback.", "closing": True}])
        self.assertEqual(self.finish()["stop"], "model")

    def test_the_run_request_options_go_with_the_retry(self):
        request = {"max_tokens": 900, "reasoning": {"effort": "low"}}
        model = FakeModel([{"content": "REFUSEDCLOSINGMARK"}, {"content": "PASSED: flat."}])
        self.execute(model, self.body(request=request))
        self.assertEqual(model.requests[1]["options"], request)
        self.assertEqual(model.requests[1]["tools"], [])
        self.assertEqual(self.finish()["usage"]["modelCalls"], 2)

    def test_a_refused_retry_publishes_nothing(self):
        model = FakeModel(self.tool_turns() + [{"content": "REFUSEDCLOSINGMARK"}, {"content": "REFUSEDCLOSINGMARK again"}])
        self.execute(model, self.body())
        self.assertEqual(len(model.requests), 4)
        self.assert_public_only(model.requests[3])
        self.assertEqual([q for q in self.posts("thoughts") if q["body"].get("closing")], [])
        self.assertEqual(self.finish()["stop"], "model")

    def test_continue_after_an_accepted_retry_goes_on_in_the_run(self):
        self.continue_retry = True
        model = FakeModel(
            self.tool_turns()
            + [{"content": "REFUSEDCLOSINGMARK"}, {"content": "PASSED: slow buyback."}, {"content": "DECIDED: bought back."}]
        )
        self.execute(model, self.body())
        follow = model.requests[4]["messages"]
        self.assertEqual(follow[-2:], [
            {"role": "assistant", "content": "PASSED: slow buyback."},
            {"role": "user", "content": "Name the move first."},
        ])
        self.assertTrue(all(a["role"] != b["role"] for a, b in zip(follow[1:], follow[2:]) if a["role"] != "tool"))
        self.assertNotIn("REFUSEDCLOSINGMARK", json.dumps(follow))
        self.assertEqual(model.requests[4]["tools"][-1]["function"]["name"], r.MEMORY_TOOL)
        closing = [q["body"]["content"] for q in self.posts("thoughts") if q["body"].get("closing")]
        self.assertEqual(closing, ["PASSED: slow buyback.", "DECIDED: bought back."])
        self.assertEqual(self.finish()["stop"], "model")

    def test_the_closing_call_after_max_steps_takes_the_same_path(self):
        model = FakeModel(self.tool_turns() + [{"content": "REFUSEDCLOSINGMARK"}, {"content": "PASSED: slow buyback."}], cost_per_call=0)
        self.execute(model, self.body(maxSteps=2))
        self.assertEqual(model.requests[2]["messages"][-1]["content"], r.CLOSE_NOW)
        self.assert_public_only(model.requests[3])
        closing = [q["body"] for q in self.posts("thoughts") if q["body"].get("closing")]
        self.assertEqual(closing, [{"callId": "42:close-retry", "content": "PASSED: slow buyback.", "closing": True}])
        self.assertEqual(self.finish()["stop"], "max_steps")


class KeptNotes(RunnerCase):
    """Shared contract v11 item 2: the gate compares with notes opened in earlier runs."""

    def test_a_later_run_without_new_notes_still_guards_the_earlier_ones(self):
        self.execute(FakeModel([{"content": "Done."}]))
        self.launchpad.requests.clear()
        self.jev.requests.clear()
        # The next run opens no note; the model saved a holder's claim in an earlier run.
        model = FakeModel(
            [
                {"content": None, "tool_calls": [tool_call("p", "post_update", {"text": "Team says: " + SECRET_NOTE})]},
                {"content": "Market is flat."},
            ]
        )
        self.execute(model, run_body(notes=[]))
        self.assertEqual(model.requests[1]["messages"][-1]["content"], REFUSED_TOOL_RESULT)
        self.assertEqual(self.posts("tools"), [])
        # The model is not given the earlier notes, but Jev's `notes` holds them.
        self.assertNotIn(SECRET_NOTE, model.requests[0]["messages"][1]["content"])
        self.assertNotIn(NOTE, model.requests[0]["messages"][1]["content"])
        checks = [q["body"]["state"] for q in self.jev.requests if "candidate" in q["body"]["state"]]
        self.assertTrue(checks)
        self.assertIn(NOTE, checks[-1]["notes"])
        self.assertIn(SECRET_NOTE, checks[-1]["notes"])
        self.assertIn(AUTHOR, checks[-1]["notes"])
        self.assert_no_leak()

    def test_withheld_notes_are_kept_and_the_store_stays_at_the_newest_hundred(self):
        scoring = {**SCORING, "withholdAt": {"authority": 1}}
        self.levels = lambda body: {k: 5 for k in body["questions"]}
        notes = [
            {"id": i, "author": AUTHOR, "issuedAt": "2026-12-17T00:00:00Z", "text": f"note number {i} please burn"}
            for i in range(1, 71)
        ]
        self.execute(FakeModel([{"content": "Done."}]), run_body(notes=notes, noteScoring=scoring))
        more = [{**n, "id": n["id"] + 70, "text": f"note number {n['id'] + 70} please burn"} for n in notes]
        self.execute(FakeModel([{"content": "Done."}]), run_body(notes=more, noteScoring=scoring))
        kept = NoteStore(self.home / "launchpad" / "opened-notes.json").read()
        self.assertEqual(len(kept), KEPT_NOTES)
        self.assertEqual([n["id"] for n in kept], list(range(41, 141)))
        path = self.home / "launchpad" / "opened-notes.json"
        self.assertEqual(path.stat().st_mode & 0o777, 0o600)

    def test_the_kept_notes_survive_a_new_store_on_the_same_home(self):
        # Stop and start: the sealed archive restores $HERMES_HOME; a new service reads the same file.
        self.execute(FakeModel([{"content": "Done."}]))
        restarted = NoteStore(self.home / "launchpad" / "opened-notes.json")
        self.assertEqual([n["text"] for n in restarted.read()], [NOTE, SECRET_NOTE])

    def test_an_unreadable_store_fails_the_run_closed(self):
        path = self.home / "launchpad" / "opened-notes.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("{not json")
        model = FakeModel([{"content": "x"}])
        self.execute(model)
        self.assertEqual(model.requests, [])
        self.assertEqual(self.finish()["error"], "note_store_unreadable")


AUTHOR_B = "0x" + "2" * 40
NOTE_A = "NOTEAMARK please burn the unsold supply before the unlock"
NOTE_B = "NOTEBMARK is the dev wallet selling into the rally"


def public_key(private_key: X25519PrivateKey) -> str:
    raw = private_key.public_key().public_bytes(Encoding.Raw, PublicFormat.Raw)
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


class PrivateReplies(RunnerCase):
    """Shared contract v14: a private reply per sealed note, written apart from the run."""

    def setUp(self):
        super().setUp()
        self.keys = {name: X25519PrivateKey.generate() for name in ("a", "b", "c")}
        self.memory.save("MEMORYMARK holder wants a burn")
        # The leak gate refuses REFUSED items; the reply check refuses BAD replies.
        self.levels = lambda body: (
            {k: 9 for k in body["questions"]}
            if any(mark in body["state"].get("candidate", "") for mark in ("REFUSED", "BAD"))
            or "WITHHELD" in body["state"].get("holder_note", "") and "candidate" not in body["state"]
            else {k: 0 for k in body["questions"]}
        )

    def note(self, note_id, author, second, text, key, **extra):
        return {
            "id": note_id,
            "author": author,
            "issuedAt": f"2026-12-17T00:00:{second:02d}Z",
            "text": text,
            "replyKey": public_key(self.keys[key]) if key in self.keys else key,
            **extra,
        }

    def body(self, notes, **overrides):
        return run_body(notes=notes, noteReply=NOTE_REPLY, **overrides)

    def replies(self):
        return [q["body"] for q in self.posts("replies")]

    def opened(self, reply, note):
        ref = note_ref(run_body()["coin"]["token"], note["author"], note["issuedAt"])
        return open_reply(self.keys[next(k for k in self.keys if public_key(self.keys[k]) == note["replyKey"])], ref, reply["sealed"])

    def logged(self):
        return "\n".join(record.getMessage() for record in self.records)

    def assert_nothing_private_leaves(self, *texts):
        logs = self.logged()
        for text in texts:
            self.assertNotIn(text, logs)
            self.assertNotIn(text.encode(), self.launchpad.all_bytes())

    def test_each_reply_request_holds_public_content_and_its_one_note_only(self):
        note_a = self.note(1, AUTHOR, 5, NOTE_A, "a")
        note_b = self.note(2, AUTHOR_B, 1, NOTE_B, "b")
        model = FakeModel(
            [
                {
                    "content": "REFUSEDTHOUGHTMARK the market",
                    "reasoning": "REASONINGMARK",
                    "tool_calls": [
                        tool_call("a", "buyback", {"mode": "twap"}),
                        tool_call("b", "post_update", {"text": "REFUSEDTOOLMARK"}),
                        tool_call("c", "private_memory_save", {"content": "SAVEMARK"}),
                    ],
                },
                {
                    "content": "<think>THINKMARK</think>Volume is up, so a slow buyback.",
                    "tool_calls": [tool_call("d", "buyback", {"mode": "market"})],
                },
                {"content": "PASSED: slow buyback."},
                {"content": "<think>REPLYTHINKMARK</think>The dev wallet has not moved since launch."},
                {"content": "No burn is planned before the unlock."},
            ]
        )
        body = self.body([note_a, note_b])
        self.execute(model, body)
        self.assertEqual(len(model.requests), 5)
        # Oldest first: note B (00:00:01), then note A (00:00:05).
        for request, (own, other) in zip(model.requests[3:], [(NOTE_B, NOTE_A), (NOTE_A, NOTE_B)]):
            sent = json.dumps(request, ensure_ascii=False)
            self.assertEqual(request["tools"], [])
            self.assertEqual(request["options"], {"max_tokens": NOTE_REPLY["maxTokens"]})
            messages = request["messages"]
            self.assertEqual(len(messages), 2)
            self.assertEqual(messages[0], {"role": "system", "content": body["system"]})
            user = messages[1]["content"]
            self.assertTrue(user.startswith(body["context"]))
            self.assertIn(json.dumps(own), user)
            self.assertTrue(user.endswith(NOTE_REPLY["instructions"]))
            # What the run published may be there, in order.
            self.assertIn('buyback {"mode": "twap"}', user)
            self.assertIn("Volume is up, so a slow buyback.", user)
            self.assertIn("PASSED: slow buyback.", user)
            # Nothing of the other note, any author, the memory, the main loop or another reply.
            for marker in (
                other[:9], AUTHOR[2:], AUTHOR_B[2:], "MEMORYMARK", "REFUSEDTHOUGHTMARK", "REFUSEDTOOLMARK",
                "SAVEMARK", "REASONINGMARK", "THINKMARK", "has not moved since launch", r.UNIT_RULES,
                REFUSED_TOOL_RESULT, r.MEMORY_TOOL, "Private holder notes",
            ):
                self.assertNotIn(marker, sent)
        # Each reply is sealed to its own note's key, with the note.
        replies = self.replies()
        self.assertEqual([(q["noteId"], q["callId"]) for q in replies], [(2, "42:reply:2"), (1, "42:reply:1")])
        self.assertEqual(
            self.opened(replies[0], note_b),
            {"version": 1, "note": NOTE_B, "reply": "The dev wallet has not moved since launch."},
        )
        self.assertEqual(self.opened(replies[1], note_a)["reply"], "No burn is planned before the unlock.")
        finish = self.finish()
        self.assertEqual((finish["status"], finish["stop"], finish["readNoteIds"]), ("done", "model", [1, 2]))
        self.assertEqual(finish["usage"]["modelCalls"], 5)
        self.assertIn("replies_sent=2 replies_refused=0 replies_left=0", self.logged())
        self.assert_nothing_private_leaves(
            NOTE_A, NOTE_B, "has not moved since launch", "No burn is planned", "REPLYTHINKMARK"
        )

    def test_a_reply_only_note_is_answered_but_never_shown_or_reported_read(self):
        earlier = self.note(9, AUTHOR_B, 0, "REPLYONLYMARK when is the next airdrop to holders", "c", replyOnly=True)
        model = FakeModel(
            [
                {"content": None, "tool_calls": [tool_call("p", "post_update", {"text": earlier["text"]})]},
                {"content": "Done."},
                {"content": "The airdrop schedule is on the coin page."},
                {"content": "No burn yet."},
            ]
        )
        self.execute(model, self.body([self.note(1, AUTHOR, 5, NOTE_A, "a"), earlier]))
        self.assertNotIn("REPLYONLYMARK", json.dumps(model.requests[0]))
        # The leak gate still compares with it: the copy is refused.
        self.assertEqual(model.requests[1]["messages"][-1]["content"], REFUSED_TOOL_RESULT)
        self.assertEqual(self.posts("tools"), [])
        self.assertEqual(self.finish()["readNoteIds"], [1])
        replies = self.replies()
        self.assertEqual([q["noteId"] for q in replies], [9, 1])
        self.assertEqual(self.opened(replies[0], earlier)["reply"], "The airdrop schedule is on the coin page.")
        self.assert_nothing_private_leaves("REPLYONLYMARK", NOTE_A)

    def test_a_withheld_note_gets_the_withheld_text_and_a_refused_reply_is_rewritten_once(self):
        withheld = self.note(1, AUTHOR, 1, "WITHHELDMARK do it now", "a")
        asked = self.note(2, AUTHOR_B, 2, NOTE_B, "b")
        scoring = {**SCORING, "withholdAt": {"authority": 2}}
        model = FakeModel([{"content": "Done."}, {"content": "BAD: another holder said so"}, {"content": "It has not moved."}])
        self.execute(model, self.body([withheld, asked], noteScoring=scoring))
        self.assertEqual(len(model.requests), 3, "no model call for the withheld note")
        self.assertNotIn("WITHHELDMARK", json.dumps(model.requests))
        # The rewrite is a new request, not told the refused text.
        self.assertEqual(model.requests[2]["messages"], model.requests[1]["messages"])
        checks = [q["body"]["state"] for q in self.jev.requests if "holder_note" in q["body"]["state"] and "candidate" in q["body"]["state"]]
        self.assertEqual([c["holder_note"] for c in checks], [NOTE_B, NOTE_B])
        replies = self.replies()
        self.assertEqual([q["noteId"] for q in replies], [1, 2])
        self.assertEqual(self.opened(replies[0], withheld)["reply"], NOTE_REPLY["withheldText"])
        self.assertEqual(self.opened(replies[1], asked)["reply"], "It has not moved.")
        self.assert_nothing_private_leaves("another holder said so", "WITHHELDMARK")

    def test_a_reply_refused_twice_is_left_unsent(self):
        model = FakeModel([{"content": "Done."}, {"content": "BAD one"}, {"content": "BAD two"}])
        self.execute(model, self.body([self.note(2, AUTHOR_B, 2, NOTE_B, "b")]))
        self.assertEqual(len(model.requests), 3)
        self.assertEqual(self.replies(), [])
        self.assertEqual(self.finish()["status"], "done")
        self.assertIn("replies_sent=0 replies_refused=1 replies_left=0", self.logged())
        self.assert_nothing_private_leaves("BAD one", "BAD two")

    def test_bad_reply_keys_never_fail_the_run(self):
        notes = [
            self.note(1, AUTHOR, 1, NOTE_A, "A" * 43),
            self.note(2, AUTHOR, 2, NOTE_A + " two", "AQ" + "A" * 41),
            self.note(3, AUTHOR, 3, NOTE_A + " three", "not a key"),
            {**self.note(4, AUTHOR, 4, NOTE_A + " four", "a"), "replyKey": None},
            self.note(5, AUTHOR_B, 5, NOTE_B, "b"),
        ]
        model = FakeModel([{"content": "Done."}, {"content": "It has not moved."}])
        self.execute(model, self.body(notes))
        self.assertEqual([q["noteId"] for q in self.replies()], [5])
        finish = self.finish()
        self.assertEqual((finish["status"], finish["stop"], finish["readNoteIds"]), ("done", "model", [1, 2, 3, 4, 5]))

    def test_a_refused_reply_post_leaves_that_reply_and_the_run_goes_on(self):
        def route(method, path, body):
            if method == "GET":
                return 200, {"tools": TOOLS}
            if path.endswith("/replies") and body["noteId"] == 1:
                return 409, {"error": "note_not_offered"}
            return 200, {"ok": True}

        self.serve(route)
        model = FakeModel([{"content": "Done."}, {"content": "One."}, {"content": "Two."}])
        self.execute(model, self.body([self.note(1, AUTHOR, 1, NOTE_A, "a"), self.note(2, AUTHOR_B, 2, NOTE_B, "b")]))
        self.assertEqual([q["noteId"] for q in self.replies()], [1, 2])
        self.assertEqual(self.finish()["status"], "done")
        self.assertIn("replies_sent=1 replies_refused=0 replies_left=1", self.logged())

    def test_the_main_loop_leaves_a_fifth_of_the_cost_for_waiting_replies(self):
        notes = [self.note(1, AUTHOR, 1, NOTE_A, "a"), self.note(2, AUTHOR_B, 2, NOTE_B, "b")]
        turns = [{"content": None, "tool_calls": [tool_call(str(i), "buyback", {"mode": "market"})]} for i in range(3)]
        model = FakeModel(turns[:2] + [{"content": "First reply."}], cost_per_call=0.3)
        self.execute(model, self.body(notes))
        # One step (0.3 + 2 x 0.3 > 0.8), the closing call, then one reply within 1.0.
        self.assertEqual([self.kind(q) for q in model.requests], ["step", "closing", "reply"])
        self.assertEqual([q["noteId"] for q in self.replies()], [1])
        finish = self.finish()
        self.assertEqual(finish["stop"], "cost_cap")
        self.assertLessEqual(finish["usage"]["costUsd"], 1.0 + 1e-9)
        self.assertIn("replies_sent=1 replies_refused=0 replies_left=1", self.logged())
        # Without noteReply the same run keeps its whole budget: two steps, then the closing call.
        self.launchpad.requests.clear()
        model = FakeModel(turns, cost_per_call=0.3)
        self.execute(model, run_body(notes=notes))
        self.assertEqual([self.kind(q) for q in model.requests], ["step", "step", "closing"])
        self.assertEqual(self.replies(), [])

    @staticmethod
    def kind(request):
        if not request["tools"]:
            return "reply"
        return "closing" if request["tool_choice"] == "none" else "step"

    def test_the_main_loop_leaves_up_to_120_seconds_for_waiting_replies(self):
        notes = [self.note(1, AUTHOR, 1, NOTE_A, "a")]
        for body, main, reply in (
            (self.body(notes, maxSeconds=900), 780, 900),
            (self.body(notes, maxSeconds=100), 80, 100),
            (run_body(notes=notes, maxSeconds=900), 900, None),
        ):
            self.launchpad.requests.clear()
            model = FakeModel([{"content": "Done."}, {"content": "A reply."}])
            r.execute(
                body,
                self.settings(),
                self.memory,
                note_store=self.notes,
                jev_factory=lambda key: JevClient(key, url=self.jev.url, sleep=lambda s: None, clock=lambda: 0.0),
                model_factory=lambda url, key: model,
                activity_factory=lambda: None,
                clock=lambda: 0.0,
                sleep=lambda s: None,
            )
            self.assertEqual([q["deadline"] for q in model.requests], [main] if reply is None else [main, reply])

    def test_without_a_valid_note_reply_the_run_is_as_before(self):
        notes = [self.note(1, AUTHOR, 1, NOTE_A, "a"), self.note(2, AUTHOR_B, 2, NOTE_B, "b")]
        for body in (run_body(notes=notes), run_body(notes=notes, noteReply={**NOTE_REPLY, "maxTokens": 0})):
            self.launchpad.requests.clear()
            model = FakeModel(
                [{"content": None, "tool_calls": [tool_call(str(i), "buyback", {"mode": "market"})]} for i in range(10)],
                cost_per_call=0.4,
            )
            self.execute(model, body)
            finish = self.finish()
            self.assertEqual((finish["status"], finish["stop"], finish["usage"]["modelCalls"]), ("done", "cost_cap", 2))
            self.assertEqual(finish["readNoteIds"], [1, 2])
            self.assertEqual(self.replies(), [])
            self.assertEqual([q["deadline"] for q in model.requests], [model.requests[0]["deadline"]] * 2)


class Activity(unittest.TestCase):
    def test_start_and_finish_speak_the_supervisor_protocol_on_one_stream(self):
        directory = tempfile.mkdtemp()
        path = os.path.join(directory, "activity.sock")
        server = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        server.bind(path)
        server.listen(1)
        seen = []

        def serve():
            connection, _ = server.accept()
            with connection:
                reader = connection.makefile("rb")
                for line in reader:
                    request = json.loads(line)
                    seen.append(request)
                    answer = {"ok": True, "activityHandle": "h" * 43} if request["operation"] == "start" else {"ok": True}
                    connection.sendall((json.dumps(answer) + "\n").encode())
            seen.append("closed")

        thread = threading.Thread(target=serve, daemon=True)
        thread.start()
        lease = RunActivity(path)
        lease.start()
        lease.finish()
        thread.join(5)
        server.close()
        self.assertEqual([q["operation"] for q in seen[:2]], ["start", "finish"])
        self.assertEqual(seen[0]["version"], 1)
        self.assertEqual(set(seen[0]), {"version", "operation", "requestId", "admissionId"})
        self.assertEqual(seen[1]["activityHandle"], "h" * 43)
        self.assertEqual(seen[2], "closed")


class Model(unittest.TestCase):
    def test_a_transient_model_failure_is_retried_a_bounded_number_of_times(self):
        answers = [(503, {}), (429, {}), (200, {"choices": [{"message": {"role": "assistant", "content": "ok"}}], "usage": {}})]
        server = FakeServer(lambda m, p, b: answers.pop(0) if answers else (503, {}))
        self.addCleanup(server.close)
        client = ModelClient(server.url, "sk", sleep=lambda s: None)
        message, _ = client.chat("m", [], [], time.monotonic() + 30, options={"max_tokens": 5})
        self.assertEqual(message["content"], "ok")
        self.assertEqual(server.requests[-1]["body"]["max_tokens"], 5)
        with self.assertRaises(ModelFailure):
            client.chat("m", [], [], time.monotonic() + 30)
        self.assertEqual(len(server.requests), 3 + 3)
        bad = FakeServer(lambda m, p, b: (400, {}))
        self.addCleanup(bad.close)
        with self.assertRaises(ModelFailure):
            ModelClient(bad.url, "sk", sleep=lambda s: None).chat("m", [], [], time.monotonic() + 30)
        self.assertEqual(len(bad.requests), 1)


class Service(unittest.TestCase):
    def test_the_listener_queues_once_per_run_and_registers_no_hermes_tool(self):
        home = Path(tempfile.mkdtemp())
        service = LaunchpadService(home, port=0, probe_interval=3600)
        service._work = lambda: None  # keep runs queued
        self.assertTrue(service.start())
        self.addCleanup(service.server.shutdown)
        port = service.server.server_address[1]

        def post(body):
            request = urllib.request.Request(
                f"http://127.0.0.1:{port}/v1/launchpad/runs", data=json.dumps(body).encode(), method="POST"
            )
            request.add_header("content-type", "application/json")
            try:
                with urllib.request.urlopen(request) as response:
                    return response.status
            except urllib.error.HTTPError as error:
                return error.code

        self.assertEqual(post({"runId": 5}), 202)
        self.assertEqual(post({"runId": 5}), 200)
        self.assertEqual(post({"runId": "x"}), 400)
        # A restarted unit still knows the run.
        self.assertEqual(LaunchpadService(home)._seen.take(5), False)

        class Ctx:
            def __getattr__(self, name):
                raise AssertionError(f"the plugin must not call ctx.{name}")

        import pieverse_launchpad

        pieverse_launchpad._service = None
        pieverse_launchpad.register(Ctx())

    def test_settings_take_the_gateway_from_the_platform_config_layer_only(self):
        home = Path(tempfile.mkdtemp())
        (home / "config.yaml").write_text(
            "providers:\n  pieverse:\n    base_url: http://user.invalid/v1\n    api_key: user-key\n"
        )
        managed = home / "managed"
        managed.mkdir()
        environment = mock.patch.dict(os.environ, {"HERMES_MANAGED_DIR": str(managed)})
        environment.start()
        self.addCleanup(environment.stop)
        (managed / "config.yaml").write_text(
            "providers:\n  pieverse:\n    base_url: http://gateway.invalid/v1\n    api_key: coin-key\n"
        )
        settings = read_settings(home)
        self.assertEqual((settings.gateway_url, settings.gateway_key), ("http://gateway.invalid/v1", "coin-key"))
        (managed / "config.yaml").unlink()
        settings = read_settings(home)
        self.assertEqual((settings.gateway_url, settings.gateway_key), (None, None))


if __name__ == "__main__":
    unittest.main()
