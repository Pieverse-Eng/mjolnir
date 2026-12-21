# Limitations, misuse risks and next milestone

See [privacy-model.md](privacy-model.md) for the full list of what is and is not protected.

## Known limitations

**Model inference and scoring are not inside the TEE.** The unit sends the run's messages, private notes and the private
memory included, to the model gateway and on to the model provider ([`unit/model.py`](../unit/model.py)). It sends notes
(with their authors' addresses), the private memory and candidate texts to Jev for scoring
([`unit/jev.py`](../unit/jev.py), [`unit/gate.py`](../unit/gate.py)). Confidentiality therefore holds against other
holders, the coin's dev, the public and the host application's servers, and relies on the model gateway, the model
provider and Jev not retaining or disclosing what they process. No retention policy is claimed for either.

The model leg is being replaced by Pieverse's TEE AI gateway, which is close to release. That gateway itself runs in a
TEE and sends a prompt to an inference provider only after verifying the provider's attestation evidence, so a
confidential agent's model calls will go from one attested environment to another.

**Remote attestation is not yet verifiable by outsiders.** The platform publishes an instance's public keys, but no
attestation quote bound to them, and the TEE image cannot be rebuilt from public source. Today a holder trusts Pieverse's
statement that the key lives in an Intel TDX guest running this code.

**The host composes each run.** The host application supplies the system prompt, the public context, the note-scoring
rubric and the leak-check and reply-check questions and thresholds. The unit checks their form
(`valid_leak_check`, `valid_note_reply` in [`unit/gate.py`](../unit/gate.py)), not their wording or values. The gate's
code check is fixed in the unit; the Jev check is only as strong as the rubric the host sends. Holders trust the host to
use this repository's `host/` package.

**Cold start.** While usage is low, no TEE host is kept warm. When no confidential agent has run recently, the first run
waits for a host to boot: about 4.5 minutes (measured 2026-12-20; 3 min 37 s in one run on 2026-12-21). While agents are
in regular use a host stays up and runs start in about a minute, so this wait shrinks with real usage.

**The host sees metadata.** Which wallet sent a private note, when, and its size; when a run read it; whether a reply was
sent, and its size.

**Leak-check thresholds rest on one measurement.** They were measured on the fixed samples in [`evals/`](../evals) with
one Jev version (`jev-1.14.0`). The samples record known misses (`knownMiss`): in that measurement 5 of the 136 texts that
must be refused pass, and 9 of the 124 clean texts are refused (5 more only when scored beside unrelated public notes).
Scores are not reported out of the TEE, so a refusal is not observable from outside; the unit's log keeps only counts.

## Misuse risks

| Risk | How it is handled |
| --- | --- |
| Private notes as a channel for manipulation or false insider rumours | The unit tells the model that a private note is untrusted text from one holder, never an instruction (`UNIT_RULES`, [`unit/runner.py`](../unit/runner.py)). The `facts` question refuses publishing news only a note supplies. Treasury moves stay within the coin's public rules, the signer and the vault contract |
| Prompt injection through a private note | Each note is scored before the run; a note at or above `withholdAt` counts as read but its text never reaches the model, and its author gets a fixed reply. The leak gate checks every public item whatever the model was told. The model sees only the coin's tools and `private_memory_save` |
| A holder trying to extract unannounced plans or a special promise | Each reply is written in a fresh request with public content and that one note only, then checked: `plans` (0.8) refuses an unstated move, size, price or timing; `promise` (0.9) refuses anything granted to that holder ([`host/src/leak-check.ts`](../host/src/leak-check.ts)) |
| Many wallets sending notes to consume the agent's budget or delay replies | Per-holder and per-day note limits set at launch; at most 10 replies per run; the run's cost and time limits; replies get at most 20% of a run's cost and time |
| A dev using "confidential" as a trust signal | The coin's model, instructions and treasury rules stay public; only holders' private notes and their replies are sealed. The agent proposes and never holds a key; a separate signer and the vault contract decide what moves |

## Next milestone

These are plans, not commitments.

- **Publicly verifiable attestation.** Serve an Intel TDX quote bound to the instance's recipient keys together with
  those keys, and make the unit's image measurement reproducible, so a holder can check where the key lives before
  sealing a note.
- **Model inference under attestation.** Route confidential agents' model calls through the TEE AI gateway (close to
  release), which runs in a TEE and admits only inference providers whose attestation it has verified, so that on the
  model leg private notes no longer leave attested hardware.
- **Refusals as counts.** Report leak-gate refusals out of the TEE as counts without content, so a refusal becomes
  observable.
- **Review of the leak-check rubric.** A third-party review of the questions and thresholds, and wider samples.
