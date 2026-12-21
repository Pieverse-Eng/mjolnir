"""Mjolnir offline demo: one confidential run end to end, on loopback only.

Runs the repository's real `unit/` (copied unchanged to a temporary
directory) and the real `host/` package (`host/dist`, through
`holder-and-host.mjs`) between stand-ins for the TEE supervisor, the host's
tool server, the model and Jev (`standins.py`). Prints a transcript, checks
every claim it makes, and exits 1 when one does not hold. Start it with
`demo/run.sh`.
"""

from __future__ import annotations

import json
import logging
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import unicodedata
import urllib.request
from pathlib import Path
from typing import Any

from standins import FixedJev, ScriptedModel, Supervisor, tool_server

DEMO = Path(__file__).resolve().parent
REPO = DEMO.parent
SCENARIO = json.loads((DEMO / "scenario.json").read_text(encoding="utf-8"))
RUN_TOKEN = "demo-run-token"
JEV_KEY = "demo-jev-key"
MODEL_KEY = "demo-model-key"
RUN_SECONDS = 60.0


class DemoFailure(Exception):
    pass


def check(condition: bool, claim: str) -> None:
    print(f"  check: {claim}: {'ok' if condition else 'FAILED'}")
    if not condition:
        raise DemoFailure(claim)


def heading(title: str) -> None:
    print(f"\n{title}\n{'-' * len(title)}", flush=True)


def say(actor: str, text: str) -> None:
    print(f"[{actor}] {text}", flush=True)


def normalize(text: str) -> str:
    """As the leak gate normalizes: NFKC, case folding, letters, digits and marks only."""
    folded = unicodedata.normalize("NFKC", text).casefold()
    return "".join(ch for ch in folded if unicodedata.category(ch)[0] in "LNM")


def shares_stretch(secret: str, seen: str, length: int = 24) -> bool:
    """Whether `seen` holds any `length`-character normalized stretch of `secret`."""
    secret, seen = normalize(secret), normalize(seen)
    return any(secret[i : i + length] in seen for i in range(0, max(1, len(secret) - length + 1)))


def node(*args: str) -> None:
    sys.stdout.flush()
    done = subprocess.run([os.environ.get("NODE", "node"), str(DEMO / "holder-and-host.mjs"), *args])
    if done.returncode != 0:
        raise DemoFailure(f"holder-and-host.mjs {args[0]} exited with {done.returncode}")


class UnitLog(logging.Handler):
    """The unit's own log lines (counts, codes and statuses only); notes when the run's summary arrives."""

    def __init__(self) -> None:
        super().__init__(logging.INFO)
        self.lines: list[str] = []
        self.run_done = threading.Event()

    def emit(self, record: logging.LogRecord) -> None:
        line = record.getMessage()
        self.lines.append(f"{record.levelname.lower()}: {re.sub(r'jev_ms=[0-9]+', 'jev_ms=(varies)', line)}")
        if re.match(r"launchpad run \d+: status=", line):
            self.run_done.set()


def host_text(server: Any) -> str:
    """Everything the host stand-in received: raw bytes, headers, paths, and the bodies' decoded strings."""
    decoded = [json.dumps(r["body"], ensure_ascii=False) for r in server.requests if r["body"] is not None]
    return server.all_bytes().decode("utf-8", "replace") + "\n" + "\n".join(decoded)


def describe(request: dict) -> str:
    body = request["body"]
    if isinstance(body, dict) and isinstance(body.get("sealed"), str):
        body = {**body, "sealed": f"<{len(body['sealed'])} characters of base64url>"}
    shown = "" if body is None else " " + json.dumps(body, ensure_ascii=False)
    return f"{request['method']} {request['path']}{shown}"


def copy_unit(work: Path) -> Path:
    """Copy unit/ unchanged; its tests/ (the plugin loader and loopback server) go on the import path."""
    copy = work / "unit"
    shutil.copytree(REPO / "unit", copy, ignore=shutil.ignore_patterns("__pycache__"))
    sys.path.insert(0, str(copy / "tests"))
    return copy


def start_unit(work: Path, copy: Path, tools_url: str, model_url: str, jev_url: str) -> tuple[Any, UnitLog]:
    """Add the Jev override beside the copy's service.py, then start the copy's service."""
    (copy / "test-endpoints.json").write_text(json.dumps({"jevUrl": jev_url}), encoding="utf-8")
    managed = work / "managed"
    managed.mkdir()
    # The managed Hermes config layer, written as JSON (which YAML reads).
    (managed / "config.yaml").write_text(
        json.dumps({"providers": {"pieverse": {"base_url": model_url, "api_key": MODEL_KEY}}}),
        encoding="utf-8",
    )
    os.environ.update(
        {
            "HERMES_HOME": str(work / "hermes"),
            "HERMES_MANAGED_DIR": str(managed),
            "LAUNCHPAD_TOOLS_URL": tools_url,
            "LAUNCHPAD_AGENT_TOKEN": RUN_TOKEN,
            "LAUNCHPAD_JEV_API_KEY": JEV_KEY,
        }
    )
    # No run leases: the unit's activity.run_activity() returns None without this switch.
    os.environ.pop("TENANT_RUNTIME_RUN_LEASE_REPORTING_ENABLED", None)
    log = UnitLog()
    logger = logging.getLogger("pieverse_launchpad")
    logger.addHandler(log)
    logger.setLevel(logging.INFO)
    logger.propagate = False
    # Loaded as the unit's tests load it: tests/plugin_loader.py of the copy.
    import plugin_loader  # noqa: F401
    from pieverse_launchpad.service import LaunchpadService, hermes_home

    service = LaunchpadService(hermes_home(), port=0)
    if not service.start():
        raise DemoFailure("the unit's run listener did not start")
    return service, log


def deliver(service: Any, run: dict) -> tuple[int, dict]:
    port = service.server.server_address[1]
    request = urllib.request.Request(
        f"http://127.0.0.1:{port}/v1/launchpad/runs",
        data=json.dumps(run).encode("utf-8"),
        method="POST",
        headers={"content-type": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=10) as response:
        return response.status, json.loads(response.read())


def run_demo(work: Path) -> None:
    copy = copy_unit(work)
    from fakes import FakeServer  # the unit's loopback test server, from the copy's tests/

    holder, script = SCENARIO["holder"], SCENARIO["model"]
    note = holder["note"]
    print("Mjolnir offline demo: one confidential agent run, end to end")
    print("Real code: unit/ (copied unchanged), host/ (host/dist, built from host/src).")
    print("SIMULATED: the TEE and its supervisor, the host's tool server, the model, Jev, the wallet.")
    print("Every line marked 'check' is asserted; the demo exits 1 if one fails.")

    heading("Setup")
    supervisor = Supervisor(SCENARIO["instanceId"], b"mjolnir demo: TEE queue recipient")
    bundle = supervisor.bundle()
    say("supervisor", "SIMULATED TEE: an ordinary local process; the queue recipient's private key is in its memory")
    say("supervisor", f"publishes the recipient bundle: queue key {bundle['recipients'][0]['publicKey']}, version 1")
    model = ScriptedModel(script)
    jev = FixedJev()
    host = FakeServer(tool_server)
    model_server = FakeServer(model.route)
    jev_server = FakeServer(jev.route)
    say("host", "SIMULATED tool server on loopback: lists one tool, post_update, and takes what the unit publishes")
    say("model", "SIMULATED model gateway on loopback: scripted answers from demo/scenario.json")
    say("jev", f"SIMULATED Jev on loopback: every question scores {jev.score}, below every threshold")
    try:
        model_url, jev_url = model_server.url + "/v1", jev_server.url + "/v1/systemone"
        service, log = start_unit(work, copy, host.url, model_url, jev_url)
        say("unit", "the repository's unit/, copied unchanged to a temporary directory, started as its tests start it")
        say("unit", "test-endpoints.json beside the copy's service.py points Jev at the stand-in")
        say("unit", "run leases are off (no activity socket); the run listener takes a free loopback port")
        check(service.ready.wait(10), "the unit's ready probe reached the host's tool list")
        check(not (REPO / "unit" / "test-endpoints.json").exists(), "the repository's unit/ has no test-endpoints.json")
        (work / "bundle.json").write_text(json.dumps(bundle), encoding="utf-8")

        node("seal", str(work / "bundle.json"), str(work / "sealed.json"))
        sealed_run = json.loads((work / "sealed.json").read_text(encoding="utf-8"))["run"]

        heading("Step 3. The TEE supervisor stand-in opens the run and delivers it to the unit")
        run, opened = supervisor.open_run(sealed_run, SCENARIO["runId"])
        say("supervisor", f"opens the run envelope ({sealed_run['kind']}, {sealed_run['ref']}) with its private key")
        say("supervisor", f"opens note {holder['noteId']} inside it ({opened[0]['ref']}):")
        print(f"    text     \"{opened[0]['text']}\"")
        print(f"    replyKey {opened[0]['replyKey']}")
        check(opened[0]["text"] == note, "the supervisor opened the holder's note")
        status, answer = deliver(service, run)
        say("supervisor", f"POST /v1/launchpad/runs on the unit's loopback port: {status} {json.dumps(answer)}")
        check(status == 202, "the unit queued the run")

        heading("Step 4. The agent runs; every public item goes through the unit's leak gate")
        check(log.run_done.wait(RUN_SECONDS), "the run finished")
        answers = model.answers
        thoughts = [r["body"] for r in host.requests if r["path"].endswith("/thoughts")]
        tools = [r["body"] for r in host.requests if "/tools/" in r["path"]]
        finish = [r["body"] for r in host.requests if r["path"].endswith("/finish")]
        published = [t["content"] for t in thoughts]
        posted = [t["arguments"] for t in tools]
        for index, (message, kind) in enumerate(zip(answers, model.kinds), 1):
            content = message.get("content") or ""
            calls = message.get("tool_calls") or []
            say("model", f"answer {index}: \"{content}\"")
            if kind == "reply":
                print("    -> the private reply, written in a request of its own (step 5)")
            elif content in published:
                print(f"    -> {'the closing line' if not calls else 'a thought'}: passed the gate, sent to the host")
            else:
                print("    -> refused by the leak gate: not sent")
            for call in calls:
                name, arguments = call["function"]["name"], json.loads(call["function"]["arguments"])
                print(f"    tool call {name} {json.dumps(arguments, ensure_ascii=False)}")
                if name == "private_memory_save":
                    print("    -> saved to the private memory, which stays in the unit")
                elif arguments in posted:
                    print("    -> passed the gate, sent to the host")
                else:
                    print("    -> refused by the leak gate: not run")
        say("host", "received, in order:")
        for index, request in enumerate(host.requests):
            label = {0: "  (the unit's ready probe)", 1: "  (the run's tool list)"}.get(index, "")
            print(f"    {describe(request)}{label}")
        say("unit", "log (counts, codes and statuses only):")
        for line in log.lines:
            print(f"    {line}")
        seen = host_text(host)
        leaky = answers[0]["content"] if answers else ""
        memory = (work / "hermes" / "launchpad" / "private-memory.txt").read_text(encoding="utf-8")
        check(model.saw_note[:1] == [True], "the model got the opened note inside the unit")
        check(normalize(note) in normalize(leaky), "the model's first thought quotes the private note")
        check(not shares_stretch(leaky, seen), "the refused thought never reached the host")
        check(not shares_stretch(note, seen), "no 24-character stretch of the note reached the host")
        check(leaky not in jev.candidates(), "the code check refused it before any Jev call")
        check("gate_refused=1" in log.lines[-1], "the unit counts one refused item")
        check(memory == script["memory"], "private_memory_save kept the memory in the unit's storage")
        check(not shares_stretch(memory, seen), "the private memory never reached the host")
        check(
            [t["content"] for t in thoughts] == [script["cleanThought"], script["closing"]]
            and thoughts[1].get("closing") is True,
            "the clean thought and the closing line arrived at the host",
        )
        check(
            [t["arguments"] for t in tools] == [{"text": script["post"], "tone": "calm"}],
            "the post_update call arrived at the host",
        )
        check(
            all(r["headers"].get("Authorization") == f"Bearer {RUN_TOKEN}" for r in host.requests),
            "every request to the host carried the run's token",
        )
        check(
            len(finish) == 1 and finish[0]["status"] == "done" and finish[0]["readNoteIds"] == [holder["noteId"]],
            "the run finished as done and reported the note read",
        )
        say("jev", f"answered {len(jev.requests)} requests: {', '.join(jev.kinds())}")

        heading("Step 5. The private reply: sealed in the unit, opened only by the holder")
        replies = [r["body"] for r in host.requests if r["path"].endswith("/replies")]
        check(len(replies) == 1, "the host received one reply")
        sealed = replies[0]["sealed"]
        say("model", f"wrote the reply in a request of its own, with that one note: \"{script['reply']}\"")
        say("unit", "the reply check passed (Jev stand-in); the unit sealed it to the note's replyKey")
        say("host", f"received only the sealed form: {len(sealed)} characters of base64url")
        print("    (the unit seals with a fresh HPKE key from the OS on every run, so the transcript")
        print("    shows the length only, not the bytes)")
        check(model.saw_note[1:] == [True], "the reply request carried the note")
        check(
            not shares_stretch(script["reply"], seen.replace(sealed, "")),
            "the reply in the clear never reached the host",
        )
        (work / "reply.json").write_text(json.dumps({"sealed": sealed}), encoding="utf-8")
        node("open", str(work / "reply.json"))
    finally:
        for server in (host, model_server, jev_server):
            server.close()

    heading("Step 6. Summary")
    rows = [
        ("", "host application", "the unit, with its model and Jev calls"),
        ("note text", "ciphertext only", "yes"),
        ("private memory", "no", "yes, kept in $HERMES_HOME/launchpad"),
        ("refused thought", "no", "yes, in the model conversation only"),
        ("public thoughts, tool call", "yes, after the gate", "yes"),
        ("private reply", "ciphertext only", "yes, until it is sealed"),
    ]
    for row in rows:
        print(f"  {row[0]:<28}{row[1]:<22}{row[2]}")
    print("The host application's column is what the checks above asserted on the host stand-in.")
    print("\nSIMULATED in this demo:")
    for line in (
        "the TEE: an ordinary local process; the queue recipient's private key is in memory, derived",
        "  from a fixed seed; no hardware isolation, no attestation",
        "the TEE supervisor: opens envelopes with demo/standins.py's own HPKE opener, gives the unit its",
        "  tool settings as environment variables, serves no activity socket (run leases off)",
        "the host application's tool server: loopback routes in demo/standins.py",
        "the model: scripted answers from demo/scenario.json",
        "Jev: every question scores 0.0",
        "the wallet: a fixed signature vector; random numbers in Node come from a fixed seed",
    ):
        print(f"  {line}")
    print("\nReal: unit/ (unchanged), host/dist (sealRun, the checks, the prompts, both browser crypto")
    print("files), the envelope and reply formats, and the leak gate that refused the thought.")


def main() -> int:
    # Every connection is on loopback: no proxy may carry one elsewhere.
    for name in ("http_proxy", "https_proxy", "all_proxy"):
        os.environ.pop(name, None)
        os.environ.pop(name.upper(), None)
    work = Path(tempfile.mkdtemp(prefix="mjolnir-demo-"))
    try:
        run_demo(work)
    except DemoFailure as failure:
        print(f"\nFAILED: {failure}")
        return 1
    finally:
        shutil.rmtree(work, ignore_errors=True)
    print("\nAll checks passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
