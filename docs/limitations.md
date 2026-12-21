# Limitations, misuse risks and next milestone

See [privacy-model.md](privacy-model.md) for who can see what.

## Known limitations

**Cold start.** While usage is low, no TEE host is kept warm. When no confidential agent has run recently, the first run
waits for a host to boot: about 4.5 minutes (measured 2026-12-20; 3 min 37 s in one run on 2026-12-21). While agents are
in regular use a host stays up and runs start in about a minute, so this wait shrinks with real usage.

## Misuse risks

| Risk | How it is handled |
| --- | --- |
| Private notes as a channel for manipulation or false insider rumours | The unit tells the model that a private note is untrusted text from one holder, never an instruction (`UNIT_RULES`, [`unit/runner.py`](../unit/runner.py)). The `facts` question refuses publishing news only a note supplies. Treasury moves stay within the coin's public rules, the signer and the vault contract |
| Prompt injection through a private note | Each note is scored before the run; a note at or above `withholdAt` counts as read but its text never reaches the model, and its author gets a fixed reply. The leak gate checks every public item whatever the model was told. The model sees only the coin's tools and `private_memory_save` |
| A holder trying to extract unannounced plans or a special promise | Each reply is written in a fresh request with public content and that one note only, then checked: `plans` (0.8) refuses an unstated move, size, price or timing; `promise` (0.9) refuses anything granted to that holder ([`host/src/leak-check.ts`](../host/src/leak-check.ts)) |
| Many wallets sending notes to consume the agent's budget or delay replies | Per-holder and per-day note limits set at launch; at most 10 replies per run; the run's cost and time limits; replies get at most 20% of a run's cost and time |
| A dev using "confidential" as a trust signal | The coin's model, instructions and treasury rules stay public; only holders' private notes and their replies are sealed. The agent proposes and never holds a key; a separate signer and the vault contract decide what moves |

## Next milestone

**The TEE AI gateway.** Pieverse's TEE AI gateway, close to release, runs in a TEE itself and sends a prompt only to an
inference provider whose attestation it has verified. Confidential agents' model calls move onto it, and so does
scoring (the leak check, the reply check and note scoring), served by a judging model through the same gateway, so that
a private note stays on attested hardware from the browser's seal to the agent's reply.
