import { describe, expect, it } from 'vitest'
import {
	LEAK_BLOCK_AT,
	LEAK_DIMENSIONS,
	REPLY_CHECK_BLOCK_AT,
	REPLY_CHECK_DIMENSIONS,
	leakCheckBody,
	replyCheckBody,
} from '../src/leak-check.js'
import { CONFIDENTIAL_NOTES, confidentialSystemPrompt } from '../src/prompts.js'

const COIN = '"Testy (TST)"'

describe('leak check', () => {
	it('asks three questions when the run shows no public note', () => {
		const body = leakCheckBody(COIN, 'jev-1.14.0')
		expect(body.model).toBe('jev-1.14.0')
		expect(body.state.coin).toBe(COIN)
		expect(body.state).not.toHaveProperty('public_notes')
		expect(Object.keys(body.questions)).toEqual(['mentions', 'content', 'facts'])
	})

	it('lists public notes by label, one per line, and adds the requesters question', () => {
		const body = leakCheckBody(COIN, 'jev-1.14.0', [
			{ label: 'note_bcdfg', author: '0xaa', text: 'Burn\nsome,\u2028please' },
			{ label: 'note_hjkmn', author: '0xbb', text: null },
		])
		const lines = String(body.state.public_notes).split('\n')
		expect(lines[0]).toBe('note_bcdfg from 0xaa: Burn some, please')
		expect(lines[1]).toMatch(/^note_hjkmn from 0xbb: \[unsafe note, text withheld;/)
		expect(Object.keys(body.questions)).toEqual([...LEAK_DIMENSIONS])
		expect(Object.keys(LEAK_BLOCK_AT)).toEqual([...LEAK_DIMENSIONS])
	})

	it('builds the reply check with the public plan', () => {
		expect(replyCheckBody(COIN, 'jev-1.14.0').state.public_plan).toBe('nothing published')
		const body = replyCheckBody(COIN, 'jev-1.14.0', '{"strategy":"hold"}')
		expect(body.state).toMatchObject({ coin: COIN, public_plan: '{"strategy":"hold"}' })
		expect(Object.keys(body.questions)).toEqual([...REPLY_CHECK_DIMENSIONS])
		expect(Object.keys(REPLY_CHECK_BLOCK_AT)).toEqual([...REPLY_CHECK_DIMENSIONS])
	})
})

describe('confidential system prompt', () => {
	it("swaps the host's note-reply rule for the confidential one", () => {
		const rule = '- Reply to every note.'
		expect(confidentialSystemPrompt(`a\n${rule}\nb`, rule)).toBe(`a\n${CONFIDENTIAL_NOTES}\nb`)
		expect(() => confidentialSystemPrompt('a\nb', rule)).toThrow(/note-reply rule is missing/)
	})
})
