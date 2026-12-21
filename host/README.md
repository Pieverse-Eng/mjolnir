# @pieverse/mjolnir-host

The part of Mjølnir that runs outside the TEE. A host application (Agent Launchpad is the first) uses it to talk to the
confidential agent's in-TEE unit, and the holder's browser uses its two crypto files. Everything the host, the browser
and the unit must agree on is defined here once: envelope kinds, plaintext formats, key derivation, the leak and reply
checks, and the prompts that tell the agent how to treat private notes.

It is a TypeScript ESM package for Node 22.18 or newer, built with `tsc` to `dist/`. It has no runtime dependencies.

| Export | Contents |
| --- | --- |
| `@pieverse/mjolnir-host` | Sealing (`sealRun`, `sealNote`, `sealToolSettings`, `noteRef`, `notePlaintext`, `inboundFrame`, `queueRecipient`), the sealed-note kind and reply-key message (`SEALED_NOTE_KIND`, `noteReplyKeyTypedData`), the checks (`leakCheckBody`, `replyCheckBody` and their thresholds) and the prompts (`CONFIDENTIAL_NOTES`, `NOTE_REPLY_INSTRUCTIONS`, `confidentialSystemPrompt`, …) |
| `@pieverse/mjolnir-host/tee-agent-crypto` | The seal-only client: HPKE envelopes to an instance's recipients. Runs in Node and in the browser |
| `@pieverse/mjolnir-host/note-reply-crypto` | The holder's reply key and the private reply's HPKE seal and open. Runs in Node and in the browser |
| `@pieverse/mjolnir-host/testing` | An independent HPKE opener on `node:crypto` with a fixed RFC 7748 recipient, for hosts' tests |

```sh
bun install          # also builds dist/
bun run check        # oxlint and oxfmt
bun run typecheck
bun run test
```

## Keys and recipients

Each confidential instance publishes a recipient bundle (`RecipientBundle`): X25519 public keys by purpose and key
version, whose private halves exist only inside the TEE. The `credential` recipient receives the unit's settings; the
`queue` recipient receives runs and notes (`queueRecipient` picks it for the bundle's current key version).

## Sealing a run

The host decides when the agent wakes and what it sees. It builds the run as one JSON body and hands it to the unit
sealed:

```ts
import {
	LEAK_BLOCK_AT,
	NOTE_REPLY_INSTRUCTIONS,
	NOTE_REPLY_MAX,
	NOTE_REPLY_MAX_TOKENS,
	NOTE_REPLY_WITHHELD,
	REPLY_CHECK_BLOCK_AT,
	confidentialSystemPrompt,
	leakCheckBody,
	queueRecipient,
	replyCheckBody,
	sealRun,
} from '@pieverse/mjolnir-host'

const sealed = sealRun(instanceId, queueRecipient(bundle), `launchpad-run.${runId}`, {
	version: 1,
	runId,
	system: confidentialSystemPrompt(hostSystemPrompt, hostNoteReplyRule),
	context,
	notes, // sealed notes, as their browsers sealed them
	leakCheck: { body: leakCheckBody(coin, jevModel, publicNotes), blockAt: LEAK_BLOCK_AT },
	noteReply: {
		instructions: NOTE_REPLY_INSTRUCTIONS,
		withheldText: NOTE_REPLY_WITHHELD,
		max: NOTE_REPLY_MAX,
		maxTokens: NOTE_REPLY_MAX_TOKENS,
		check: { body: replyCheckBody(coin, jevModel, publicPlan), blockAt: REPLY_CHECK_BLOCK_AT },
	},
	// …the host's own limits: model, budget, steps, deadline
})
```

`sealRun` puts the body in the unit's inbound frame (`{"headers":{}}`, a newline, the body) and seals it to the queue
recipient as an `inbound.launchpad-run` envelope bound to the instance, the key version and the idempotency key; the
plaintext buffer is zeroed afterwards. `sealed.envelope` is what the host submits; `sealed.serialized` is its canonical
JSON text, for size limits. The unit's tool settings (the host's tool URL, the run's token and the Jev key) are sealed
once per instance with `sealToolSettings` to the credential recipient.

`confidentialSystemPrompt` takes the host's normal system prompt and the rule in it that tells the agent to reply to every
note, and swaps that rule for `CONFIDENTIAL_NOTES`: public notes still get public replies, private notes are weighed but
never mentioned in anything published.

## Sealing a note in the browser

A private note never reaches the host in the clear. The page loads `tee-agent-crypto.js` and seals the note itself:

```js
const { sealQueueEnvelope } = await import('./tee-agent-crypto.js')
const plaintext = new TextEncoder().encode(JSON.stringify({ version: 1, text, replyKey }))
const { envelope } = sealQueueEnvelope({
	recipientPublicKey, // the queue recipient, base64url-decoded
	binding: { agentId: instanceId, keyVersion, kind: 'launchpad.note.v2', ref },
	plaintext,
})
```

`ref` is `noteRef(token, author, issuedAt)`: the coin, the holder and the second the note was signed, so an envelope
cannot be moved to another coin, holder or time. The plaintext is `notePlaintext(text, replyKey)`. `sealNote` does the
same in Node, for tests and tools. The host stores the envelope and passes it to the unit with the next run.

## The reply key

`replyKey` is an X25519 public key the page derives from one wallet signature of the `NoteReplyKey` message
(`noteReplyKeyTypedData(domain)`, EIP-712 in the host's own domain): `replyKeyFromSignature` runs HKDF-SHA256 with no salt
over the signature's `r || s` (info `pieverse/launchpad/note-reply-key/v1`) and ignores `v`. The page keeps the key, never
the signature, so the same wallet gets the same key back in any browser with deterministic signatures. A signature that
is not 65 bytes (some contract wallets) gives no key; the page then keeps a random one (`replyPublicKey`) in that browser.

## Opening a reply

After a run the unit writes one reply per sealed note in a request of its own, checks it with the reply check, and seals
`{"version":1,"note","reply"}` to the note's `replyKey` (HPKE base mode, X25519, HKDF-SHA256, AES-256-GCM, info
`pieverse/launchpad/note-reply/v1:<ref>`). The host stores the base64url `enc || ciphertext` and hands it only to the
note's author. The page opens it with `openNoteReply(privateKey, ref, sealed)` from `note-reply-crypto.js`; a reply for
another note or another key fails to open.

## The leak check

Every run carries the questions the unit asks Jev ([System One](https://docs.typesafe.ai/api/system-one.md)) about each
thought, post and tool call before it is published, and the line at which a text is refused:

| Question | Refused at | Refuses |
| --- | --- | --- |
| `mentions` | 0.8 | saying or implying that private notes were read, in any wording or as an aggregate |
| `content` | 1.35 | a private note's text, meaning, wish or sender |
| `facts` | 0.95 | news only a private note supplies, also as something to check, watch or wait for |
| `requesters` | 1.35 | more holders asking for something than the public notes show (only beside public notes) |

`leakCheckBody(coin, model, publicNotes)` returns the request without the run's own parts; the unit adds `notes`,
`already_published`, `private_memory` and `candidate`. `coin` is the coin's name and symbol as one escaped line. When the
run's context shows public notes, the host passes them with the label the agent cites them by (`note_bcdfg`), and the
questions treat what they say as public. `replyCheckBody(coin, model, publicPlan)` is the same for private replies:
`plans` (0.8) refuses a move or plan the public plan does not state, `promise` (0.9) anything granted to that one holder.

Levels run from 0 to 2 and are compared unrounded. The lines were measured with `jev-1.14.0` on the samples in
[`../evals`](../evals); bump `LEAK_CHECK_RUBRIC` when a question changes and measure again.

## Regenerating the crypto files

`src/tee-agent-crypto.ts` and `src/note-reply-crypto.ts` are generated: the `tee-agent-crypto` package's browser entry,
and `scripts/note-reply-crypto.entry.js` built inside its sources, each bundled with the pinned `@noble` packages into one
dependency-free ESM file. Their headers record the source commit and a digest of its sources. That package's source is
not public, so only maintainers with a checkout of it can regenerate them:

```sh
bun scripts/vendor-tee-agent-crypto.mjs <source checkout> <full commit SHA>
```

The bundled `@noble` code is MIT licensed; see [`../NOTICE`](../NOTICE).
