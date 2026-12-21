# Offline demo

One confidential agent run, end to end, on one machine: a holder seals a private note, the host application seals a
run, the agent's unit reads the note, tries to publish it, is stopped by the leak gate, publishes something clean, and
answers the holder with a reply that only the holder's browser can open. No account, key or network service is needed;
every connection is on loopback.

The demo runs the repository's real code between stand-ins. It prints a transcript and checks each claim it makes:
every line marked `check` is asserted, and the demo exits 1 if one fails.

## Run it

```sh
demo/run.sh
```

Prerequisites:

- Python 3.11 to 3.13 (`python3`, or set `PYTHON`). The first run creates `demo/.venv` with `cryptography==50.0.0`
  and `pyyaml==6.0.3`.
- Node 22.18 or newer and [bun](https://bun.sh). The first run installs and builds `host/` as
  [`host/README.md`](../host/README.md) describes (`bun install --frozen-lockfile`, which builds `host/dist`).

The first run downloads those packages; after that the demo needs no network, and it clears proxy settings for its own
process so that every connection stays on loopback. Setup messages go to stderr and the transcript to stdout, so
`demo/run.sh > transcript.txt` keeps the transcript only. Two runs print the same transcript.

## What one run shows

1. **The holder's browser** derives the reply key from a wallet signature (`replyKeyFromSignature`) and seals the note
   with `sealQueueEnvelope` from `tee-agent-crypto.js`, the file the real page loads. The envelope is all the host
   application stores of the note.
2. **The host application** builds the run with `@pieverse/mjolnir-host`: `confidentialSystemPrompt`,
   `leakCheckBody`, `replyCheckBody`, their thresholds, the reply prompts and `sealRun`, and hands it over sealed.
3. **The TEE supervisor** stand-in opens the run and the note inside it with the queue recipient's private key and
   delivers the run to the unit's run listener.
4. **The agent runs.** The scripted model first writes a thought that quotes the note; the leak gate's code check
   refuses it (a copied stretch of 24 or more normalized characters of a kept note), and the demo checks that it was
   refused before any Jev call and never reached the host. The model then publishes a clean thought, a tool call and a
   closing line, which pass the gate and arrive at the host.
5. **The private reply.** The unit writes the reply in a request of its own, checks it, seals it to the note's
   `replyKey`, and the host receives only the sealed form. The holder's browser opens it with `openNoteReply`; a
   different key fails to open it.
6. **A summary** of what the host application saw, what stayed inside the unit, and what is simulated.

## Real and simulated

Real, from this repository:

- `unit/`, unchanged. The demo copies it to a temporary directory and starts it as its tests do
  (`unit/tests/plugin_loader.py`), then calls its `LaunchpadService`. The model loop, the private memory, the leak
  gate, the reply check and the reply seal are the unit's own code.
- `host/`, unchanged, built to `host/dist`: sealing, the checks, the prompts and both browser crypto files.
- The envelope, note and reply formats, and the leak gate's code check, which refuses the quoting thought here without
  asking Jev.

Simulated:

| Part | Stand-in |
| --- | --- |
| The TEE | An ordinary local process. The queue recipient's private key is in its memory, derived from a fixed seed so that runs repeat. No hardware isolation, no attestation. |
| The TEE supervisor | `standins.py`: opens the run and the note with its own small HPKE opener, checks their bindings and delivers the run. It passes the unit its tool settings as environment variables instead of sealed settings (`sealToolSettings`). |
| The activity socket | Not served. Run leases are off (`TENANT_RUNTIME_RUN_LEASE_REPORTING_ENABLED` unset), so `activity.run_activity()` returns none and the run starts without a lease, as in the unit's tests. |
| The host application's tool server | Loopback routes in `standins.py`, served by the unit's test server (`unit/tests/fakes.py`): one tool, `post_update`. |
| The model | Scripted answers from `scenario.json`. |
| Jev | Every question scores 0.0, below every threshold, so only the code check refuses anything in this run. The Jev check fails closed in the real unit (no valid answer refuses the item); `unit/tests/test_gate.py` covers that, the demo does not. |
| The wallet | The NoteReplyKey signature is the fixed test vector of `host/test/crypto.test.ts`. |
| Random numbers | In the Node steps they come from a fixed seed so the transcript repeats. The unit's reply seal uses the system's random source, so the transcript shows the sealed reply's length, not its bytes. |

Jev's endpoint is fixed in the unit. Only a `test-endpoints.json` beside `service.py` changes it, and the agent's image
build fails on that file, so the demo writes it into its temporary copy of `unit/`, never into the repository.

## Files

| File | Role |
| --- | --- |
| `run.sh` | Checks the prerequisites, sets up `demo/.venv` and `host/dist`, runs `demo.py`. |
| `demo.py` | Starts the stand-ins and the unit, runs the steps, prints the transcript, checks the claims. |
| `holder-and-host.mjs` | The holder's browser and the host application, on `host/dist`. |
| `standins.py` | The supervisor, the host's tool server, the model and Jev. |
| `scenario.json` | The coin, the holder, the note and the model's scripted answers. |
