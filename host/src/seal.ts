import * as vendored from './tee-agent-crypto.js'
import { SEALED_NOTE_KIND } from './notes.js'

/** The vendored file's `EventEnvelope`; `serialized` is its RFC 8785 JCS text. */
export interface Sealed {
	envelope: Record<string, unknown>
	serialized: string
}

/** An instance's recipient bundle: the public keys its settings, runs and notes are sealed to. */
export interface RecipientBundle {
	instanceId: string
	status: string
	keyVersion: number
	recipients: ReadonlyArray<{ purpose: string; publicKey: string; keyVersion: number }>
}

interface Crypto {
	sealProtectedSetting(input: {
		recipients: RecipientBundle
		instanceId: string
		setting: { secretKind: string; secretName: string }
		value: string
	}): { envelope: Record<string, unknown> }
	sealQueueEnvelope(input: {
		recipientPublicKey: Uint8Array
		binding: { agentId: string; keyVersion: number; kind: string; ref: string }
		plaintext: Uint8Array
	}): Sealed
	skillEnvSetting(slug: string, key: string): { secretKind: string; secretName: string }
}
const crypto = vendored as unknown as Crypto

export const RUN_KIND = 'inbound.launchpad-run'
export const TOOLS_URL_KEY = 'LAUNCHPAD_TOOLS_URL'
export const AGENT_TOKEN_KEY = 'LAUNCHPAD_AGENT_TOKEN'
export const JEV_KEY = 'LAUNCHPAD_JEV_API_KEY'

/** The three skill settings the unit reads, sealed to the instance's credential recipient. */
export function sealToolSettings(
	recipients: RecipientBundle,
	instanceId: string,
	values: { toolsUrl: string; token: string; jevKey: string },
): Record<string, { envelope: Record<string, unknown> }> {
	const seal = (key: string, value: string) =>
		crypto.sealProtectedSetting({
			recipients,
			instanceId,
			setting: crypto.skillEnvSetting('launchpad', key),
			value,
		})
	return {
		[TOOLS_URL_KEY]: seal(TOOLS_URL_KEY, values.toolsUrl),
		[AGENT_TOKEN_KEY]: seal(AGENT_TOKEN_KEY, values.token),
		[JEV_KEY]: seal(JEV_KEY, values.jevKey),
	}
}

/** The `queue` recipient of a registered bundle: what runs and notes are sealed to. */
export function queueRecipient(bundle: RecipientBundle): { publicKey: string; keyVersion: number } {
	if (bundle.status !== 'registered') throw new Error(`recipients ${bundle.status}`)
	const queue = bundle.recipients.find(
		(r) => r.purpose === 'queue' && r.keyVersion === bundle.keyVersion,
	)
	if (!queue) throw new Error('the recipient bundle has no queue recipient')
	return { publicKey: queue.publicKey, keyVersion: bundle.keyVersion }
}

const fromBase64Url = (text: string) => new Uint8Array(Buffer.from(text, 'base64url'))

/** The unit's inbound frame: headers JSON, a newline, the body. */
export function inboundFrame(headers: Record<string, string>, body: string): Uint8Array {
	return new Uint8Array(
		Buffer.concat([
			Buffer.from(JSON.stringify({ headers }), 'utf8'),
			Buffer.from([0x0a]),
			Buffer.from(body, 'utf8'),
		]),
	)
}

/** A run's wake: the inbound frame of its JSON body, sealed to the queue recipient. */
export function sealRun(
	instanceId: string,
	recipient: { publicKey: string; keyVersion: number },
	idempotencyKey: string,
	body: unknown,
): Sealed {
	const plaintext = inboundFrame({}, JSON.stringify(body))
	try {
		return crypto.sealQueueEnvelope({
			recipientPublicKey: fromBase64Url(recipient.publicKey),
			binding: {
				agentId: instanceId,
				keyVersion: recipient.keyVersion,
				kind: RUN_KIND,
				ref: idempotencyKey,
			},
			plaintext,
		})
	} finally {
		plaintext.fill(0)
	}
}

/** `ref` of a sealed note: `<token>:<author>:<issuedAt unix seconds>`, both addresses lower case. */
export const noteRef = (token: string, author: string, issuedAt: Date) =>
	`${token.toLowerCase()}:${author.toLowerCase()}:${Math.floor(issuedAt.getTime() / 1000)}`

/** A sealed note's plaintext: its text and the holder's reply key (base64url X25519). */
export const notePlaintext = (text: string, replyKey: string) =>
	JSON.stringify({ version: 1, text, replyKey })

/** A holder's note as the browser seals it (tests and tools; the page uses the same vendored file). */
export function sealNote(
	instanceId: string,
	recipient: { publicKey: string; keyVersion: number },
	ref: string,
	text: string,
	replyKey: string,
): Sealed {
	return crypto.sealQueueEnvelope({
		recipientPublicKey: fromBase64Url(recipient.publicKey),
		binding: { agentId: instanceId, keyVersion: recipient.keyVersion, kind: SEALED_NOTE_KIND, ref },
		plaintext: new Uint8Array(Buffer.from(notePlaintext(text, replyKey), 'utf8')),
	})
}
