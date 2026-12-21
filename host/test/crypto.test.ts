import { createHash, hkdfSync } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
	AGENT_TOKEN_KEY,
	JEV_KEY,
	TOOLS_URL_KEY,
	inboundFrame,
	noteRef,
	sealNote,
	sealRun,
	sealToolSettings,
	type RecipientBundle,
} from '../src/seal.js'
import { privateKeyToAccount } from 'viem/accounts'
import { noteReplyKeyTypedData } from '../src/notes.js'
import {
	openNoteReply,
	replyKeyFromSignature,
	replyPublicKey,
	sealNoteReply,
} from '../src/note-reply-crypto.js'
import {
	BOB_PK,
	CREDENTIAL_INFO,
	QUEUE_INFO,
	canonical,
	open,
	openReplyToBob,
	sealReply,
	x25519Public,
} from '../src/testing.js'

const INSTANCE = 'inst_0123'
const recipient = { publicKey: BOB_PK.toString('base64url'), keyVersion: 3 }
const bundle: RecipientBundle = {
	instanceId: INSTANCE,
	status: 'registered',
	keyVersion: 3,
	recipients: [
		{ purpose: 'credential', keyVersion: 3, publicKey: BOB_PK.toString('base64url') },
		{ purpose: 'queue', keyVersion: 3, publicKey: BOB_PK.toString('base64url') },
	],
} as RecipientBundle

describe('vendored tee-agent-crypto', () => {
	it.each(['tee-agent-crypto.ts', 'note-reply-crypto.ts'])(
		'%s is the generated file of the recorded source commit',
		(name) => {
			const text = readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8')
			expect(text).toContain('2373c71158df979284ca4acefb10f057cde2956b')
			expect(text).toMatch(/GENERATED/)
			expect(text).not.toMatch(/^\s*import |require\(/m)
		},
	)

	it('seals a run that an independent HPKE implementation opens, bound to its metadata', () => {
		const body = { version: 1, runId: 7, notes: [] }
		const sealed = sealRun(INSTANCE, recipient, 'launchpad-run.7', body)
		expect(sealed.envelope).toMatchObject({
			version: 1,
			purpose: 'queue',
			agent_id: INSTANCE,
			key_version: 3,
			kind: 'inbound.launchpad-run',
			ref: 'launchpad-run.7',
		})
		expect(sealed.serialized).toBe(canonical(sealed.envelope))
		const plain = open(sealed.envelope, QUEUE_INFO)
		expect(Buffer.compare(plain, Buffer.from(inboundFrame({}, JSON.stringify(body))))).toBe(0)
		// A run's frame carries no sealed headers: the run kind refuses them.
		const [first, ...rest] = plain.toString().split('\n')
		expect(first).toBe('{"headers":{}}')
		expect(JSON.parse(rest.join('\n'))).toEqual(body)
		// A changed binding fails authentication.
		expect(() => open({ ...sealed.envelope, ref: 'launchpad-run.8' }, QUEUE_INFO)).toThrow()
	})

	it('seals a holder note with its ref', () => {
		const ref = noteRef(
			'0xAA00000000000000000000000000000000000000',
			'0xBB00000000000000000000000000000000000000',
			new Date(1_700_000_000_500),
		)
		expect(ref).toBe(
			'0xaa00000000000000000000000000000000000000:0xbb00000000000000000000000000000000000000:1700000000',
		)
		const replyKey = Buffer.alloc(32, 9).toString('base64url')
		const sealed = sealNote(INSTANCE, recipient, ref, 'buy back 5% please', replyKey)
		expect(sealed.envelope).toMatchObject({ kind: 'launchpad.note.v2', ref, purpose: 'queue' })
		expect(open(sealed.envelope, QUEUE_INFO).toString()).toBe(
			`{"version":1,"text":"buy back 5% please","replyKey":"${replyKey}"}`,
		)
	})

	it('seals the three skill settings to the credential recipient', () => {
		const settings = sealToolSettings(bundle, INSTANCE, {
			toolsUrl: 'https://example.test/api/launchpad/confidential',
			token: 'tool-token',
			jevKey: 'jev-key',
		})
		expect(Object.keys(settings).sort()).toEqual([AGENT_TOKEN_KEY, JEV_KEY, TOOLS_URL_KEY].sort())
		const token = settings[AGENT_TOKEN_KEY]!.envelope
		expect(token).toMatchObject({
			purpose: 'credential',
			agent_id: INSTANCE,
			secret_kind: 'skill-env',
			secret_name: 'launchpad/LAUNCHPAD_AGENT_TOKEN',
			key_version: 3,
		})
		expect(open(token, CREDENTIAL_INFO).toString()).toBe('tool-token')
		expect(open(settings[JEV_KEY]!.envelope, CREDENTIAL_INFO).toString()).toBe('jev-key')
		expect(createHash('sha256').update(JSON.stringify(settings)).digest('hex')).not.toContain(
			'tool-token',
		)
		expect(JSON.stringify(settings)).not.toContain('jev-key')
	})
})

describe('private replies', () => {
	const REF =
		'0xaa00000000000000000000000000000000000000:0xbb00000000000000000000000000000000000000:1700000000'
	const INFO = `pieverse/launchpad/note-reply/v1:${REF}`
	const wallet = privateKeyToAccount(`0x${'11'.repeat(32)}`)
	// Agent Launchpad's EIP-712 domain on BSC testnet: the fixed vector below is signed in it.
	const DOMAIN = { name: 'Launchpad', version: '1', chainId: 97 } as const

	it('derives the reply key from the signature of the fixed message, ignoring v', async () => {
		const typed = noteReplyKeyTypedData(DOMAIN)
		expect(typed.domain).toEqual({ name: 'Launchpad', version: '1', chainId: 97 })
		expect(typed.message.purpose).toMatch(/^Sign this only on the Launchpad page\./)
		const signature = await wallet.signTypedData(typed)
		// A fixed vector: RFC 6979 signatures are deterministic.
		expect(signature).toBe(
			'0x3a3c6ef51cb8af835de8751fcc26a80b8b544956e55e885708e5bde0caf5ffa574287babdf928472bad79c90e6bd3bbde8ff6f797cbc5991f9be2d6a13ce480c1b',
		)
		const key = replyKeyFromSignature(signature)!
		expect(key.publicKey).toBe('riIOaA1fLSDNl5NQVBXlzd7JK6oqUFY0PzgO-lomLSY')
		// The same by node:crypto: HKDF-SHA256, no salt, over r || s.
		const rs = Buffer.from(signature.slice(2, 130), 'hex')
		const scalar = Buffer.from(
			hkdfSync('sha256', rs, Buffer.alloc(0), 'pieverse/launchpad/note-reply-key/v1', 32),
		)
		expect(Buffer.from(key.privateKey)).toEqual(scalar)
		expect(x25519Public(scalar).toString('base64url')).toBe(key.publicKey)
		expect(replyPublicKey(scalar)).toBe(key.publicKey)
		expect(replyKeyFromSignature(`${signature.slice(0, -2)}1c`)!.publicKey).toBe(key.publicKey)
		// A contract wallet's signature of another form gives no key: the page keeps a random one.
		expect(replyKeyFromSignature(`0x${'ab'.repeat(64)}`)).toBeNull()
		expect(replyKeyFromSignature(`${signature}00`)).toBeNull()
	})

	it('opens a reply sealed as the contract says, and seals one node:crypto opens', async () => {
		const key = replyKeyFromSignature(await wallet.signTypedData(noteReplyKeyTypedData(DOMAIN)))!
		const plaintext =
			'{"version":1,"note":"burn 2%?","reply":"No burn on request; my rules stand."}'
		const sealed = sealReply(
			Buffer.from(key.publicKey, 'base64url'),
			Buffer.alloc(32, 5),
			INFO,
			plaintext,
		)
		expect(openNoteReply(key.privateKey, REF, sealed)).toEqual({
			note: 'burn 2%?',
			reply: 'No burn on request; my rules stand.',
		})
		expect(() => openNoteReply(key.privateKey, `${REF}1`, sealed)).toThrow()
		expect(() => openNoteReply(new Uint8Array(32).fill(1), REF, sealed)).toThrow()
		const toBob = sealNoteReply(BOB_PK.toString('base64url'), REF, 'burn 2%?', 'No.')
		expect(openReplyToBob(toBob, INFO).toString()).toBe(
			'{"version":1,"note":"burn 2%?","reply":"No."}',
		)
	})
})
