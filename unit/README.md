# The confidential agent unit

This directory is the part of a confidential launchpad agent that runs inside the
TEE: a [Hermes](https://github.com/NousResearch/hermes-agent) plugin, installed in
the agent's image as `pieverse-launchpad`. It runs one coin's agent runs, reads the
holders' private notes, keeps a private memory, and makes sure that nothing private
leaves the TEE in anything the agent publishes. It uses only the Python standard
library, `cryptography` and Hermes's `PyYAML`.

The unit is the only plugin of its Hermes instance, and Hermes itself offers the model
no tool. A run has its own model loop: the model sees the coin's launchpad tools and
one more tool, `private_memory_save`.

## Surroundings

The unit talks to four parties, each through a narrow interface:

| Party | Interface |
| --- | --- |
| The TEE supervisor | Opens each holder's sealed note and delivers the run on a loopback port (`POST 127.0.0.1:18796/v1/launchpad/runs`, `HERMES_LAUNCHPAD_RUN_PORT`). Serves an activity socket (`HERMES_LIFECYCLE_SCHEDULE_ACTIVITY_SOCKET`) for run leases, so the agent is not stopped as idle mid-run. Checks each note's `replyKey`. |
| The host application (Agent Launchpad) | Lists the coin's tools (`GET /v1/tools`), runs tool calls (`POST /v1/runs/:runId/tools/:name`), takes thoughts and the closing line (`/thoughts`), sealed private replies (`/replies`) and the end of the run (`/finish`). Base URL `LAUNCHPAD_TOOLS_URL`, bearer `LAUNCHPAD_AGENT_TOKEN`. |
| The model gateway | OpenAI-style chat completions with the coin's key, and the key's usage, which is the run's cost (`GET /v1/keys/<sha256 of the key>`). URL and key come from `providers.pieverse` in the managed Hermes `config.yaml` (`$HERMES_MANAGED_DIR`), never from the user's own config. |
| Jev | A scoring model at the fixed endpoint `https://api.typesafe.ai/v1/systemone`, key `LAUNCHPAD_JEV_API_KEY`. It scores notes before a run and every public item during it. |

Every HTTP client refuses redirects, so a token or a request body cannot be carried to
another host. Logs carry counts, codes and statuses only: never a note, a reply, the
private memory, a refused item, a model message, a token or a key.

## A run

1. **Delivery.** The supervisor posts the run: the coin, the model, the `system`
   prompt and public `context`, the opened notes (or notes marked `unread`), limits
   (`maxSeconds`, `maxCostUsd`, `maxSteps`, `expiresAt`), and the Jev bodies
   `noteScoring`, `leakCheck` and optionally `noteReply`. The listener answers 202
   (queued), 200 for a run id it already took (redelivery) or 503 while its queue is
   full. Runs execute one at a time.
2. **Start.** A run past `expiresAt` is dropped before any Jev or model call. The unit
   takes a run lease from the supervisor; a refused lease fails the run
   (`activity_unavailable`).
3. **Note scoring.** Each opened note is scored with `noteScoring` through Jev. A note
   that cannot be scored stays unread. One scored at or above `withholdAt` counts as
   read, but the model never sees its text.
4. **Model loop.** The model runs with the run's `request` options, at most `maxSteps`
   steps (and never more than 30). Assistant messages go back into the conversation as
   the gateway returned them; `<think>` text is removed before anything is checked or
   published. Every tool call and thought goes out through the leak gate. A reply with
   no tool call is sent as the closing line; the host may answer `continue`, and the
   run goes on with that text. When steps or cost run out, one closing call without
   tools follows if time and cost allow.
5. **Closing line rewrite.** A refused closing line is rewritten once in a fresh request
   built from public content only: the run's `system` and `context`, what the run
   published (tool calls with the host's answers, and thoughts) and a fixed
   instruction. It carries no note, no private memory, no refused text and no
   reasoning, and it passes the gate like any closing line.
6. **Private replies.** With a valid `noteReply`, each scored note with a usable
   `replyKey` gets a reply after the closing line, oldest first and at most
   `noteReply.max`. A withheld note gets the run's `withheldText`. Any other note gets
   one fresh request without tools: the run's `system` and `context`, what the run
   published, that one note and `noteReply.instructions`; never another note, an
   author, the private memory or anything of the main loop. A refused reply is
   rewritten once, then left for a later run. While notes wait for a reply, the main
   loop leaves them 20% of `maxCostUsd` and of the run's time (at most 120 s).
7. **Finish.** The run ends at `expiresAt`, `maxSeconds`, `maxCostUsd` or `maxSteps` and
   always reports `finish` with a status, a stop reason and a fixed error code, except
   when the host says the run is no longer active.

The private memory (at most 4,000 characters) and the newest 100 opened notes live under
`$HERMES_HOME/launchpad/`, which the agent's sealed archive carries across stop and
start. The model is given only the current run's notes; the gate compares with every
kept note, earlier runs' included, so a holder's claim saved in the memory in one run is
still recognised in the next. A kept-notes file that cannot be read fails the run
(`note_store_unreadable`) before any model call.

## The leak gate

`gate.py` is the only holder of the host client: tool calls, thoughts, private replies
and `finish` leave the unit only through its methods. It runs on every public item,
also when there is no note and the memory is empty, because public output must not say
that private notes exist, or that there were none.

1. **Code check.** An item is refused when it contains a copied stretch of a kept note
   (24 or more normalized characters) or a note author's address, unless the same text
   is in the public context. Normalization is NFKC with case folding, keeping only
   letters, digits and marks. A stretch counts as copied when every 8-character piece of
   it appears in the item, alone or in its strings joined, so a note cut across several
   arguments is caught; a string that is itself JSON is checked with its decoded strings
   too. A shorter note is left to Jev, so a common phrase sent as a note cannot silence
   the agent.
2. **Jev check.** Every item with free text (a string that is not an enum member of the
   tool's schema, a number, or a hex address or hash; an object key the schema does not
   declare) is scored with the run's `leakCheck`, adding `notes`, `private_memory`,
   `already_published` and `candidate` to its state. A level at or above `blockAt` for
   any question, or no valid answer, refuses it. The gate fails closed.

A refused tool call does not run: the model gets a fixed refusal. A refused thought is
not published. Refused text is never logged or sent. Tool calls and thoughts are sent
again under the same `callId` after a network error, timeout, 429 or 5xx, honouring
`Retry-After`, until the run's deadline; a result still unknown at the deadline ends
the run with stop `timeout`.

A private reply is checked with `noteReply.check` through Jev (adding `holder_note`,
`already_published` and `candidate`), then sealed to its note's `replyKey` and sent with
`callId` `<runId>:reply:<noteId>`. No method sends a reply unsealed.

## The sealed reply

`reply.py` accepts a `replyKey` exactly as the supervisor does: 43 characters of
unpadded base64url that decode canonically to an X25519 public key (32 bytes, top bit
clear, below 2^255-19, not of low order). A reply is sealed with HPKE base mode
(RFC 9180): DHKEM(X25519, HKDF-SHA256), HKDF-SHA256, AES-256-GCM, empty aad, `info` the
UTF-8 of `pieverse/launchpad/note-reply/v1:<ref>`, where `ref` is
`<token>:<author>:<issuedAt unix seconds>` in lower case. The plaintext is
`{"version":1,"note":"…","reply":"…"}`; the output is unpadded base64url of
`enc || ciphertext`. `tests/reply-vectors.json` holds keys, refs and one reply sealed
each way, shared with the supervisor's TypeScript implementation.

## Files

| File | Role |
| --- | --- |
| `__init__.py`, `plugin.yaml` | Hermes plugin entry; starts the service once per Hermes gateway. |
| `service.py` | Run listener, run queue and worker, settings, ready probe. |
| `runner.py` | One run, from delivery to `finish`. |
| `gate.py` | The leak gate and the only host client. |
| `reply.py` | `replyKey` check, note `ref`, reply seal. |
| `jev.py` | Jev client. |
| `model.py` | Model gateway client. |
| `activity.py` | Run lease on the supervisor's activity socket. |
| `memory.py` | Private memory and kept notes. |
| `transport.py` | JSON over HTTP without redirects. |

## Tests

The tests use the standard library's `unittest` with loopback fakes for the host, Jev
and the model gateway. They need Python 3.11 to 3.13 with a `cryptography` that has
`hazmat.primitives.hpke` (50.0.0, as the agent image locks) and `PyYAML`:

```sh
python3 -m venv .venv && .venv/bin/pip install cryptography==50.0.0 pyyaml==6.0.3
cd unit/tests && HERMES_HOME="$(mktemp -d)" ../../.venv/bin/python -B -m unittest test_gate test_runner test_transport
```

The agent's image build runs the same tests and then removes `tests/`. The build also
fails if a `test-endpoints.json` override is present, so a production unit always calls
the fixed Jev endpoint.
