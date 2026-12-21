import {
	createCipheriv,
	createDecipheriv,
	createHmac,
	createPrivateKey,
	createPublicKey,
	diffieHellman,
} from 'node:crypto'

// https://www.rfc-editor.org/rfc/rfc9180 Base-mode HPKE on node:crypto, independent of the vendored client:
// test helpers that open what the client seals to a fixed recipient.
export const QUEUE_INFO = 'pieverse/tee-agent/queue-envelope/v1'
export const CREDENTIAL_INFO = 'pieverse/tee-agent/credential-envelope/v1'
const u16 = (n: number) => Buffer.from([n >> 8, n & 255])
const hkdfExtract = (salt: Buffer, ikm: Buffer) => createHmac('sha256', salt).update(ikm).digest()
function hkdfExpand(prk: Buffer, info: Buffer, length: number) {
	let t = Buffer.alloc(0)
	let out = Buffer.alloc(0)
	for (let i = 1; out.length < length; i++) {
		t = createHmac('sha256', prk)
			.update(Buffer.concat([t, info, Buffer.from([i])]))
			.digest()
		out = Buffer.concat([out, t])
	}
	return out.subarray(0, length)
}
const V1 = Buffer.from('HPKE-v1')
const extract = (suite: Buffer, salt: Buffer, label: string, ikm: Buffer) =>
	hkdfExtract(salt, Buffer.concat([V1, suite, Buffer.from(label), ikm]))
const expand = (suite: Buffer, prk: Buffer, label: string, info: Buffer, n: number) =>
	hkdfExpand(prk, Buffer.concat([u16(n), V1, suite, Buffer.from(label), info]), n)

/** A fixed X25519 recipient: the RFC 7748 section 6.1 private key of Bob. */
const BOB_SK = Buffer.from(
	'5dab087e624a8a4b79e17f8b83800ee66f3bb1292618b6fd1c2f8b27ff88e0eb',
	'hex',
)
export const BOB_PK = Buffer.from(
	'de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f',
	'hex',
)
const pkcs8 = (sk: Buffer) =>
	createPrivateKey({
		key: Buffer.concat([Buffer.from('302e020100300506032b656e04220420', 'hex'), sk]),
		format: 'der',
		type: 'pkcs8',
	})
const spki = (pk: Buffer) =>
	createPublicKey({
		key: Buffer.concat([Buffer.from('302a300506032b656e032100', 'hex'), pk]),
		format: 'der',
		type: 'spki',
	})

export function canonical(value: unknown): string {
	if (value === null || typeof value !== 'object') return JSON.stringify(value)
	if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
	const o = value as Record<string, unknown>
	return `{${Object.keys(o)
		.sort()
		.map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`)
		.join(',')}}`
}

/** The RFC 9180 base-mode key and nonce for X25519 `dh`, the sender's `enc` and the recipient's key. */
function schedule(dh: Buffer, encKey: Buffer, recipient: Buffer, info: Buffer) {
	const kem = Buffer.concat([Buffer.from('KEM'), u16(0x20)])
	const eae = extract(kem, Buffer.alloc(0), 'eae_prk', dh)
	const shared = expand(kem, eae, 'shared_secret', Buffer.concat([encKey, recipient]), 32)
	const suite = Buffer.concat([Buffer.from('HPKE'), u16(0x20), u16(1), u16(2)])
	const empty = Buffer.alloc(0)
	const context = Buffer.concat([
		Buffer.from([0]),
		extract(suite, empty, 'psk_id_hash', empty),
		extract(suite, empty, 'info_hash', info),
	])
	const secret = extract(suite, shared, 'secret', empty)
	return {
		key: expand(suite, secret, 'key', context, 32),
		nonce: expand(suite, secret, 'base_nonce', context, 12),
	}
}

function openBase(sk: Buffer, pk: Buffer, encKey: Buffer, info: Buffer, aad: Buffer, ct: Buffer) {
	const dh = diffieHellman({ privateKey: pkcs8(sk), publicKey: spki(encKey) })
	const { key, nonce } = schedule(dh, encKey, pk, info)
	const decipher = createDecipheriv('aes-256-gcm', key, nonce)
	decipher.setAAD(aad)
	decipher.setAuthTag(ct.subarray(-16))
	return Buffer.concat([decipher.update(ct.subarray(0, -16)), decipher.final()])
}

export function open(envelope: Record<string, unknown>, info: string): Buffer {
	const { enc, ct, ...metadata } = envelope as { enc: string; ct: string }
	return openBase(
		BOB_SK,
		BOB_PK,
		Buffer.from(enc, 'base64url'),
		Buffer.from(info),
		Buffer.from(canonical(metadata)),
		Buffer.from(ct, 'base64url'),
	)
}

/** The X25519 public key of a raw private key. */
export const x25519Public = (sk: Buffer) =>
	createPublicKey(pkcs8(sk)).export({ format: 'der', type: 'spki' }).subarray(-32)

/** Opens a private reply sealed to Bob: base64url of `enc || ciphertext`, empty aad. */
export function openReplyToBob(sealed: string, info: string): Buffer {
	const bytes = Buffer.from(sealed, 'base64url')
	return openBase(
		BOB_SK,
		BOB_PK,
		bytes.subarray(0, 32),
		Buffer.from(info),
		Buffer.alloc(0),
		bytes.subarray(32),
	)
}

/** Seals a private reply to `recipient` with a fixed ephemeral key, as the unit does. */
export function sealReply(recipient: Buffer, ephemeral: Buffer, info: string, plaintext: string) {
	const encKey = x25519Public(ephemeral)
	const dh = diffieHellman({ privateKey: pkcs8(ephemeral), publicKey: spki(recipient) })
	const { key, nonce } = schedule(dh, encKey, recipient, Buffer.from(info))
	const cipher = createCipheriv('aes-256-gcm', key, nonce)
	const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final(), cipher.getAuthTag()])
	return Buffer.concat([encKey, ct]).toString('base64url')
}
