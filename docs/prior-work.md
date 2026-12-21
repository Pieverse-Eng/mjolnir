# Prior work, new work and attribution

## What existed before this entry

| Work | Since | Public |
| --- | --- | --- |
| [OpenFour](https://github.com/four-meme-community/openfour-docs): Four.meme's modular launch engine, on which Agent Launchpad is a preset | Four.meme's work | Yes |
| Agent Launchpad: coins on Four.meme with their own AI agents, funded by trading tax; the vault contract, the signer and public notes | First commit 2026-10-27 | No |
| Pieverse's TEE agent platform: the Intel TDX fleet, the TEE supervisor and the sealing client `tee-agent-crypto` | In production since 2026-12-04 | No |

Until this work every note on Agent Launchpad was public.

## What is new in this entry

Built from 2026-12-15 to 2026-12-21; first merged 2026-12-17. This repository was published on 2026-12-21.

| New work | Where |
| --- | --- |
| The in-TEE unit: run listener and run loop, note scoring and withholding, the leak gate (code check and Jev check), private memory and kept notes, sealed private replies, run leases | [`unit/`](../unit) |
| The host-side protocol: sealed runs and notes (`launchpad.note.v2`, `inbound.launchpad-run`), the reply key from a wallet signature, the leak-check and reply-check rubric with measured thresholds, the confidential prompts | [`host/src/`](../host/src) (except the two generated crypto files) |
| The note-reply crypto entry: reply-key derivation and the reply's HPKE seal and open, built on `tee-agent-crypto`'s HPKE | [`host/scripts/note-reply-crypto.entry.js`](../host/scripts/note-reply-crypto.entry.js) |
| The leak samples and their measurement | [`evals/`](../evals) |
| The opt-in product flow on Agent Launchpad: "Confidential agent" at launch, the confidential agent prepared after graduation, the Public/Private switch in the notes composer, private notes and replies shown only to their author | Agent Launchpad (not public) |
| This public repository and its documents | This repository |

## Third-party work and attribution

| Work | Used for | In this repository |
| --- | --- | --- |
| [Hermes agent runtime](https://github.com/NousResearch/hermes-agent) (NousResearch) | The agent runtime inside the TEE; the unit is its only plugin | Not included; the unit is written against its plugin interface ([`unit/__init__.py`](../unit/__init__.py), [`unit/plugin.yaml`](../unit/plugin.yaml)) |
| `@noble/ciphers` 1.3.0, `@noble/curves` 1.9.1, `@noble/hashes` 1.8.0, MIT License | X25519, HKDF, SHA-256 and AES-GCM in the browser bundles | Bundled into [`host/src/tee-agent-crypto.ts`](../host/src/tee-agent-crypto.ts) and [`host/src/note-reply-crypto.ts`](../host/src/note-reply-crypto.ts); licenses in [`NOTICE`](../NOTICE) |
| `tee-agent-crypto` (Pieverse, not public) | The sealing client and its HPKE implementation | Generated browser bundles, with the source commit and a digest of its sources in each file's header |
| [`cryptography`](https://cryptography.io) (Python) and PyYAML | HPKE and X25519 in the unit; reading the managed Hermes configuration | Dependencies, not included |
| Jev / [System One](https://docs.typesafe.ai/api/system-one.md) by Typesafe | Scoring notes, public items and private replies | Called over its API; the questions are defined in [`host/src/leak-check.ts`](../host/src/leak-check.ts) |
| Intel TDX | The trusted execution environment | Not included |
| HPKE, [RFC 9180](https://www.rfc-editor.org/rfc/rfc9180) | Sealing notes, runs, settings and replies | Implemented by the dependencies above |
| BNB Smart Chain, Four.meme and PancakeSwap | The chain, the launch venue and the market a coin migrates to after graduation | Not included |

This repository is licensed under the Apache License, Version 2.0 ([`LICENSE`](../LICENSE)); third-party notices are in
[`NOTICE`](../NOTICE). The notes, rumours, people and events in the leak samples are invented for the measurement
([`evals/README.md`](../evals/README.md)).

## What is simulated, and where

| Setting | Real | Stand-ins |
| --- | --- | --- |
| Live demo on BSC testnet ([demo.md](demo.md)) | Everything: a real Intel TDX guest, the real unit, a real model and real Jev; test BNB on BSC testnet | None |
| Offline demo ([`demo/`](../demo), entry `demo/run.sh`) | This repository's `unit/` and `host/` code | The TEE, the TEE supervisor, the host's tool server, the model, Jev (every score 0.0, so only the gate's code check refuses) and the wallet signature. The transcript says which parts are stand-ins |
| Unit tests ([`unit/tests/`](../unit/tests)) | The unit's code | Loopback fakes for the host, Jev and the model gateway ([`unit/tests/fakes.py`](../unit/tests/fakes.py)) |
| Host tests ([`host/test/`](../host/test)) | The host package and the generated crypto bundles | An independent HPKE opener on `node:crypto` with a fixed RFC 7748 test recipient ([`host/src/testing.ts`](../host/src/testing.ts)) |
| Leak samples ([`evals/`](../evals)) | Real Jev scores | Invented notes and candidate texts |
