/**
 * Writes src/tee-agent-crypto.ts: the seal-only `./browser` entry of the `tee-agent-crypto` package at one
 * commit, with its pinned @noble packages, bundled by Bun into one ESM file; and src/note-reply-crypto.ts:
 * scripts/note-reply-crypto.entry.js built inside the same package sources. The files are plain JavaScript
 * (marked @ts-nocheck), so hosts import them on the server and serve them to the browser as they are.
 * The package's source is not public: regenerating needs a source checkout that holds it at PACKAGE_DIR.
 * Usage: bun scripts/vendor-tee-agent-crypto.mjs <source checkout> <full commit SHA>
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const PACKAGE_DIR = 'packages/tee-agent-crypto'
// The versions the source checkout's lockfile resolves for the package at the pinned commit.
const NOBLE = { '@noble/ciphers': '1.3.0', '@noble/curves': '1.9.1', '@noble/hashes': '1.8.0' }
const OUT_DIR = resolve(import.meta.dirname, '../src')
const NOTE_REPLY_ENTRY = resolve(import.meta.dirname, 'note-reply-crypto.entry.js')

const [checkoutArg, sha] = process.argv.slice(2)
if (!checkoutArg || !/^[0-9a-f]{40}$/.test(sha ?? ''))
	throw new Error('usage: bun scripts/vendor-tee-agent-crypto.mjs <source checkout> <full SHA>')
const checkout = resolve(checkoutArg)
const temp = mkdtempSync(join(tmpdir(), 'tee-agent-crypto-'))
try {
	const files = execFileSync('git', ['ls-tree', '-r', '--name-only', sha, `${PACKAGE_DIR}/src`], {
		cwd: checkout,
		encoding: 'utf8',
	})
		.trim()
		.split('\n')
		.filter((f) => f.endsWith('.ts') && !f.includes('/__tests__/'))
		.sort()
	const digests = {}
	for (const file of files) {
		const bytes = execFileSync('git', ['show', `${sha}:${file}`], { cwd: checkout })
		digests[file] = createHash('sha256').update(bytes).digest('hex')
		const target = join(temp, file.slice(PACKAGE_DIR.length + 1))
		mkdirSync(dirname(target), { recursive: true })
		writeFileSync(target, bytes)
	}
	const sources = createHash('sha256').update(JSON.stringify(digests)).digest('hex')
	writeFileSync(
		join(temp, 'package.json'),
		JSON.stringify({ name: 'vendor', private: true, type: 'module', dependencies: NOBLE }),
	)
	execFileSync(process.execPath, ['install', '--exact', '--ignore-scripts'], {
		cwd: temp,
		stdio: 'inherit',
	})
	writeFileSync(join(temp, 'src/note-reply.js'), readFileSync(NOTE_REPLY_ENTRY))
	const outputs = [
		['tee-agent-crypto.ts', 'src/browser.ts', 'tee-agent-crypto src/browser.ts'],
		[
			'note-reply-crypto.ts',
			'src/note-reply.js',
			'scripts/note-reply-crypto.entry.js over tee-agent-crypto src',
		],
	]
	for (const [name, entry, source] of outputs) {
		const build = await Bun.build({
			entrypoints: [join(temp, entry)],
			target: 'browser',
			format: 'esm',
			minify: false,
			sourcemap: 'none',
			splitting: false,
		})
		if (!build.success || build.outputs.length !== 1)
			throw new Error(`bundle failed: ${build.logs.map(String).join('\n')}`)
		const body = (await build.outputs[0].text()).replace(
			/^\/\/ (\S+\.(?:[cm]?js|ts))$/gm,
			(_l, path) =>
				`// ${path.includes('node_modules/') ? path.slice(path.lastIndexOf('node_modules/') + 13) : path.replace(/^.*?\/src\//, `${PACKAGE_DIR}/src/`)}`,
		)
		if (/\bimport\s.*from\s|require\(/.test(body)) throw new Error('the bundle imports a module')
		const header = [
			'// @ts-nocheck',
			'// GENERATED FILE - DO NOT EDIT. Regenerate: bun scripts/vendor-tee-agent-crypto.mjs <source checkout> <SHA>',
			`// Source: ${source} at ${sha}`,
			`// Sources sha256: ${sources}`,
			`// Bundled: ${Object.entries(NOBLE)
				.map(([n, v]) => `${n}@${v}`)
				.join(', ')}`,
			'',
			'',
		].join('\n')
		const out = join(OUT_DIR, name)
		writeFileSync(out, header + body)
		execFileSync(resolve(import.meta.dirname, '../node_modules/.bin/oxfmt'), [out], {
			stdio: 'inherit',
		})
		console.log(`wrote ${out} (${readFileSync(out).length} bytes)`)
	}
} finally {
	rmSync(temp, { recursive: true, force: true })
}
