/** The envelope `kind` of a sealed note: its plaintext is `{version: 1, text, replyKey}` JSON. */
export const SEALED_NOTE_KIND = 'launchpad.note.v2'

/** The text a wallet signs for its reply key; the page turns the signature into the key and keeps both. */
export const NOTE_REPLY_KEY_PURPOSE =
	'Sign this only on the Launchpad page. It makes the key that opens the private replies to your encrypted notes.'

/** https://eips.ethereum.org/EIPS/eip-712#definition-of-domainseparator the host's own domain. */
export interface TypedDataDomain {
	name?: string
	version?: string
	chainId?: number
	verifyingContract?: `0x${string}`
	salt?: `0x${string}`
}

/** https://eips.ethereum.org/EIPS/eip-712 The message whose signature becomes a holder's reply key. */
export function noteReplyKeyTypedData<const D extends TypedDataDomain>(domain: D) {
	return {
		domain,
		types: { NoteReplyKey: [{ name: 'purpose', type: 'string' }] },
		primaryType: 'NoteReplyKey',
		message: { purpose: NOTE_REPLY_KEY_PURPOSE },
	} as const
}
