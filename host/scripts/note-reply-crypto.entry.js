/**
 * The entry vendor-tee-agent-crypto.mjs bundles into src/note-reply-crypto.ts, built inside the pinned
 * tee-agent-crypto package's src/: its RFC 9180 HPKE and X25519 over the pinned @noble packages.
 * A holder's reply key and a private reply to a sealed note (README.md, "Opening a reply").
 */
import { hkdf } from '@noble/hashes/hkdf'
import { sha256 } from '@noble/hashes/sha2'
import { decodeCanonicalBase64Url, encodeBase64Url } from './internal/base64.js'
import { concatBytes, decodeUtf8Strict, utf8 } from './internal/bytes.js'
import {
	AEAD_AES_256_GCM,
	KDF_HKDF_SHA256,
	KEM_X25519_HKDF_SHA256,
	hpkeOpenBase,
	hpkeSealBase,
} from './internal/hpke.js'
import { assertX25519PublicKey, x25519PublicKeyFromScalar } from './internal/x25519.js'

/** HPKE base mode: DHKEM(X25519, HKDF-SHA256), HKDF-SHA256, AES-256-GCM. */
export const NOTE_REPLY_SUITE = {
	kem: KEM_X25519_HKDF_SHA256,
	kdf: KDF_HKDF_SHA256,
	aead: AEAD_AES_256_GCM,
}
/** HPKE `info` of a reply: this prefix and the note's `ref`, UTF-8. */
export const NOTE_REPLY_INFO = 'pieverse/launchpad/note-reply/v1:'
/** HKDF-SHA256 `info` that turns a NoteReplyKey signature into the X25519 private key. */
export const REPLY_KEY_INFO = 'pieverse/launchpad/note-reply-key/v1'
const MAX_REPLY_BYTES = 64 * 1024

const fromHex = (hex) => {
	const clean = hex.startsWith('0x') ? hex.slice(2) : hex
	if (!/^(?:[0-9a-fA-F]{2})*$/.test(clean)) throw new Error('signature is not hex')
	return Uint8Array.from(clean.match(/../g) ?? [], (b) => parseInt(b, 16))
}

/**
 * The X25519 key pair of a 65-byte signature (r || s || v) of the NoteReplyKey message: HKDF-SHA256 with
 * no salt over r || s; v is left out. Null for any other form, such as a contract wallet's signature.
 */
export function replyKeyFromSignature(signature) {
	const bytes = fromHex(signature)
	if (bytes.length !== 65) return null
	const privateKey = hkdf(sha256, bytes.subarray(0, 64), undefined, utf8(REPLY_KEY_INFO), 32)
	return { privateKey, publicKey: encodeBase64Url(x25519PublicKeyFromScalar(privateKey)) }
}

/** The public key, base64url, of a 32-byte X25519 private key (a random one kept in the browser). */
export const replyPublicKey = (privateKey) => encodeBase64Url(x25519PublicKeyFromScalar(privateKey))

/** Seals `{version: 1, note, reply}` to the holder's reply key: base64url of enc || ciphertext. */
export function sealNoteReply(replyKey, ref, note, reply) {
	const recipient = decodeCanonicalBase64Url(replyKey, 32)
	assertX25519PublicKey(recipient, 'reply key')
	const plaintext = utf8(JSON.stringify({ version: 1, note, reply }))
	const { enc, ciphertext } = hpkeSealBase(
		NOTE_REPLY_SUITE,
		recipient,
		utf8(NOTE_REPLY_INFO + ref),
		new Uint8Array(0),
		plaintext,
	)
	return encodeBase64Url(concatBytes(enc, ciphertext))
}

/** Opens a reply with the holder's private key; throws when it is not one for this note. */
export function openNoteReply(privateKey, ref, sealed) {
	const bytes = decodeCanonicalBase64Url(sealed, MAX_REPLY_BYTES)
	if (bytes.length <= 32 + 16) throw new Error('the reply is too short')
	const plaintext = hpkeOpenBase(
		NOTE_REPLY_SUITE,
		privateKey,
		bytes.subarray(0, 32),
		utf8(NOTE_REPLY_INFO + ref),
		new Uint8Array(0),
		bytes.subarray(32),
	)
	const opened = JSON.parse(decodeUtf8Strict(plaintext))
	if (opened?.version !== 1 || typeof opened.note !== 'string' || typeof opened.reply !== 'string')
		throw new Error('the reply is not a version 1 reply')
	return { note: opened.note, reply: opened.reply }
}
