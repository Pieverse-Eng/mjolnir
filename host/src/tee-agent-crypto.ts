// @ts-nocheck
// GENERATED FILE - DO NOT EDIT. Regenerate: bun scripts/vendor-tee-agent-crypto.mjs <source checkout> <SHA>
// Source: tee-agent-crypto src/browser.ts at 2373c71158df979284ca4acefb10f057cde2956b
// Sources sha256: d29b5aaabc116b63ee105c19f1eac1d065604d57a54cf15a7160d674cfd060c1
// Bundled: @noble/ciphers@1.3.0, @noble/curves@1.9.1, @noble/hashes@1.8.0

// packages/tee-agent-crypto/src/internal/errors.ts
class TeeCryptoError extends Error {
	code
	constructor(code, message) {
		super(message)
		this.name = 'TeeCryptoError'
		this.code = code
	}
}
function fail(code, message) {
	throw new TeeCryptoError(code, message)
}

// packages/tee-agent-crypto/src/internal/base64.ts
var STD = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
var URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
function encodeWith(bytes, alphabet, pad) {
	let out = ''
	let i = 0
	for (; i + 2 < bytes.length; i += 3) {
		const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2]
		out +=
			alphabet[(n >> 18) & 63] +
			alphabet[(n >> 12) & 63] +
			alphabet[(n >> 6) & 63] +
			alphabet[n & 63]
	}
	const rest = bytes.length - i
	if (rest === 1) {
		const n = bytes[i] << 16
		out += alphabet[(n >> 18) & 63] + alphabet[(n >> 12) & 63] + (pad ? '==' : '')
	} else if (rest === 2) {
		const n = (bytes[i] << 16) | (bytes[i + 1] << 8)
		out +=
			alphabet[(n >> 18) & 63] +
			alphabet[(n >> 12) & 63] +
			alphabet[(n >> 6) & 63] +
			(pad ? '=' : '')
	}
	return out
}
function lookupTable(alphabet) {
	const table = new Map()
	for (let i = 0; i < alphabet.length; i++) {
		table.set(alphabet[i], i)
	}
	return table
}
var STD_LOOKUP = lookupTable(STD)
var URL_LOOKUP = lookupTable(URL)
function decodeWith(text, lookup) {
	const out = new Uint8Array(Math.floor((text.length * 3) / 4))
	let bits = 0
	let value = 0
	let length = 0
	for (const char of text) {
		const digit = lookup.get(char)
		if (digit === undefined) {
			return fail('invalid_encoding', 'invalid base64 character')
		}
		value = (value << 6) | digit
		bits += 6
		if (bits >= 8) {
			bits -= 8
			out[length++] = (value >> bits) & 255
		}
	}
	return out.subarray(0, length)
}
function encodeBase64Url(bytes) {
	return encodeWith(bytes, URL, false)
}
function decodeCanonicalBase64Url(text, maxBytes) {
	if (typeof text !== 'string' || text.length === 0) {
		return fail('invalid_encoding', 'base64url value must be a nonempty string')
	}
	if (text.length % 4 === 1 || !/^[A-Za-z0-9_-]*$/.test(text)) {
		return fail('invalid_encoding', 'value is not canonical unpadded base64url')
	}
	if (text.length > Math.ceil((maxBytes * 4) / 3)) {
		return fail('too_large', 'base64url value exceeds its size bound')
	}
	const decoded = decodeWith(text, URL_LOOKUP)
	if (decoded.length > maxBytes) {
		return fail('too_large', 'base64url value exceeds its size bound')
	}
	if (encodeBase64Url(decoded) !== text) {
		return fail('invalid_encoding', 'value is not canonical unpadded base64url')
	}
	return decoded
}

// packages/tee-agent-crypto/src/internal/bytes.ts
var encoder = new TextEncoder()
var strictDecoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
function utf8(text) {
	return encoder.encode(text)
}
function concatBytes(...parts) {
	let total = 0
	for (const part of parts) {
		total += part.length
	}
	const out = new Uint8Array(total)
	let offset = 0
	for (const part of parts) {
		out.set(part, offset)
		offset += part.length
	}
	return out
}
function isAllZero(bytes) {
	let acc = 0
	for (const byte of bytes) {
		acc |= byte
	}
	return acc === 0
}

// packages/tee-agent-crypto/src/internal/grammar.ts
var MAX_UINT64 = (1n << 64n) - 1n
var MAX_PLACEMENT_EPOCH = (1n << 53n) - 1n
function requirePositiveSafeInteger(value, field, maximum = Number.MAX_SAFE_INTEGER) {
	if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1 || value > maximum) {
		return fail('schema_invalid', `${field} must be a positive safe integer`)
	}
	return value
}

// @noble/ciphers/esm/utils.js
/*! noble-ciphers - MIT License (c) 2023 Paul Miller (paulmillr.com) */
function isBytes(a) {
	return a instanceof Uint8Array || (ArrayBuffer.isView(a) && a.constructor.name === 'Uint8Array')
}
function abool(b) {
	if (typeof b !== 'boolean') throw new Error(`boolean expected, not ${b}`)
}
function anumber(n) {
	if (!Number.isSafeInteger(n) || n < 0) throw new Error('positive integer expected, got ' + n)
}
function abytes(b, ...lengths) {
	if (!isBytes(b)) throw new Error('Uint8Array expected')
	if (lengths.length > 0 && !lengths.includes(b.length))
		throw new Error('Uint8Array expected of length ' + lengths + ', got length=' + b.length)
}
function aexists(instance, checkFinished = true) {
	if (instance.destroyed) throw new Error('Hash instance has been destroyed')
	if (checkFinished && instance.finished) throw new Error('Hash#digest() has already been called')
}
function aoutput(out, instance) {
	abytes(out)
	const min = instance.outputLen
	if (out.length < min) {
		throw new Error('digestInto() expects output buffer of length at least ' + min)
	}
}
function u8(arr) {
	return new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength)
}
function u32(arr) {
	return new Uint32Array(arr.buffer, arr.byteOffset, Math.floor(arr.byteLength / 4))
}
function clean(...arrays) {
	for (let i = 0; i < arrays.length; i++) {
		arrays[i].fill(0)
	}
}
function createView(arr) {
	return new DataView(arr.buffer, arr.byteOffset, arr.byteLength)
}
var isLE = /* @__PURE__ */ (() => new Uint8Array(new Uint32Array([287454020]).buffer)[0] === 68)()
function utf8ToBytes(str) {
	if (typeof str !== 'string') throw new Error('string expected')
	return new Uint8Array(new TextEncoder().encode(str))
}
function toBytes(data) {
	if (typeof data === 'string') data = utf8ToBytes(data)
	else if (isBytes(data)) data = copyBytes(data)
	else throw new Error('Uint8Array expected, got ' + typeof data)
	return data
}
function checkOpts(defaults, opts) {
	if (opts == null || typeof opts !== 'object') throw new Error('options must be defined')
	const merged = Object.assign(defaults, opts)
	return merged
}
function equalBytes(a, b) {
	if (a.length !== b.length) return false
	let diff = 0
	for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
	return diff === 0
}
var wrapCipher = (params, constructor) => {
	function wrappedCipher(key, ...args) {
		abytes(key)
		if (!isLE) throw new Error('Non little-endian hardware is not yet supported')
		if (params.nonceLength !== undefined) {
			const nonce = args[0]
			if (!nonce) throw new Error('nonce / iv required')
			if (params.varSizeNonce) abytes(nonce)
			else abytes(nonce, params.nonceLength)
		}
		const tagl = params.tagLength
		if (tagl && args[1] !== undefined) {
			abytes(args[1])
		}
		const cipher = constructor(key, ...args)
		const checkOutput = (fnLength, output) => {
			if (output !== undefined) {
				if (fnLength !== 2) throw new Error('cipher output not supported')
				abytes(output)
			}
		}
		let called = false
		const wrCipher = {
			encrypt(data, output) {
				if (called) throw new Error('cannot encrypt() twice with same key + nonce')
				called = true
				abytes(data)
				checkOutput(cipher.encrypt.length, output)
				return cipher.encrypt(data, output)
			},
			decrypt(data, output) {
				abytes(data)
				if (tagl && data.length < tagl)
					throw new Error('invalid ciphertext length: smaller than tagLength=' + tagl)
				checkOutput(cipher.decrypt.length, output)
				return cipher.decrypt(data, output)
			},
		}
		return wrCipher
	}
	Object.assign(wrappedCipher, params)
	return wrappedCipher
}
function getOutput(expectedLength, out, onlyAligned = true) {
	if (out === undefined) return new Uint8Array(expectedLength)
	if (out.length !== expectedLength)
		throw new Error('invalid output length, expected ' + expectedLength + ', got: ' + out.length)
	if (onlyAligned && !isAligned32(out)) throw new Error('invalid output, must be aligned')
	return out
}
function setBigUint64(view, byteOffset, value, isLE2) {
	if (typeof view.setBigUint64 === 'function') return view.setBigUint64(byteOffset, value, isLE2)
	const _32n = BigInt(32)
	const _u32_max = BigInt(4294967295)
	const wh = Number((value >> _32n) & _u32_max)
	const wl = Number(value & _u32_max)
	const h = isLE2 ? 4 : 0
	const l = isLE2 ? 0 : 4
	view.setUint32(byteOffset + h, wh, isLE2)
	view.setUint32(byteOffset + l, wl, isLE2)
}
function u64Lengths(dataLength, aadLength, isLE2) {
	abool(isLE2)
	const num = new Uint8Array(16)
	const view = createView(num)
	setBigUint64(view, 0, BigInt(aadLength), isLE2)
	setBigUint64(view, 8, BigInt(dataLength), isLE2)
	return num
}
function isAligned32(bytes) {
	return bytes.byteOffset % 4 === 0
}
function copyBytes(bytes) {
	return Uint8Array.from(bytes)
}

// @noble/ciphers/esm/_polyval.js
var BLOCK_SIZE = 16
var ZEROS16 = /* @__PURE__ */ new Uint8Array(16)
var ZEROS32 = u32(ZEROS16)
var POLY = 225
var mul2 = (s0, s1, s2, s3) => {
	const hiBit = s3 & 1
	return {
		s3: (s2 << 31) | (s3 >>> 1),
		s2: (s1 << 31) | (s2 >>> 1),
		s1: (s0 << 31) | (s1 >>> 1),
		s0: (s0 >>> 1) ^ ((POLY << 24) & -(hiBit & 1)),
	}
}
var swapLE = (n) =>
	(((n >>> 0) & 255) << 24) |
	(((n >>> 8) & 255) << 16) |
	(((n >>> 16) & 255) << 8) |
	((n >>> 24) & 255) |
	0
function _toGHASHKey(k) {
	k.reverse()
	const hiBit = k[15] & 1
	let carry = 0
	for (let i = 0; i < k.length; i++) {
		const t = k[i]
		k[i] = (t >>> 1) | carry
		carry = (t & 1) << 7
	}
	k[0] ^= -hiBit & 225
	return k
}
var estimateWindow = (bytes) => {
	if (bytes > 64 * 1024) return 8
	if (bytes > 1024) return 4
	return 2
}

class GHASH {
	constructor(key, expectedLength) {
		this.blockLen = BLOCK_SIZE
		this.outputLen = BLOCK_SIZE
		this.s0 = 0
		this.s1 = 0
		this.s2 = 0
		this.s3 = 0
		this.finished = false
		key = toBytes(key)
		abytes(key, 16)
		const kView = createView(key)
		let k0 = kView.getUint32(0, false)
		let k1 = kView.getUint32(4, false)
		let k2 = kView.getUint32(8, false)
		let k3 = kView.getUint32(12, false)
		const doubles = []
		for (let i = 0; i < 128; i++) {
			doubles.push({ s0: swapLE(k0), s1: swapLE(k1), s2: swapLE(k2), s3: swapLE(k3) })
			;({ s0: k0, s1: k1, s2: k2, s3: k3 } = mul2(k0, k1, k2, k3))
		}
		const W = estimateWindow(expectedLength || 1024)
		if (![1, 2, 4, 8].includes(W)) throw new Error('ghash: invalid window size, expected 2, 4 or 8')
		this.W = W
		const bits = 128
		const windows = bits / W
		const windowSize = (this.windowSize = 2 ** W)
		const items = []
		for (let w = 0; w < windows; w++) {
			for (let byte = 0; byte < windowSize; byte++) {
				let s0 = 0,
					s1 = 0,
					s2 = 0,
					s3 = 0
				for (let j = 0; j < W; j++) {
					const bit = (byte >>> (W - j - 1)) & 1
					if (!bit) continue
					const { s0: d0, s1: d1, s2: d2, s3: d3 } = doubles[W * w + j]
					;((s0 ^= d0), (s1 ^= d1), (s2 ^= d2), (s3 ^= d3))
				}
				items.push({ s0, s1, s2, s3 })
			}
		}
		this.t = items
	}
	_updateBlock(s0, s1, s2, s3) {
		;((s0 ^= this.s0), (s1 ^= this.s1), (s2 ^= this.s2), (s3 ^= this.s3))
		const { W, t, windowSize } = this
		let o0 = 0,
			o1 = 0,
			o2 = 0,
			o3 = 0
		const mask = (1 << W) - 1
		let w = 0
		for (const num of [s0, s1, s2, s3]) {
			for (let bytePos = 0; bytePos < 4; bytePos++) {
				const byte = (num >>> (8 * bytePos)) & 255
				for (let bitPos = 8 / W - 1; bitPos >= 0; bitPos--) {
					const bit = (byte >>> (W * bitPos)) & mask
					const { s0: e0, s1: e1, s2: e2, s3: e3 } = t[w * windowSize + bit]
					;((o0 ^= e0), (o1 ^= e1), (o2 ^= e2), (o3 ^= e3))
					w += 1
				}
			}
		}
		this.s0 = o0
		this.s1 = o1
		this.s2 = o2
		this.s3 = o3
	}
	update(data) {
		aexists(this)
		data = toBytes(data)
		abytes(data)
		const b32 = u32(data)
		const blocks = Math.floor(data.length / BLOCK_SIZE)
		const left = data.length % BLOCK_SIZE
		for (let i = 0; i < blocks; i++) {
			this._updateBlock(b32[i * 4 + 0], b32[i * 4 + 1], b32[i * 4 + 2], b32[i * 4 + 3])
		}
		if (left) {
			ZEROS16.set(data.subarray(blocks * BLOCK_SIZE))
			this._updateBlock(ZEROS32[0], ZEROS32[1], ZEROS32[2], ZEROS32[3])
			clean(ZEROS32)
		}
		return this
	}
	destroy() {
		const { t } = this
		for (const elm of t) {
			;((elm.s0 = 0), (elm.s1 = 0), (elm.s2 = 0), (elm.s3 = 0))
		}
	}
	digestInto(out) {
		aexists(this)
		aoutput(out, this)
		this.finished = true
		const { s0, s1, s2, s3 } = this
		const o32 = u32(out)
		o32[0] = s0
		o32[1] = s1
		o32[2] = s2
		o32[3] = s3
		return out
	}
	digest() {
		const res = new Uint8Array(BLOCK_SIZE)
		this.digestInto(res)
		this.destroy()
		return res
	}
}

class Polyval extends GHASH {
	constructor(key, expectedLength) {
		key = toBytes(key)
		abytes(key)
		const ghKey = _toGHASHKey(copyBytes(key))
		super(ghKey, expectedLength)
		clean(ghKey)
	}
	update(data) {
		data = toBytes(data)
		aexists(this)
		const b32 = u32(data)
		const left = data.length % BLOCK_SIZE
		const blocks = Math.floor(data.length / BLOCK_SIZE)
		for (let i = 0; i < blocks; i++) {
			this._updateBlock(
				swapLE(b32[i * 4 + 3]),
				swapLE(b32[i * 4 + 2]),
				swapLE(b32[i * 4 + 1]),
				swapLE(b32[i * 4 + 0]),
			)
		}
		if (left) {
			ZEROS16.set(data.subarray(blocks * BLOCK_SIZE))
			this._updateBlock(
				swapLE(ZEROS32[3]),
				swapLE(ZEROS32[2]),
				swapLE(ZEROS32[1]),
				swapLE(ZEROS32[0]),
			)
			clean(ZEROS32)
		}
		return this
	}
	digestInto(out) {
		aexists(this)
		aoutput(out, this)
		this.finished = true
		const { s0, s1, s2, s3 } = this
		const o32 = u32(out)
		o32[0] = s0
		o32[1] = s1
		o32[2] = s2
		o32[3] = s3
		return out.reverse()
	}
}
function wrapConstructorWithKey(hashCons) {
	const hashC = (msg, key) => hashCons(key, msg.length).update(toBytes(msg)).digest()
	const tmp = hashCons(new Uint8Array(16), 0)
	hashC.outputLen = tmp.outputLen
	hashC.blockLen = tmp.blockLen
	hashC.create = (key, expectedLength) => hashCons(key, expectedLength)
	return hashC
}
var ghash = wrapConstructorWithKey((key, expectedLength) => new GHASH(key, expectedLength))
var polyval = wrapConstructorWithKey((key, expectedLength) => new Polyval(key, expectedLength))

// @noble/ciphers/esm/aes.js
var BLOCK_SIZE2 = 16
var BLOCK_SIZE32 = 4
var EMPTY_BLOCK = /* @__PURE__ */ new Uint8Array(BLOCK_SIZE2)
var POLY2 = 283
function mul22(n) {
	return (n << 1) ^ (POLY2 & -(n >> 7))
}
function mul(a, b) {
	let res = 0
	for (; b > 0; b >>= 1) {
		res ^= a & -(b & 1)
		a = mul22(a)
	}
	return res
}
var sbox = /* @__PURE__ */ (() => {
	const t = new Uint8Array(256)
	for (let i = 0, x = 1; i < 256; i++, x ^= mul22(x)) t[i] = x
	const box = new Uint8Array(256)
	box[0] = 99
	for (let i = 0; i < 255; i++) {
		let x = t[255 - i]
		x |= x << 8
		box[t[i]] = (x ^ (x >> 4) ^ (x >> 5) ^ (x >> 6) ^ (x >> 7) ^ 99) & 255
	}
	clean(t)
	return box
})()
var rotr32_8 = (n) => (n << 24) | (n >>> 8)
var rotl32_8 = (n) => (n << 8) | (n >>> 24)
function genTtable(sbox2, fn) {
	if (sbox2.length !== 256) throw new Error('Wrong sbox length')
	const T0 = new Uint32Array(256).map((_, j) => fn(sbox2[j]))
	const T1 = T0.map(rotl32_8)
	const T2 = T1.map(rotl32_8)
	const T3 = T2.map(rotl32_8)
	const T01 = new Uint32Array(256 * 256)
	const T23 = new Uint32Array(256 * 256)
	const sbox22 = new Uint16Array(256 * 256)
	for (let i = 0; i < 256; i++) {
		for (let j = 0; j < 256; j++) {
			const idx = i * 256 + j
			T01[idx] = T0[i] ^ T1[j]
			T23[idx] = T2[i] ^ T3[j]
			sbox22[idx] = (sbox2[i] << 8) | sbox2[j]
		}
	}
	return { sbox: sbox2, sbox2: sbox22, T0, T1, T2, T3, T01, T23 }
}
var tableEncoding = /* @__PURE__ */ genTtable(
	sbox,
	(s) => (mul(s, 3) << 24) | (s << 16) | (s << 8) | mul(s, 2),
)
var xPowers = /* @__PURE__ */ (() => {
	const p = new Uint8Array(16)
	for (let i = 0, x = 1; i < 16; i++, x = mul22(x)) p[i] = x
	return p
})()
function expandKeyLE(key) {
	abytes(key)
	const len = key.length
	if (![16, 24, 32].includes(len))
		throw new Error('aes: invalid key size, should be 16, 24 or 32, got ' + len)
	const { sbox2 } = tableEncoding
	const toClean = []
	if (!isAligned32(key)) toClean.push((key = copyBytes(key)))
	const k32 = u32(key)
	const Nk = k32.length
	const subByte = (n) => applySbox(sbox2, n, n, n, n)
	const xk = new Uint32Array(len + 28)
	xk.set(k32)
	for (let i = Nk; i < xk.length; i++) {
		let t = xk[i - 1]
		if (i % Nk === 0) t = subByte(rotr32_8(t)) ^ xPowers[i / Nk - 1]
		else if (Nk > 6 && i % Nk === 4) t = subByte(t)
		xk[i] = xk[i - Nk] ^ t
	}
	clean(...toClean)
	return xk
}
function apply0123(T01, T23, s0, s1, s2, s3) {
	return (
		T01[((s0 << 8) & 65280) | ((s1 >>> 8) & 255)] ^ T23[((s2 >>> 8) & 65280) | ((s3 >>> 24) & 255)]
	)
}
function applySbox(sbox2, s0, s1, s2, s3) {
	return (
		sbox2[(s0 & 255) | (s1 & 65280)] | (sbox2[((s2 >>> 16) & 255) | ((s3 >>> 16) & 65280)] << 16)
	)
}
function encrypt(xk, s0, s1, s2, s3) {
	const { sbox2, T01, T23 } = tableEncoding
	let k = 0
	;((s0 ^= xk[k++]), (s1 ^= xk[k++]), (s2 ^= xk[k++]), (s3 ^= xk[k++]))
	const rounds = xk.length / 4 - 2
	for (let i = 0; i < rounds; i++) {
		const t02 = xk[k++] ^ apply0123(T01, T23, s0, s1, s2, s3)
		const t12 = xk[k++] ^ apply0123(T01, T23, s1, s2, s3, s0)
		const t22 = xk[k++] ^ apply0123(T01, T23, s2, s3, s0, s1)
		const t32 = xk[k++] ^ apply0123(T01, T23, s3, s0, s1, s2)
		;((s0 = t02), (s1 = t12), (s2 = t22), (s3 = t32))
	}
	const t0 = xk[k++] ^ applySbox(sbox2, s0, s1, s2, s3)
	const t1 = xk[k++] ^ applySbox(sbox2, s1, s2, s3, s0)
	const t2 = xk[k++] ^ applySbox(sbox2, s2, s3, s0, s1)
	const t3 = xk[k++] ^ applySbox(sbox2, s3, s0, s1, s2)
	return { s0: t0, s1: t1, s2: t2, s3: t3 }
}
function ctr32(xk, isLE2, nonce, src, dst) {
	abytes(nonce, BLOCK_SIZE2)
	abytes(src)
	dst = getOutput(src.length, dst)
	const ctr = nonce
	const c32 = u32(ctr)
	const view = createView(ctr)
	const src32 = u32(src)
	const dst32 = u32(dst)
	const ctrPos = isLE2 ? 0 : 12
	const srcLen = src.length
	let ctrNum = view.getUint32(ctrPos, isLE2)
	let { s0, s1, s2, s3 } = encrypt(xk, c32[0], c32[1], c32[2], c32[3])
	for (let i = 0; i + 4 <= src32.length; i += 4) {
		dst32[i + 0] = src32[i + 0] ^ s0
		dst32[i + 1] = src32[i + 1] ^ s1
		dst32[i + 2] = src32[i + 2] ^ s2
		dst32[i + 3] = src32[i + 3] ^ s3
		ctrNum = (ctrNum + 1) >>> 0
		view.setUint32(ctrPos, ctrNum, isLE2)
		;({ s0, s1, s2, s3 } = encrypt(xk, c32[0], c32[1], c32[2], c32[3]))
	}
	const start = BLOCK_SIZE2 * Math.floor(src32.length / BLOCK_SIZE32)
	if (start < srcLen) {
		const b32 = new Uint32Array([s0, s1, s2, s3])
		const buf = u8(b32)
		for (let i = start, pos = 0; i < srcLen; i++, pos++) dst[i] = src[i] ^ buf[pos]
		clean(b32)
	}
	return dst
}
function computeTag(fn, isLE2, key, data, AAD) {
	const aadLength = AAD ? AAD.length : 0
	const h = fn.create(key, data.length + aadLength)
	if (AAD) h.update(AAD)
	const num = u64Lengths(8 * data.length, 8 * aadLength, isLE2)
	h.update(data)
	h.update(num)
	const res = h.digest()
	clean(num)
	return res
}
var gcm = /* @__PURE__ */ wrapCipher(
	{ blockSize: 16, nonceLength: 12, tagLength: 16, varSizeNonce: true },
	function aesgcm(key, nonce, AAD) {
		if (nonce.length < 8) throw new Error('aes/gcm: invalid nonce length')
		const tagLength = 16
		function _computeTag(authKey, tagMask, data) {
			const tag = computeTag(ghash, false, authKey, data, AAD)
			for (let i = 0; i < tagMask.length; i++) tag[i] ^= tagMask[i]
			return tag
		}
		function deriveKeys() {
			const xk = expandKeyLE(key)
			const authKey = EMPTY_BLOCK.slice()
			const counter = EMPTY_BLOCK.slice()
			ctr32(xk, false, counter, counter, authKey)
			if (nonce.length === 12) {
				counter.set(nonce)
			} else {
				const nonceLen = EMPTY_BLOCK.slice()
				const view = createView(nonceLen)
				setBigUint64(view, 8, BigInt(nonce.length * 8), false)
				const g = ghash.create(authKey).update(nonce).update(nonceLen)
				g.digestInto(counter)
				g.destroy()
			}
			const tagMask = ctr32(xk, false, counter, EMPTY_BLOCK)
			return { xk, authKey, counter, tagMask }
		}
		return {
			encrypt(plaintext) {
				const { xk, authKey, counter, tagMask } = deriveKeys()
				const out = new Uint8Array(plaintext.length + tagLength)
				const toClean = [xk, authKey, counter, tagMask]
				if (!isAligned32(plaintext)) toClean.push((plaintext = copyBytes(plaintext)))
				ctr32(xk, false, counter, plaintext, out.subarray(0, plaintext.length))
				const tag = _computeTag(authKey, tagMask, out.subarray(0, out.length - tagLength))
				toClean.push(tag)
				out.set(tag, plaintext.length)
				clean(...toClean)
				return out
			},
			decrypt(ciphertext) {
				const { xk, authKey, counter, tagMask } = deriveKeys()
				const toClean = [xk, authKey, tagMask, counter]
				if (!isAligned32(ciphertext)) toClean.push((ciphertext = copyBytes(ciphertext)))
				const data = ciphertext.subarray(0, -tagLength)
				const passedTag = ciphertext.subarray(-tagLength)
				const tag = _computeTag(authKey, tagMask, data)
				toClean.push(tag)
				if (!equalBytes(tag, passedTag)) throw new Error('aes/gcm: invalid ghash tag')
				const out = ctr32(xk, false, counter, data)
				clean(...toClean)
				return out
			},
		}
	},
)

// @noble/ciphers/esm/_arx.js
var _utf8ToBytes = (str) => Uint8Array.from(str.split('').map((c) => c.charCodeAt(0)))
var sigma16 = _utf8ToBytes('expand 16-byte k')
var sigma32 = _utf8ToBytes('expand 32-byte k')
var sigma16_32 = u32(sigma16)
var sigma32_32 = u32(sigma32)
function rotl(a, b) {
	return (a << b) | (a >>> (32 - b))
}
function isAligned322(b) {
	return b.byteOffset % 4 === 0
}
var BLOCK_LEN = 64
var BLOCK_LEN32 = 16
var MAX_COUNTER = 2 ** 32 - 1
var U32_EMPTY = new Uint32Array()
function runCipher(core, sigma, key, nonce, data, output, counter, rounds) {
	const len = data.length
	const block = new Uint8Array(BLOCK_LEN)
	const b32 = u32(block)
	const isAligned = isAligned322(data) && isAligned322(output)
	const d32 = isAligned ? u32(data) : U32_EMPTY
	const o32 = isAligned ? u32(output) : U32_EMPTY
	for (let pos = 0; pos < len; counter++) {
		core(sigma, key, nonce, b32, counter, rounds)
		if (counter >= MAX_COUNTER) throw new Error('arx: counter overflow')
		const take = Math.min(BLOCK_LEN, len - pos)
		if (isAligned && take === BLOCK_LEN) {
			const pos32 = pos / 4
			if (pos % 4 !== 0) throw new Error('arx: invalid block position')
			for (let j = 0, posj; j < BLOCK_LEN32; j++) {
				posj = pos32 + j
				o32[posj] = d32[posj] ^ b32[j]
			}
			pos += BLOCK_LEN
			continue
		}
		for (let j = 0, posj; j < take; j++) {
			posj = pos + j
			output[posj] = data[posj] ^ block[j]
		}
		pos += take
	}
}
function createCipher(core, opts) {
	const { allowShortKeys, extendNonceFn, counterLength, counterRight, rounds } = checkOpts(
		{ allowShortKeys: false, counterLength: 8, counterRight: false, rounds: 20 },
		opts,
	)
	if (typeof core !== 'function') throw new Error('core must be a function')
	anumber(counterLength)
	anumber(rounds)
	abool(counterRight)
	abool(allowShortKeys)
	return (key, nonce, data, output, counter = 0) => {
		abytes(key)
		abytes(nonce)
		abytes(data)
		const len = data.length
		if (output === undefined) output = new Uint8Array(len)
		abytes(output)
		anumber(counter)
		if (counter < 0 || counter >= MAX_COUNTER) throw new Error('arx: counter overflow')
		if (output.length < len)
			throw new Error(`arx: output (${output.length}) is shorter than data (${len})`)
		const toClean = []
		let l = key.length
		let k
		let sigma
		if (l === 32) {
			toClean.push((k = copyBytes(key)))
			sigma = sigma32_32
		} else if (l === 16 && allowShortKeys) {
			k = new Uint8Array(32)
			k.set(key)
			k.set(key, 16)
			sigma = sigma16_32
			toClean.push(k)
		} else {
			throw new Error(`arx: invalid 32-byte key, got length=${l}`)
		}
		if (!isAligned322(nonce)) toClean.push((nonce = copyBytes(nonce)))
		const k32 = u32(k)
		if (extendNonceFn) {
			if (nonce.length !== 24) throw new Error(`arx: extended nonce must be 24 bytes`)
			extendNonceFn(sigma, k32, u32(nonce.subarray(0, 16)), k32)
			nonce = nonce.subarray(16)
		}
		const nonceNcLen = 16 - counterLength
		if (nonceNcLen !== nonce.length) throw new Error(`arx: nonce must be ${nonceNcLen} or 16 bytes`)
		if (nonceNcLen !== 12) {
			const nc = new Uint8Array(12)
			nc.set(nonce, counterRight ? 0 : 12 - nonce.length)
			nonce = nc
			toClean.push(nonce)
		}
		const n32 = u32(nonce)
		runCipher(core, sigma, k32, n32, data, output, counter, rounds)
		clean(...toClean)
		return output
	}
}

// @noble/ciphers/esm/_poly1305.js
var u8to16 = (a, i) => (a[i++] & 255) | ((a[i++] & 255) << 8)

class Poly1305 {
	constructor(key) {
		this.blockLen = 16
		this.outputLen = 16
		this.buffer = new Uint8Array(16)
		this.r = new Uint16Array(10)
		this.h = new Uint16Array(10)
		this.pad = new Uint16Array(8)
		this.pos = 0
		this.finished = false
		key = toBytes(key)
		abytes(key, 32)
		const t0 = u8to16(key, 0)
		const t1 = u8to16(key, 2)
		const t2 = u8to16(key, 4)
		const t3 = u8to16(key, 6)
		const t4 = u8to16(key, 8)
		const t5 = u8to16(key, 10)
		const t6 = u8to16(key, 12)
		const t7 = u8to16(key, 14)
		this.r[0] = t0 & 8191
		this.r[1] = ((t0 >>> 13) | (t1 << 3)) & 8191
		this.r[2] = ((t1 >>> 10) | (t2 << 6)) & 7939
		this.r[3] = ((t2 >>> 7) | (t3 << 9)) & 8191
		this.r[4] = ((t3 >>> 4) | (t4 << 12)) & 255
		this.r[5] = (t4 >>> 1) & 8190
		this.r[6] = ((t4 >>> 14) | (t5 << 2)) & 8191
		this.r[7] = ((t5 >>> 11) | (t6 << 5)) & 8065
		this.r[8] = ((t6 >>> 8) | (t7 << 8)) & 8191
		this.r[9] = (t7 >>> 5) & 127
		for (let i = 0; i < 8; i++) this.pad[i] = u8to16(key, 16 + 2 * i)
	}
	process(data, offset, isLast = false) {
		const hibit = isLast ? 0 : 1 << 11
		const { h, r } = this
		const r0 = r[0]
		const r1 = r[1]
		const r2 = r[2]
		const r3 = r[3]
		const r4 = r[4]
		const r5 = r[5]
		const r6 = r[6]
		const r7 = r[7]
		const r8 = r[8]
		const r9 = r[9]
		const t0 = u8to16(data, offset + 0)
		const t1 = u8to16(data, offset + 2)
		const t2 = u8to16(data, offset + 4)
		const t3 = u8to16(data, offset + 6)
		const t4 = u8to16(data, offset + 8)
		const t5 = u8to16(data, offset + 10)
		const t6 = u8to16(data, offset + 12)
		const t7 = u8to16(data, offset + 14)
		let h0 = h[0] + (t0 & 8191)
		let h1 = h[1] + (((t0 >>> 13) | (t1 << 3)) & 8191)
		let h2 = h[2] + (((t1 >>> 10) | (t2 << 6)) & 8191)
		let h3 = h[3] + (((t2 >>> 7) | (t3 << 9)) & 8191)
		let h4 = h[4] + (((t3 >>> 4) | (t4 << 12)) & 8191)
		let h5 = h[5] + ((t4 >>> 1) & 8191)
		let h6 = h[6] + (((t4 >>> 14) | (t5 << 2)) & 8191)
		let h7 = h[7] + (((t5 >>> 11) | (t6 << 5)) & 8191)
		let h8 = h[8] + (((t6 >>> 8) | (t7 << 8)) & 8191)
		let h9 = h[9] + ((t7 >>> 5) | hibit)
		let c = 0
		let d0 = c + h0 * r0 + h1 * (5 * r9) + h2 * (5 * r8) + h3 * (5 * r7) + h4 * (5 * r6)
		c = d0 >>> 13
		d0 &= 8191
		d0 += h5 * (5 * r5) + h6 * (5 * r4) + h7 * (5 * r3) + h8 * (5 * r2) + h9 * (5 * r1)
		c += d0 >>> 13
		d0 &= 8191
		let d1 = c + h0 * r1 + h1 * r0 + h2 * (5 * r9) + h3 * (5 * r8) + h4 * (5 * r7)
		c = d1 >>> 13
		d1 &= 8191
		d1 += h5 * (5 * r6) + h6 * (5 * r5) + h7 * (5 * r4) + h8 * (5 * r3) + h9 * (5 * r2)
		c += d1 >>> 13
		d1 &= 8191
		let d2 = c + h0 * r2 + h1 * r1 + h2 * r0 + h3 * (5 * r9) + h4 * (5 * r8)
		c = d2 >>> 13
		d2 &= 8191
		d2 += h5 * (5 * r7) + h6 * (5 * r6) + h7 * (5 * r5) + h8 * (5 * r4) + h9 * (5 * r3)
		c += d2 >>> 13
		d2 &= 8191
		let d3 = c + h0 * r3 + h1 * r2 + h2 * r1 + h3 * r0 + h4 * (5 * r9)
		c = d3 >>> 13
		d3 &= 8191
		d3 += h5 * (5 * r8) + h6 * (5 * r7) + h7 * (5 * r6) + h8 * (5 * r5) + h9 * (5 * r4)
		c += d3 >>> 13
		d3 &= 8191
		let d4 = c + h0 * r4 + h1 * r3 + h2 * r2 + h3 * r1 + h4 * r0
		c = d4 >>> 13
		d4 &= 8191
		d4 += h5 * (5 * r9) + h6 * (5 * r8) + h7 * (5 * r7) + h8 * (5 * r6) + h9 * (5 * r5)
		c += d4 >>> 13
		d4 &= 8191
		let d5 = c + h0 * r5 + h1 * r4 + h2 * r3 + h3 * r2 + h4 * r1
		c = d5 >>> 13
		d5 &= 8191
		d5 += h5 * r0 + h6 * (5 * r9) + h7 * (5 * r8) + h8 * (5 * r7) + h9 * (5 * r6)
		c += d5 >>> 13
		d5 &= 8191
		let d6 = c + h0 * r6 + h1 * r5 + h2 * r4 + h3 * r3 + h4 * r2
		c = d6 >>> 13
		d6 &= 8191
		d6 += h5 * r1 + h6 * r0 + h7 * (5 * r9) + h8 * (5 * r8) + h9 * (5 * r7)
		c += d6 >>> 13
		d6 &= 8191
		let d7 = c + h0 * r7 + h1 * r6 + h2 * r5 + h3 * r4 + h4 * r3
		c = d7 >>> 13
		d7 &= 8191
		d7 += h5 * r2 + h6 * r1 + h7 * r0 + h8 * (5 * r9) + h9 * (5 * r8)
		c += d7 >>> 13
		d7 &= 8191
		let d8 = c + h0 * r8 + h1 * r7 + h2 * r6 + h3 * r5 + h4 * r4
		c = d8 >>> 13
		d8 &= 8191
		d8 += h5 * r3 + h6 * r2 + h7 * r1 + h8 * r0 + h9 * (5 * r9)
		c += d8 >>> 13
		d8 &= 8191
		let d9 = c + h0 * r9 + h1 * r8 + h2 * r7 + h3 * r6 + h4 * r5
		c = d9 >>> 13
		d9 &= 8191
		d9 += h5 * r4 + h6 * r3 + h7 * r2 + h8 * r1 + h9 * r0
		c += d9 >>> 13
		d9 &= 8191
		c = ((c << 2) + c) | 0
		c = (c + d0) | 0
		d0 = c & 8191
		c = c >>> 13
		d1 += c
		h[0] = d0
		h[1] = d1
		h[2] = d2
		h[3] = d3
		h[4] = d4
		h[5] = d5
		h[6] = d6
		h[7] = d7
		h[8] = d8
		h[9] = d9
	}
	finalize() {
		const { h, pad } = this
		const g = new Uint16Array(10)
		let c = h[1] >>> 13
		h[1] &= 8191
		for (let i = 2; i < 10; i++) {
			h[i] += c
			c = h[i] >>> 13
			h[i] &= 8191
		}
		h[0] += c * 5
		c = h[0] >>> 13
		h[0] &= 8191
		h[1] += c
		c = h[1] >>> 13
		h[1] &= 8191
		h[2] += c
		g[0] = h[0] + 5
		c = g[0] >>> 13
		g[0] &= 8191
		for (let i = 1; i < 10; i++) {
			g[i] = h[i] + c
			c = g[i] >>> 13
			g[i] &= 8191
		}
		g[9] -= 1 << 13
		let mask = (c ^ 1) - 1
		for (let i = 0; i < 10; i++) g[i] &= mask
		mask = ~mask
		for (let i = 0; i < 10; i++) h[i] = (h[i] & mask) | g[i]
		h[0] = (h[0] | (h[1] << 13)) & 65535
		h[1] = ((h[1] >>> 3) | (h[2] << 10)) & 65535
		h[2] = ((h[2] >>> 6) | (h[3] << 7)) & 65535
		h[3] = ((h[3] >>> 9) | (h[4] << 4)) & 65535
		h[4] = ((h[4] >>> 12) | (h[5] << 1) | (h[6] << 14)) & 65535
		h[5] = ((h[6] >>> 2) | (h[7] << 11)) & 65535
		h[6] = ((h[7] >>> 5) | (h[8] << 8)) & 65535
		h[7] = ((h[8] >>> 8) | (h[9] << 5)) & 65535
		let f = h[0] + pad[0]
		h[0] = f & 65535
		for (let i = 1; i < 8; i++) {
			f = (((h[i] + pad[i]) | 0) + (f >>> 16)) | 0
			h[i] = f & 65535
		}
		clean(g)
	}
	update(data) {
		aexists(this)
		data = toBytes(data)
		abytes(data)
		const { buffer, blockLen } = this
		const len = data.length
		for (let pos = 0; pos < len; ) {
			const take = Math.min(blockLen - this.pos, len - pos)
			if (take === blockLen) {
				for (; blockLen <= len - pos; pos += blockLen) this.process(data, pos)
				continue
			}
			buffer.set(data.subarray(pos, pos + take), this.pos)
			this.pos += take
			pos += take
			if (this.pos === blockLen) {
				this.process(buffer, 0, false)
				this.pos = 0
			}
		}
		return this
	}
	destroy() {
		clean(this.h, this.r, this.buffer, this.pad)
	}
	digestInto(out) {
		aexists(this)
		aoutput(out, this)
		this.finished = true
		const { buffer, h } = this
		let { pos } = this
		if (pos) {
			buffer[pos++] = 1
			for (; pos < 16; pos++) buffer[pos] = 0
			this.process(buffer, 0, true)
		}
		this.finalize()
		let opos = 0
		for (let i = 0; i < 8; i++) {
			out[opos++] = h[i] >>> 0
			out[opos++] = h[i] >>> 8
		}
		return out
	}
	digest() {
		const { buffer, outputLen } = this
		this.digestInto(buffer)
		const res = buffer.slice(0, outputLen)
		this.destroy()
		return res
	}
}
function wrapConstructorWithKey2(hashCons) {
	const hashC = (msg, key) => hashCons(key).update(toBytes(msg)).digest()
	const tmp = hashCons(new Uint8Array(32))
	hashC.outputLen = tmp.outputLen
	hashC.blockLen = tmp.blockLen
	hashC.create = (key) => hashCons(key)
	return hashC
}
var poly1305 = wrapConstructorWithKey2((key) => new Poly1305(key))

// @noble/ciphers/esm/chacha.js
function chachaCore(s, k, n, out, cnt, rounds = 20) {
	let y00 = s[0],
		y01 = s[1],
		y02 = s[2],
		y03 = s[3],
		y04 = k[0],
		y05 = k[1],
		y06 = k[2],
		y07 = k[3],
		y08 = k[4],
		y09 = k[5],
		y10 = k[6],
		y11 = k[7],
		y12 = cnt,
		y13 = n[0],
		y14 = n[1],
		y15 = n[2]
	let x00 = y00,
		x01 = y01,
		x02 = y02,
		x03 = y03,
		x04 = y04,
		x05 = y05,
		x06 = y06,
		x07 = y07,
		x08 = y08,
		x09 = y09,
		x10 = y10,
		x11 = y11,
		x12 = y12,
		x13 = y13,
		x14 = y14,
		x15 = y15
	for (let r = 0; r < rounds; r += 2) {
		x00 = (x00 + x04) | 0
		x12 = rotl(x12 ^ x00, 16)
		x08 = (x08 + x12) | 0
		x04 = rotl(x04 ^ x08, 12)
		x00 = (x00 + x04) | 0
		x12 = rotl(x12 ^ x00, 8)
		x08 = (x08 + x12) | 0
		x04 = rotl(x04 ^ x08, 7)
		x01 = (x01 + x05) | 0
		x13 = rotl(x13 ^ x01, 16)
		x09 = (x09 + x13) | 0
		x05 = rotl(x05 ^ x09, 12)
		x01 = (x01 + x05) | 0
		x13 = rotl(x13 ^ x01, 8)
		x09 = (x09 + x13) | 0
		x05 = rotl(x05 ^ x09, 7)
		x02 = (x02 + x06) | 0
		x14 = rotl(x14 ^ x02, 16)
		x10 = (x10 + x14) | 0
		x06 = rotl(x06 ^ x10, 12)
		x02 = (x02 + x06) | 0
		x14 = rotl(x14 ^ x02, 8)
		x10 = (x10 + x14) | 0
		x06 = rotl(x06 ^ x10, 7)
		x03 = (x03 + x07) | 0
		x15 = rotl(x15 ^ x03, 16)
		x11 = (x11 + x15) | 0
		x07 = rotl(x07 ^ x11, 12)
		x03 = (x03 + x07) | 0
		x15 = rotl(x15 ^ x03, 8)
		x11 = (x11 + x15) | 0
		x07 = rotl(x07 ^ x11, 7)
		x00 = (x00 + x05) | 0
		x15 = rotl(x15 ^ x00, 16)
		x10 = (x10 + x15) | 0
		x05 = rotl(x05 ^ x10, 12)
		x00 = (x00 + x05) | 0
		x15 = rotl(x15 ^ x00, 8)
		x10 = (x10 + x15) | 0
		x05 = rotl(x05 ^ x10, 7)
		x01 = (x01 + x06) | 0
		x12 = rotl(x12 ^ x01, 16)
		x11 = (x11 + x12) | 0
		x06 = rotl(x06 ^ x11, 12)
		x01 = (x01 + x06) | 0
		x12 = rotl(x12 ^ x01, 8)
		x11 = (x11 + x12) | 0
		x06 = rotl(x06 ^ x11, 7)
		x02 = (x02 + x07) | 0
		x13 = rotl(x13 ^ x02, 16)
		x08 = (x08 + x13) | 0
		x07 = rotl(x07 ^ x08, 12)
		x02 = (x02 + x07) | 0
		x13 = rotl(x13 ^ x02, 8)
		x08 = (x08 + x13) | 0
		x07 = rotl(x07 ^ x08, 7)
		x03 = (x03 + x04) | 0
		x14 = rotl(x14 ^ x03, 16)
		x09 = (x09 + x14) | 0
		x04 = rotl(x04 ^ x09, 12)
		x03 = (x03 + x04) | 0
		x14 = rotl(x14 ^ x03, 8)
		x09 = (x09 + x14) | 0
		x04 = rotl(x04 ^ x09, 7)
	}
	let oi = 0
	out[oi++] = (y00 + x00) | 0
	out[oi++] = (y01 + x01) | 0
	out[oi++] = (y02 + x02) | 0
	out[oi++] = (y03 + x03) | 0
	out[oi++] = (y04 + x04) | 0
	out[oi++] = (y05 + x05) | 0
	out[oi++] = (y06 + x06) | 0
	out[oi++] = (y07 + x07) | 0
	out[oi++] = (y08 + x08) | 0
	out[oi++] = (y09 + x09) | 0
	out[oi++] = (y10 + x10) | 0
	out[oi++] = (y11 + x11) | 0
	out[oi++] = (y12 + x12) | 0
	out[oi++] = (y13 + x13) | 0
	out[oi++] = (y14 + x14) | 0
	out[oi++] = (y15 + x15) | 0
}
function hchacha(s, k, i, o32) {
	let x00 = s[0],
		x01 = s[1],
		x02 = s[2],
		x03 = s[3],
		x04 = k[0],
		x05 = k[1],
		x06 = k[2],
		x07 = k[3],
		x08 = k[4],
		x09 = k[5],
		x10 = k[6],
		x11 = k[7],
		x12 = i[0],
		x13 = i[1],
		x14 = i[2],
		x15 = i[3]
	for (let r = 0; r < 20; r += 2) {
		x00 = (x00 + x04) | 0
		x12 = rotl(x12 ^ x00, 16)
		x08 = (x08 + x12) | 0
		x04 = rotl(x04 ^ x08, 12)
		x00 = (x00 + x04) | 0
		x12 = rotl(x12 ^ x00, 8)
		x08 = (x08 + x12) | 0
		x04 = rotl(x04 ^ x08, 7)
		x01 = (x01 + x05) | 0
		x13 = rotl(x13 ^ x01, 16)
		x09 = (x09 + x13) | 0
		x05 = rotl(x05 ^ x09, 12)
		x01 = (x01 + x05) | 0
		x13 = rotl(x13 ^ x01, 8)
		x09 = (x09 + x13) | 0
		x05 = rotl(x05 ^ x09, 7)
		x02 = (x02 + x06) | 0
		x14 = rotl(x14 ^ x02, 16)
		x10 = (x10 + x14) | 0
		x06 = rotl(x06 ^ x10, 12)
		x02 = (x02 + x06) | 0
		x14 = rotl(x14 ^ x02, 8)
		x10 = (x10 + x14) | 0
		x06 = rotl(x06 ^ x10, 7)
		x03 = (x03 + x07) | 0
		x15 = rotl(x15 ^ x03, 16)
		x11 = (x11 + x15) | 0
		x07 = rotl(x07 ^ x11, 12)
		x03 = (x03 + x07) | 0
		x15 = rotl(x15 ^ x03, 8)
		x11 = (x11 + x15) | 0
		x07 = rotl(x07 ^ x11, 7)
		x00 = (x00 + x05) | 0
		x15 = rotl(x15 ^ x00, 16)
		x10 = (x10 + x15) | 0
		x05 = rotl(x05 ^ x10, 12)
		x00 = (x00 + x05) | 0
		x15 = rotl(x15 ^ x00, 8)
		x10 = (x10 + x15) | 0
		x05 = rotl(x05 ^ x10, 7)
		x01 = (x01 + x06) | 0
		x12 = rotl(x12 ^ x01, 16)
		x11 = (x11 + x12) | 0
		x06 = rotl(x06 ^ x11, 12)
		x01 = (x01 + x06) | 0
		x12 = rotl(x12 ^ x01, 8)
		x11 = (x11 + x12) | 0
		x06 = rotl(x06 ^ x11, 7)
		x02 = (x02 + x07) | 0
		x13 = rotl(x13 ^ x02, 16)
		x08 = (x08 + x13) | 0
		x07 = rotl(x07 ^ x08, 12)
		x02 = (x02 + x07) | 0
		x13 = rotl(x13 ^ x02, 8)
		x08 = (x08 + x13) | 0
		x07 = rotl(x07 ^ x08, 7)
		x03 = (x03 + x04) | 0
		x14 = rotl(x14 ^ x03, 16)
		x09 = (x09 + x14) | 0
		x04 = rotl(x04 ^ x09, 12)
		x03 = (x03 + x04) | 0
		x14 = rotl(x14 ^ x03, 8)
		x09 = (x09 + x14) | 0
		x04 = rotl(x04 ^ x09, 7)
	}
	let oi = 0
	o32[oi++] = x00
	o32[oi++] = x01
	o32[oi++] = x02
	o32[oi++] = x03
	o32[oi++] = x12
	o32[oi++] = x13
	o32[oi++] = x14
	o32[oi++] = x15
}
var chacha20 = /* @__PURE__ */ createCipher(chachaCore, {
	counterRight: false,
	counterLength: 4,
	allowShortKeys: false,
})
var xchacha20 = /* @__PURE__ */ createCipher(chachaCore, {
	counterRight: false,
	counterLength: 8,
	extendNonceFn: hchacha,
	allowShortKeys: false,
})
var ZEROS162 = /* @__PURE__ */ new Uint8Array(16)
var updatePadded = (h, msg) => {
	h.update(msg)
	const left = msg.length % 16
	if (left) h.update(ZEROS162.subarray(left))
}
var ZEROS322 = /* @__PURE__ */ new Uint8Array(32)
function computeTag2(fn, key, nonce, data, AAD) {
	const authKey = fn(key, nonce, ZEROS322)
	const h = poly1305.create(authKey)
	if (AAD) updatePadded(h, AAD)
	updatePadded(h, data)
	const num = u64Lengths(data.length, AAD ? AAD.length : 0, true)
	h.update(num)
	const res = h.digest()
	clean(authKey, num)
	return res
}
var _poly1305_aead = (xorStream) => (key, nonce, AAD) => {
	const tagLength = 16
	return {
		encrypt(plaintext, output) {
			const plength = plaintext.length
			output = getOutput(plength + tagLength, output, false)
			output.set(plaintext)
			const oPlain = output.subarray(0, -tagLength)
			xorStream(key, nonce, oPlain, oPlain, 1)
			const tag = computeTag2(xorStream, key, nonce, oPlain, AAD)
			output.set(tag, plength)
			clean(tag)
			return output
		},
		decrypt(ciphertext, output) {
			output = getOutput(ciphertext.length - tagLength, output, false)
			const data = ciphertext.subarray(0, -tagLength)
			const passedTag = ciphertext.subarray(-tagLength)
			const tag = computeTag2(xorStream, key, nonce, data, AAD)
			if (!equalBytes(passedTag, tag)) throw new Error('invalid tag')
			output.set(ciphertext.subarray(0, -tagLength))
			xorStream(key, nonce, output, output, 1)
			clean(tag)
			return output
		},
	}
}
var chacha20poly1305 = /* @__PURE__ */ wrapCipher(
	{ blockSize: 64, nonceLength: 12, tagLength: 16 },
	_poly1305_aead(chacha20),
)
var xchacha20poly1305 = /* @__PURE__ */ wrapCipher(
	{ blockSize: 64, nonceLength: 24, tagLength: 16 },
	_poly1305_aead(xchacha20),
)

// @noble/hashes/esm/crypto.js
var crypto =
	typeof globalThis === 'object' && 'crypto' in globalThis ? globalThis.crypto : undefined

// @noble/hashes/esm/utils.js
/*! noble-hashes - MIT License (c) 2022 Paul Miller (paulmillr.com) */
function isBytes2(a) {
	return a instanceof Uint8Array || (ArrayBuffer.isView(a) && a.constructor.name === 'Uint8Array')
}
function anumber2(n) {
	if (!Number.isSafeInteger(n) || n < 0) throw new Error('positive integer expected, got ' + n)
}
function abytes2(b, ...lengths) {
	if (!isBytes2(b)) throw new Error('Uint8Array expected')
	if (lengths.length > 0 && !lengths.includes(b.length))
		throw new Error('Uint8Array expected of length ' + lengths + ', got length=' + b.length)
}
function ahash(h) {
	if (typeof h !== 'function' || typeof h.create !== 'function')
		throw new Error('Hash should be wrapped by utils.createHasher')
	anumber2(h.outputLen)
	anumber2(h.blockLen)
}
function aexists2(instance, checkFinished = true) {
	if (instance.destroyed) throw new Error('Hash instance has been destroyed')
	if (checkFinished && instance.finished) throw new Error('Hash#digest() has already been called')
}
function aoutput2(out, instance) {
	abytes2(out)
	const min = instance.outputLen
	if (out.length < min) {
		throw new Error('digestInto() expects output buffer of length at least ' + min)
	}
}
function clean2(...arrays) {
	for (let i = 0; i < arrays.length; i++) {
		arrays[i].fill(0)
	}
}
function createView2(arr) {
	return new DataView(arr.buffer, arr.byteOffset, arr.byteLength)
}
function rotr(word, shift) {
	return (word << (32 - shift)) | (word >>> shift)
}
function utf8ToBytes2(str) {
	if (typeof str !== 'string') throw new Error('string expected')
	return new Uint8Array(new TextEncoder().encode(str))
}
function toBytes2(data) {
	if (typeof data === 'string') data = utf8ToBytes2(data)
	abytes2(data)
	return data
}
function concatBytes3(...arrays) {
	let sum = 0
	for (let i = 0; i < arrays.length; i++) {
		const a = arrays[i]
		abytes2(a)
		sum += a.length
	}
	const res = new Uint8Array(sum)
	for (let i = 0, pad = 0; i < arrays.length; i++) {
		const a = arrays[i]
		res.set(a, pad)
		pad += a.length
	}
	return res
}
class Hash2 {}
function createHasher(hashCons) {
	const hashC = (msg) => hashCons().update(toBytes2(msg)).digest()
	const tmp = hashCons()
	hashC.outputLen = tmp.outputLen
	hashC.blockLen = tmp.blockLen
	hashC.create = () => hashCons()
	return hashC
}
function randomBytes(bytesLength = 32) {
	if (crypto && typeof crypto.getRandomValues === 'function') {
		return crypto.getRandomValues(new Uint8Array(bytesLength))
	}
	if (crypto && typeof crypto.randomBytes === 'function') {
		return Uint8Array.from(crypto.randomBytes(bytesLength))
	}
	throw new Error('crypto.getRandomValues must be defined')
}

// @noble/curves/esm/abstract/utils.js
/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
var _0n = /* @__PURE__ */ BigInt(0)
var _1n = /* @__PURE__ */ BigInt(1)
function isBytes3(a) {
	return a instanceof Uint8Array || (ArrayBuffer.isView(a) && a.constructor.name === 'Uint8Array')
}
function abytes3(item) {
	if (!isBytes3(item)) throw new Error('Uint8Array expected')
}
function abool2(title, value) {
	if (typeof value !== 'boolean') throw new Error(title + ' boolean expected, got ' + value)
}
function numberToHexUnpadded(num) {
	const hex = num.toString(16)
	return hex.length & 1 ? '0' + hex : hex
}
function hexToNumber(hex) {
	if (typeof hex !== 'string') throw new Error('hex string expected, got ' + typeof hex)
	return hex === '' ? _0n : BigInt('0x' + hex)
}
var hasHexBuiltin =
	typeof Uint8Array.from([]).toHex === 'function' && typeof Uint8Array.fromHex === 'function'
var hexes = /* @__PURE__ */ Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'))
function bytesToHex(bytes) {
	abytes3(bytes)
	if (hasHexBuiltin) return bytes.toHex()
	let hex = ''
	for (let i = 0; i < bytes.length; i++) {
		hex += hexes[bytes[i]]
	}
	return hex
}
var asciis = { _0: 48, _9: 57, A: 65, F: 70, a: 97, f: 102 }
function asciiToBase16(ch) {
	if (ch >= asciis._0 && ch <= asciis._9) return ch - asciis._0
	if (ch >= asciis.A && ch <= asciis.F) return ch - (asciis.A - 10)
	if (ch >= asciis.a && ch <= asciis.f) return ch - (asciis.a - 10)
	return
}
function hexToBytes(hex) {
	if (typeof hex !== 'string') throw new Error('hex string expected, got ' + typeof hex)
	if (hasHexBuiltin) return Uint8Array.fromHex(hex)
	const hl = hex.length
	const al = hl / 2
	if (hl % 2) throw new Error('hex string expected, got unpadded hex of length ' + hl)
	const array = new Uint8Array(al)
	for (let ai = 0, hi = 0; ai < al; ai++, hi += 2) {
		const n1 = asciiToBase16(hex.charCodeAt(hi))
		const n2 = asciiToBase16(hex.charCodeAt(hi + 1))
		if (n1 === undefined || n2 === undefined) {
			const char = hex[hi] + hex[hi + 1]
			throw new Error('hex string expected, got non-hex character "' + char + '" at index ' + hi)
		}
		array[ai] = n1 * 16 + n2
	}
	return array
}
function bytesToNumberBE(bytes) {
	return hexToNumber(bytesToHex(bytes))
}
function bytesToNumberLE(bytes) {
	abytes3(bytes)
	return hexToNumber(bytesToHex(Uint8Array.from(bytes).reverse()))
}
function numberToBytesBE(n, len) {
	return hexToBytes(n.toString(16).padStart(len * 2, '0'))
}
function numberToBytesLE(n, len) {
	return numberToBytesBE(n, len).reverse()
}
function ensureBytes(title, hex, expectedLength) {
	let res
	if (typeof hex === 'string') {
		try {
			res = hexToBytes(hex)
		} catch (e) {
			throw new Error(title + ' must be hex string or Uint8Array, cause: ' + e)
		}
	} else if (isBytes3(hex)) {
		res = Uint8Array.from(hex)
	} else {
		throw new Error(title + ' must be hex string or Uint8Array')
	}
	const len = res.length
	if (typeof expectedLength === 'number' && len !== expectedLength)
		throw new Error(title + ' of length ' + expectedLength + ' expected, got ' + len)
	return res
}
function concatBytes4(...arrays) {
	let sum = 0
	for (let i = 0; i < arrays.length; i++) {
		const a = arrays[i]
		abytes3(a)
		sum += a.length
	}
	const res = new Uint8Array(sum)
	for (let i = 0, pad = 0; i < arrays.length; i++) {
		const a = arrays[i]
		res.set(a, pad)
		pad += a.length
	}
	return res
}
var isPosBig = (n) => typeof n === 'bigint' && _0n <= n
function inRange(n, min, max) {
	return isPosBig(n) && isPosBig(min) && isPosBig(max) && min <= n && n < max
}
function aInRange(title, n, min, max) {
	if (!inRange(n, min, max))
		throw new Error('expected valid ' + title + ': ' + min + ' <= n < ' + max + ', got ' + n)
}
function bitLen(n) {
	let len
	for (len = 0; n > _0n; n >>= _1n, len += 1);
	return len
}
var bitMask = (n) => (_1n << BigInt(n)) - _1n
var u8n = (len) => new Uint8Array(len)
var u8fr = (arr) => Uint8Array.from(arr)
function createHmacDrbg(hashLen, qByteLen, hmacFn) {
	if (typeof hashLen !== 'number' || hashLen < 2) throw new Error('hashLen must be a number')
	if (typeof qByteLen !== 'number' || qByteLen < 2) throw new Error('qByteLen must be a number')
	if (typeof hmacFn !== 'function') throw new Error('hmacFn must be a function')
	let v = u8n(hashLen)
	let k = u8n(hashLen)
	let i = 0
	const reset = () => {
		v.fill(1)
		k.fill(0)
		i = 0
	}
	const h = (...b) => hmacFn(k, v, ...b)
	const reseed = (seed = u8n(0)) => {
		k = h(u8fr([0]), seed)
		v = h()
		if (seed.length === 0) return
		k = h(u8fr([1]), seed)
		v = h()
	}
	const gen = () => {
		if (i++ >= 1000) throw new Error('drbg: tried 1000 values')
		let len = 0
		const out = []
		while (len < qByteLen) {
			v = h()
			const sl = v.slice()
			out.push(sl)
			len += v.length
		}
		return concatBytes4(...out)
	}
	const genUntil = (seed, pred) => {
		reset()
		reseed(seed)
		let res = undefined
		while (!(res = pred(gen()))) reseed()
		reset()
		return res
	}
	return genUntil
}
var validatorFns = {
	bigint: (val) => typeof val === 'bigint',
	function: (val) => typeof val === 'function',
	boolean: (val) => typeof val === 'boolean',
	string: (val) => typeof val === 'string',
	stringOrUint8Array: (val) => typeof val === 'string' || isBytes3(val),
	isSafeInteger: (val) => Number.isSafeInteger(val),
	array: (val) => Array.isArray(val),
	field: (val, object) => object.Fp.isValid(val),
	hash: (val) => typeof val === 'function' && Number.isSafeInteger(val.outputLen),
}
function validateObject(object, validators, optValidators = {}) {
	const checkField = (fieldName, type, isOptional) => {
		const checkVal = validatorFns[type]
		if (typeof checkVal !== 'function') throw new Error('invalid validator function')
		const val = object[fieldName]
		if (isOptional && val === undefined) return
		if (!checkVal(val, object)) {
			throw new Error(
				'param ' + String(fieldName) + ' is invalid. Expected ' + type + ', got ' + val,
			)
		}
	}
	for (const [fieldName, type] of Object.entries(validators)) checkField(fieldName, type, false)
	for (const [fieldName, type] of Object.entries(optValidators)) checkField(fieldName, type, true)
	return object
}
function memoized(fn) {
	const map = new WeakMap()
	return (arg, ...args) => {
		const val = map.get(arg)
		if (val !== undefined) return val
		const computed = fn(arg, ...args)
		map.set(arg, computed)
		return computed
	}
}

// @noble/curves/esm/abstract/modular.js
/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
var _0n2 = BigInt(0)
var _1n2 = BigInt(1)
var _2n = /* @__PURE__ */ BigInt(2)
var _3n = /* @__PURE__ */ BigInt(3)
var _4n = /* @__PURE__ */ BigInt(4)
var _5n = /* @__PURE__ */ BigInt(5)
var _8n = /* @__PURE__ */ BigInt(8)
function mod(a, b) {
	const result = a % b
	return result >= _0n2 ? result : b + result
}
function pow2(x, power, modulo) {
	let res = x
	while (power-- > _0n2) {
		res *= res
		res %= modulo
	}
	return res
}
function invert(number, modulo) {
	if (number === _0n2) throw new Error('invert: expected non-zero number')
	if (modulo <= _0n2) throw new Error('invert: expected positive modulus, got ' + modulo)
	let a = mod(number, modulo)
	let b = modulo
	let x = _0n2,
		y = _1n2,
		u = _1n2,
		v = _0n2
	while (a !== _0n2) {
		const q = b / a
		const r = b % a
		const m = x - u * q
		const n = y - v * q
		;((b = a), (a = r), (x = u), (y = v), (u = m), (v = n))
	}
	const gcd = b
	if (gcd !== _1n2) throw new Error('invert: does not exist')
	return mod(x, modulo)
}
function sqrt3mod4(Fp, n) {
	const p1div4 = (Fp.ORDER + _1n2) / _4n
	const root = Fp.pow(n, p1div4)
	if (!Fp.eql(Fp.sqr(root), n)) throw new Error('Cannot find square root')
	return root
}
function sqrt5mod8(Fp, n) {
	const p5div8 = (Fp.ORDER - _5n) / _8n
	const n2 = Fp.mul(n, _2n)
	const v = Fp.pow(n2, p5div8)
	const nv = Fp.mul(n, v)
	const i = Fp.mul(Fp.mul(nv, _2n), v)
	const root = Fp.mul(nv, Fp.sub(i, Fp.ONE))
	if (!Fp.eql(Fp.sqr(root), n)) throw new Error('Cannot find square root')
	return root
}
function tonelliShanks(P) {
	if (P < BigInt(3)) throw new Error('sqrt is not defined for small field')
	let Q = P - _1n2
	let S = 0
	while (Q % _2n === _0n2) {
		Q /= _2n
		S++
	}
	let Z = _2n
	const _Fp = Field(P)
	while (FpLegendre(_Fp, Z) === 1) {
		if (Z++ > 1000) throw new Error('Cannot find square root: probably non-prime P')
	}
	if (S === 1) return sqrt3mod4
	let cc = _Fp.pow(Z, Q)
	const Q1div2 = (Q + _1n2) / _2n
	return function tonelliSlow(Fp, n) {
		if (Fp.is0(n)) return n
		if (FpLegendre(Fp, n) !== 1) throw new Error('Cannot find square root')
		let M = S
		let c = Fp.mul(Fp.ONE, cc)
		let t = Fp.pow(n, Q)
		let R = Fp.pow(n, Q1div2)
		while (!Fp.eql(t, Fp.ONE)) {
			if (Fp.is0(t)) return Fp.ZERO
			let i = 1
			let t_tmp = Fp.sqr(t)
			while (!Fp.eql(t_tmp, Fp.ONE)) {
				i++
				t_tmp = Fp.sqr(t_tmp)
				if (i === M) throw new Error('Cannot find square root')
			}
			const exponent = _1n2 << BigInt(M - i - 1)
			const b = Fp.pow(c, exponent)
			M = i
			c = Fp.sqr(b)
			t = Fp.mul(t, c)
			R = Fp.mul(R, b)
		}
		return R
	}
}
function FpSqrt(P) {
	if (P % _4n === _3n) return sqrt3mod4
	if (P % _8n === _5n) return sqrt5mod8
	return tonelliShanks(P)
}
var FIELD_FIELDS = [
	'create',
	'isValid',
	'is0',
	'neg',
	'inv',
	'sqrt',
	'sqr',
	'eql',
	'add',
	'sub',
	'mul',
	'pow',
	'div',
	'addN',
	'subN',
	'mulN',
	'sqrN',
]
function validateField(field) {
	const initial = {
		ORDER: 'bigint',
		MASK: 'bigint',
		BYTES: 'isSafeInteger',
		BITS: 'isSafeInteger',
	}
	const opts = FIELD_FIELDS.reduce((map, val) => {
		map[val] = 'function'
		return map
	}, initial)
	return validateObject(field, opts)
}
function FpPow(Fp, num, power) {
	if (power < _0n2) throw new Error('invalid exponent, negatives unsupported')
	if (power === _0n2) return Fp.ONE
	if (power === _1n2) return num
	let p = Fp.ONE
	let d = num
	while (power > _0n2) {
		if (power & _1n2) p = Fp.mul(p, d)
		d = Fp.sqr(d)
		power >>= _1n2
	}
	return p
}
function FpInvertBatch(Fp, nums, passZero = false) {
	const inverted = new Array(nums.length).fill(passZero ? Fp.ZERO : undefined)
	const multipliedAcc = nums.reduce((acc, num, i) => {
		if (Fp.is0(num)) return acc
		inverted[i] = acc
		return Fp.mul(acc, num)
	}, Fp.ONE)
	const invertedAcc = Fp.inv(multipliedAcc)
	nums.reduceRight((acc, num, i) => {
		if (Fp.is0(num)) return acc
		inverted[i] = Fp.mul(acc, inverted[i])
		return Fp.mul(acc, num)
	}, invertedAcc)
	return inverted
}
function FpLegendre(Fp, n) {
	const p1mod2 = (Fp.ORDER - _1n2) / _2n
	const powered = Fp.pow(n, p1mod2)
	const yes = Fp.eql(powered, Fp.ONE)
	const zero = Fp.eql(powered, Fp.ZERO)
	const no = Fp.eql(powered, Fp.neg(Fp.ONE))
	if (!yes && !zero && !no) throw new Error('invalid Legendre symbol result')
	return yes ? 1 : zero ? 0 : -1
}
function nLength(n, nBitLength) {
	if (nBitLength !== undefined) anumber2(nBitLength)
	const _nBitLength = nBitLength !== undefined ? nBitLength : n.toString(2).length
	const nByteLength = Math.ceil(_nBitLength / 8)
	return { nBitLength: _nBitLength, nByteLength }
}
function Field(ORDER, bitLen2, isLE2 = false, redef = {}) {
	if (ORDER <= _0n2) throw new Error('invalid field: expected ORDER > 0, got ' + ORDER)
	const { nBitLength: BITS, nByteLength: BYTES } = nLength(ORDER, bitLen2)
	if (BYTES > 2048) throw new Error('invalid field: expected ORDER of <= 2048 bytes')
	let sqrtP
	const f = Object.freeze({
		ORDER,
		isLE: isLE2,
		BITS,
		BYTES,
		MASK: bitMask(BITS),
		ZERO: _0n2,
		ONE: _1n2,
		create: (num) => mod(num, ORDER),
		isValid: (num) => {
			if (typeof num !== 'bigint')
				throw new Error('invalid field element: expected bigint, got ' + typeof num)
			return _0n2 <= num && num < ORDER
		},
		is0: (num) => num === _0n2,
		isOdd: (num) => (num & _1n2) === _1n2,
		neg: (num) => mod(-num, ORDER),
		eql: (lhs, rhs) => lhs === rhs,
		sqr: (num) => mod(num * num, ORDER),
		add: (lhs, rhs) => mod(lhs + rhs, ORDER),
		sub: (lhs, rhs) => mod(lhs - rhs, ORDER),
		mul: (lhs, rhs) => mod(lhs * rhs, ORDER),
		pow: (num, power) => FpPow(f, num, power),
		div: (lhs, rhs) => mod(lhs * invert(rhs, ORDER), ORDER),
		sqrN: (num) => num * num,
		addN: (lhs, rhs) => lhs + rhs,
		subN: (lhs, rhs) => lhs - rhs,
		mulN: (lhs, rhs) => lhs * rhs,
		inv: (num) => invert(num, ORDER),
		sqrt:
			redef.sqrt ||
			((n) => {
				if (!sqrtP) sqrtP = FpSqrt(ORDER)
				return sqrtP(f, n)
			}),
		toBytes: (num) => (isLE2 ? numberToBytesLE(num, BYTES) : numberToBytesBE(num, BYTES)),
		fromBytes: (bytes) => {
			if (bytes.length !== BYTES)
				throw new Error('Field.fromBytes: expected ' + BYTES + ' bytes, got ' + bytes.length)
			return isLE2 ? bytesToNumberLE(bytes) : bytesToNumberBE(bytes)
		},
		invertBatch: (lst) => FpInvertBatch(f, lst),
		cmov: (a, b, c) => (c ? b : a),
	})
	return Object.freeze(f)
}
function getFieldBytesLength(fieldOrder) {
	if (typeof fieldOrder !== 'bigint') throw new Error('field order must be bigint')
	const bitLength = fieldOrder.toString(2).length
	return Math.ceil(bitLength / 8)
}
function getMinHashLength(fieldOrder) {
	const length = getFieldBytesLength(fieldOrder)
	return length + Math.ceil(length / 2)
}
function mapHashToField(key, fieldOrder, isLE2 = false) {
	const len = key.length
	const fieldLen = getFieldBytesLength(fieldOrder)
	const minLen = getMinHashLength(fieldOrder)
	if (len < 16 || len < minLen || len > 1024)
		throw new Error('expected ' + minLen + '-1024 bytes of input, got ' + len)
	const num = isLE2 ? bytesToNumberLE(key) : bytesToNumberBE(key)
	const reduced = mod(num, fieldOrder - _1n2) + _1n2
	return isLE2 ? numberToBytesLE(reduced, fieldLen) : numberToBytesBE(reduced, fieldLen)
}

// @noble/hashes/esm/_md.js
function setBigUint642(view, byteOffset, value, isLE2) {
	if (typeof view.setBigUint64 === 'function') return view.setBigUint64(byteOffset, value, isLE2)
	const _32n = BigInt(32)
	const _u32_max = BigInt(4294967295)
	const wh = Number((value >> _32n) & _u32_max)
	const wl = Number(value & _u32_max)
	const h = isLE2 ? 4 : 0
	const l = isLE2 ? 0 : 4
	view.setUint32(byteOffset + h, wh, isLE2)
	view.setUint32(byteOffset + l, wl, isLE2)
}
function Chi(a, b, c) {
	return (a & b) ^ (~a & c)
}
function Maj(a, b, c) {
	return (a & b) ^ (a & c) ^ (b & c)
}

class HashMD extends Hash2 {
	constructor(blockLen, outputLen, padOffset, isLE2) {
		super()
		this.finished = false
		this.length = 0
		this.pos = 0
		this.destroyed = false
		this.blockLen = blockLen
		this.outputLen = outputLen
		this.padOffset = padOffset
		this.isLE = isLE2
		this.buffer = new Uint8Array(blockLen)
		this.view = createView2(this.buffer)
	}
	update(data) {
		aexists2(this)
		data = toBytes2(data)
		abytes2(data)
		const { view, buffer, blockLen } = this
		const len = data.length
		for (let pos = 0; pos < len; ) {
			const take = Math.min(blockLen - this.pos, len - pos)
			if (take === blockLen) {
				const dataView = createView2(data)
				for (; blockLen <= len - pos; pos += blockLen) this.process(dataView, pos)
				continue
			}
			buffer.set(data.subarray(pos, pos + take), this.pos)
			this.pos += take
			pos += take
			if (this.pos === blockLen) {
				this.process(view, 0)
				this.pos = 0
			}
		}
		this.length += data.length
		this.roundClean()
		return this
	}
	digestInto(out) {
		aexists2(this)
		aoutput2(out, this)
		this.finished = true
		const { buffer, view, blockLen, isLE: isLE2 } = this
		let { pos } = this
		buffer[pos++] = 128
		clean2(this.buffer.subarray(pos))
		if (this.padOffset > blockLen - pos) {
			this.process(view, 0)
			pos = 0
		}
		for (let i = pos; i < blockLen; i++) buffer[i] = 0
		setBigUint642(view, blockLen - 8, BigInt(this.length * 8), isLE2)
		this.process(view, 0)
		const oview = createView2(out)
		const len = this.outputLen
		if (len % 4) throw new Error('_sha2: outputLen should be aligned to 32bit')
		const outLen = len / 4
		const state = this.get()
		if (outLen > state.length) throw new Error('_sha2: outputLen bigger than state')
		for (let i = 0; i < outLen; i++) oview.setUint32(4 * i, state[i], isLE2)
	}
	digest() {
		const { buffer, outputLen } = this
		this.digestInto(buffer)
		const res = buffer.slice(0, outputLen)
		this.destroy()
		return res
	}
	_cloneInto(to) {
		to || (to = new this.constructor())
		to.set(...this.get())
		const { blockLen, buffer, length, finished, destroyed, pos } = this
		to.destroyed = destroyed
		to.finished = finished
		to.length = length
		to.pos = pos
		if (length % blockLen) to.buffer.set(buffer)
		return to
	}
	clone() {
		return this._cloneInto()
	}
}
var SHA256_IV = /* @__PURE__ */ Uint32Array.from([
	1779033703, 3144134277, 1013904242, 2773480762, 1359893119, 2600822924, 528734635, 1541459225,
])
var SHA384_IV = /* @__PURE__ */ Uint32Array.from([
	3418070365, 3238371032, 1654270250, 914150663, 2438529370, 812702999, 355462360, 4144912697,
	1731405415, 4290775857, 2394180231, 1750603025, 3675008525, 1694076839, 1203062813, 3204075428,
])
var SHA512_IV = /* @__PURE__ */ Uint32Array.from([
	1779033703, 4089235720, 3144134277, 2227873595, 1013904242, 4271175723, 2773480762, 1595750129,
	1359893119, 2917565137, 2600822924, 725511199, 528734635, 4215389547, 1541459225, 327033209,
])

// @noble/hashes/esm/_u64.js
var U32_MASK64 = /* @__PURE__ */ BigInt(2 ** 32 - 1)
var _32n = /* @__PURE__ */ BigInt(32)
function fromBig(n, le = false) {
	if (le) return { h: Number(n & U32_MASK64), l: Number((n >> _32n) & U32_MASK64) }
	return { h: Number((n >> _32n) & U32_MASK64) | 0, l: Number(n & U32_MASK64) | 0 }
}
function split(lst, le = false) {
	const len = lst.length
	let Ah = new Uint32Array(len)
	let Al = new Uint32Array(len)
	for (let i = 0; i < len; i++) {
		const { h, l } = fromBig(lst[i], le)
		;[Ah[i], Al[i]] = [h, l]
	}
	return [Ah, Al]
}
var shrSH = (h, _l, s) => h >>> s
var shrSL = (h, l, s) => (h << (32 - s)) | (l >>> s)
var rotrSH = (h, l, s) => (h >>> s) | (l << (32 - s))
var rotrSL = (h, l, s) => (h << (32 - s)) | (l >>> s)
var rotrBH = (h, l, s) => (h << (64 - s)) | (l >>> (s - 32))
var rotrBL = (h, l, s) => (h >>> (s - 32)) | (l << (64 - s))
function add(Ah, Al, Bh, Bl) {
	const l = (Al >>> 0) + (Bl >>> 0)
	return { h: (Ah + Bh + ((l / 2 ** 32) | 0)) | 0, l: l | 0 }
}
var add3L = (Al, Bl, Cl) => (Al >>> 0) + (Bl >>> 0) + (Cl >>> 0)
var add3H = (low, Ah, Bh, Ch) => (Ah + Bh + Ch + ((low / 2 ** 32) | 0)) | 0
var add4L = (Al, Bl, Cl, Dl) => (Al >>> 0) + (Bl >>> 0) + (Cl >>> 0) + (Dl >>> 0)
var add4H = (low, Ah, Bh, Ch, Dh) => (Ah + Bh + Ch + Dh + ((low / 2 ** 32) | 0)) | 0
var add5L = (Al, Bl, Cl, Dl, El) => (Al >>> 0) + (Bl >>> 0) + (Cl >>> 0) + (Dl >>> 0) + (El >>> 0)
var add5H = (low, Ah, Bh, Ch, Dh, Eh) => (Ah + Bh + Ch + Dh + Eh + ((low / 2 ** 32) | 0)) | 0

// @noble/hashes/esm/sha2.js
var SHA256_K = /* @__PURE__ */ Uint32Array.from([
	1116352408, 1899447441, 3049323471, 3921009573, 961987163, 1508970993, 2453635748, 2870763221,
	3624381080, 310598401, 607225278, 1426881987, 1925078388, 2162078206, 2614888103, 3248222580,
	3835390401, 4022224774, 264347078, 604807628, 770255983, 1249150122, 1555081692, 1996064986,
	2554220882, 2821834349, 2952996808, 3210313671, 3336571891, 3584528711, 113926993, 338241895,
	666307205, 773529912, 1294757372, 1396182291, 1695183700, 1986661051, 2177026350, 2456956037,
	2730485921, 2820302411, 3259730800, 3345764771, 3516065817, 3600352804, 4094571909, 275423344,
	430227734, 506948616, 659060556, 883997877, 958139571, 1322822218, 1537002063, 1747873779,
	1955562222, 2024104815, 2227730452, 2361852424, 2428436474, 2756734187, 3204031479, 3329325298,
])
var SHA256_W = /* @__PURE__ */ new Uint32Array(64)

class SHA256 extends HashMD {
	constructor(outputLen = 32) {
		super(64, outputLen, 8, false)
		this.A = SHA256_IV[0] | 0
		this.B = SHA256_IV[1] | 0
		this.C = SHA256_IV[2] | 0
		this.D = SHA256_IV[3] | 0
		this.E = SHA256_IV[4] | 0
		this.F = SHA256_IV[5] | 0
		this.G = SHA256_IV[6] | 0
		this.H = SHA256_IV[7] | 0
	}
	get() {
		const { A, B, C, D, E, F, G, H } = this
		return [A, B, C, D, E, F, G, H]
	}
	set(A, B, C, D, E, F, G, H) {
		this.A = A | 0
		this.B = B | 0
		this.C = C | 0
		this.D = D | 0
		this.E = E | 0
		this.F = F | 0
		this.G = G | 0
		this.H = H | 0
	}
	process(view, offset) {
		for (let i = 0; i < 16; i++, offset += 4) SHA256_W[i] = view.getUint32(offset, false)
		for (let i = 16; i < 64; i++) {
			const W15 = SHA256_W[i - 15]
			const W2 = SHA256_W[i - 2]
			const s0 = rotr(W15, 7) ^ rotr(W15, 18) ^ (W15 >>> 3)
			const s1 = rotr(W2, 17) ^ rotr(W2, 19) ^ (W2 >>> 10)
			SHA256_W[i] = (s1 + SHA256_W[i - 7] + s0 + SHA256_W[i - 16]) | 0
		}
		let { A, B, C, D, E, F, G, H } = this
		for (let i = 0; i < 64; i++) {
			const sigma1 = rotr(E, 6) ^ rotr(E, 11) ^ rotr(E, 25)
			const T1 = (H + sigma1 + Chi(E, F, G) + SHA256_K[i] + SHA256_W[i]) | 0
			const sigma0 = rotr(A, 2) ^ rotr(A, 13) ^ rotr(A, 22)
			const T2 = (sigma0 + Maj(A, B, C)) | 0
			H = G
			G = F
			F = E
			E = (D + T1) | 0
			D = C
			C = B
			B = A
			A = (T1 + T2) | 0
		}
		A = (A + this.A) | 0
		B = (B + this.B) | 0
		C = (C + this.C) | 0
		D = (D + this.D) | 0
		E = (E + this.E) | 0
		F = (F + this.F) | 0
		G = (G + this.G) | 0
		H = (H + this.H) | 0
		this.set(A, B, C, D, E, F, G, H)
	}
	roundClean() {
		clean2(SHA256_W)
	}
	destroy() {
		this.set(0, 0, 0, 0, 0, 0, 0, 0)
		clean2(this.buffer)
	}
}
var K512 = /* @__PURE__ */ (() =>
	split(
		[
			'0x428a2f98d728ae22',
			'0x7137449123ef65cd',
			'0xb5c0fbcfec4d3b2f',
			'0xe9b5dba58189dbbc',
			'0x3956c25bf348b538',
			'0x59f111f1b605d019',
			'0x923f82a4af194f9b',
			'0xab1c5ed5da6d8118',
			'0xd807aa98a3030242',
			'0x12835b0145706fbe',
			'0x243185be4ee4b28c',
			'0x550c7dc3d5ffb4e2',
			'0x72be5d74f27b896f',
			'0x80deb1fe3b1696b1',
			'0x9bdc06a725c71235',
			'0xc19bf174cf692694',
			'0xe49b69c19ef14ad2',
			'0xefbe4786384f25e3',
			'0x0fc19dc68b8cd5b5',
			'0x240ca1cc77ac9c65',
			'0x2de92c6f592b0275',
			'0x4a7484aa6ea6e483',
			'0x5cb0a9dcbd41fbd4',
			'0x76f988da831153b5',
			'0x983e5152ee66dfab',
			'0xa831c66d2db43210',
			'0xb00327c898fb213f',
			'0xbf597fc7beef0ee4',
			'0xc6e00bf33da88fc2',
			'0xd5a79147930aa725',
			'0x06ca6351e003826f',
			'0x142929670a0e6e70',
			'0x27b70a8546d22ffc',
			'0x2e1b21385c26c926',
			'0x4d2c6dfc5ac42aed',
			'0x53380d139d95b3df',
			'0x650a73548baf63de',
			'0x766a0abb3c77b2a8',
			'0x81c2c92e47edaee6',
			'0x92722c851482353b',
			'0xa2bfe8a14cf10364',
			'0xa81a664bbc423001',
			'0xc24b8b70d0f89791',
			'0xc76c51a30654be30',
			'0xd192e819d6ef5218',
			'0xd69906245565a910',
			'0xf40e35855771202a',
			'0x106aa07032bbd1b8',
			'0x19a4c116b8d2d0c8',
			'0x1e376c085141ab53',
			'0x2748774cdf8eeb99',
			'0x34b0bcb5e19b48a8',
			'0x391c0cb3c5c95a63',
			'0x4ed8aa4ae3418acb',
			'0x5b9cca4f7763e373',
			'0x682e6ff3d6b2b8a3',
			'0x748f82ee5defb2fc',
			'0x78a5636f43172f60',
			'0x84c87814a1f0ab72',
			'0x8cc702081a6439ec',
			'0x90befffa23631e28',
			'0xa4506cebde82bde9',
			'0xbef9a3f7b2c67915',
			'0xc67178f2e372532b',
			'0xca273eceea26619c',
			'0xd186b8c721c0c207',
			'0xeada7dd6cde0eb1e',
			'0xf57d4f7fee6ed178',
			'0x06f067aa72176fba',
			'0x0a637dc5a2c898a6',
			'0x113f9804bef90dae',
			'0x1b710b35131c471b',
			'0x28db77f523047d84',
			'0x32caab7b40c72493',
			'0x3c9ebe0a15c9bebc',
			'0x431d67c49c100d4c',
			'0x4cc5d4becb3e42b6',
			'0x597f299cfc657e2a',
			'0x5fcb6fab3ad6faec',
			'0x6c44198c4a475817',
		].map((n) => BigInt(n)),
	))()
var SHA512_Kh = /* @__PURE__ */ (() => K512[0])()
var SHA512_Kl = /* @__PURE__ */ (() => K512[1])()
var SHA512_W_H = /* @__PURE__ */ new Uint32Array(80)
var SHA512_W_L = /* @__PURE__ */ new Uint32Array(80)

class SHA512 extends HashMD {
	constructor(outputLen = 64) {
		super(128, outputLen, 16, false)
		this.Ah = SHA512_IV[0] | 0
		this.Al = SHA512_IV[1] | 0
		this.Bh = SHA512_IV[2] | 0
		this.Bl = SHA512_IV[3] | 0
		this.Ch = SHA512_IV[4] | 0
		this.Cl = SHA512_IV[5] | 0
		this.Dh = SHA512_IV[6] | 0
		this.Dl = SHA512_IV[7] | 0
		this.Eh = SHA512_IV[8] | 0
		this.El = SHA512_IV[9] | 0
		this.Fh = SHA512_IV[10] | 0
		this.Fl = SHA512_IV[11] | 0
		this.Gh = SHA512_IV[12] | 0
		this.Gl = SHA512_IV[13] | 0
		this.Hh = SHA512_IV[14] | 0
		this.Hl = SHA512_IV[15] | 0
	}
	get() {
		const { Ah, Al, Bh, Bl, Ch, Cl, Dh, Dl, Eh, El, Fh, Fl, Gh, Gl, Hh, Hl } = this
		return [Ah, Al, Bh, Bl, Ch, Cl, Dh, Dl, Eh, El, Fh, Fl, Gh, Gl, Hh, Hl]
	}
	set(Ah, Al, Bh, Bl, Ch, Cl, Dh, Dl, Eh, El, Fh, Fl, Gh, Gl, Hh, Hl) {
		this.Ah = Ah | 0
		this.Al = Al | 0
		this.Bh = Bh | 0
		this.Bl = Bl | 0
		this.Ch = Ch | 0
		this.Cl = Cl | 0
		this.Dh = Dh | 0
		this.Dl = Dl | 0
		this.Eh = Eh | 0
		this.El = El | 0
		this.Fh = Fh | 0
		this.Fl = Fl | 0
		this.Gh = Gh | 0
		this.Gl = Gl | 0
		this.Hh = Hh | 0
		this.Hl = Hl | 0
	}
	process(view, offset) {
		for (let i = 0; i < 16; i++, offset += 4) {
			SHA512_W_H[i] = view.getUint32(offset)
			SHA512_W_L[i] = view.getUint32((offset += 4))
		}
		for (let i = 16; i < 80; i++) {
			const W15h = SHA512_W_H[i - 15] | 0
			const W15l = SHA512_W_L[i - 15] | 0
			const s0h = rotrSH(W15h, W15l, 1) ^ rotrSH(W15h, W15l, 8) ^ shrSH(W15h, W15l, 7)
			const s0l = rotrSL(W15h, W15l, 1) ^ rotrSL(W15h, W15l, 8) ^ shrSL(W15h, W15l, 7)
			const W2h = SHA512_W_H[i - 2] | 0
			const W2l = SHA512_W_L[i - 2] | 0
			const s1h = rotrSH(W2h, W2l, 19) ^ rotrBH(W2h, W2l, 61) ^ shrSH(W2h, W2l, 6)
			const s1l = rotrSL(W2h, W2l, 19) ^ rotrBL(W2h, W2l, 61) ^ shrSL(W2h, W2l, 6)
			const SUMl = add4L(s0l, s1l, SHA512_W_L[i - 7], SHA512_W_L[i - 16])
			const SUMh = add4H(SUMl, s0h, s1h, SHA512_W_H[i - 7], SHA512_W_H[i - 16])
			SHA512_W_H[i] = SUMh | 0
			SHA512_W_L[i] = SUMl | 0
		}
		let { Ah, Al, Bh, Bl, Ch, Cl, Dh, Dl, Eh, El, Fh, Fl, Gh, Gl, Hh, Hl } = this
		for (let i = 0; i < 80; i++) {
			const sigma1h = rotrSH(Eh, El, 14) ^ rotrSH(Eh, El, 18) ^ rotrBH(Eh, El, 41)
			const sigma1l = rotrSL(Eh, El, 14) ^ rotrSL(Eh, El, 18) ^ rotrBL(Eh, El, 41)
			const CHIh = (Eh & Fh) ^ (~Eh & Gh)
			const CHIl = (El & Fl) ^ (~El & Gl)
			const T1ll = add5L(Hl, sigma1l, CHIl, SHA512_Kl[i], SHA512_W_L[i])
			const T1h = add5H(T1ll, Hh, sigma1h, CHIh, SHA512_Kh[i], SHA512_W_H[i])
			const T1l = T1ll | 0
			const sigma0h = rotrSH(Ah, Al, 28) ^ rotrBH(Ah, Al, 34) ^ rotrBH(Ah, Al, 39)
			const sigma0l = rotrSL(Ah, Al, 28) ^ rotrBL(Ah, Al, 34) ^ rotrBL(Ah, Al, 39)
			const MAJh = (Ah & Bh) ^ (Ah & Ch) ^ (Bh & Ch)
			const MAJl = (Al & Bl) ^ (Al & Cl) ^ (Bl & Cl)
			Hh = Gh | 0
			Hl = Gl | 0
			Gh = Fh | 0
			Gl = Fl | 0
			Fh = Eh | 0
			Fl = El | 0
			;({ h: Eh, l: El } = add(Dh | 0, Dl | 0, T1h | 0, T1l | 0))
			Dh = Ch | 0
			Dl = Cl | 0
			Ch = Bh | 0
			Cl = Bl | 0
			Bh = Ah | 0
			Bl = Al | 0
			const All = add3L(T1l, sigma0l, MAJl)
			Ah = add3H(All, T1h, sigma0h, MAJh)
			Al = All | 0
		}
		;({ h: Ah, l: Al } = add(this.Ah | 0, this.Al | 0, Ah | 0, Al | 0))
		;({ h: Bh, l: Bl } = add(this.Bh | 0, this.Bl | 0, Bh | 0, Bl | 0))
		;({ h: Ch, l: Cl } = add(this.Ch | 0, this.Cl | 0, Ch | 0, Cl | 0))
		;({ h: Dh, l: Dl } = add(this.Dh | 0, this.Dl | 0, Dh | 0, Dl | 0))
		;({ h: Eh, l: El } = add(this.Eh | 0, this.El | 0, Eh | 0, El | 0))
		;({ h: Fh, l: Fl } = add(this.Fh | 0, this.Fl | 0, Fh | 0, Fl | 0))
		;({ h: Gh, l: Gl } = add(this.Gh | 0, this.Gl | 0, Gh | 0, Gl | 0))
		;({ h: Hh, l: Hl } = add(this.Hh | 0, this.Hl | 0, Hh | 0, Hl | 0))
		this.set(Ah, Al, Bh, Bl, Ch, Cl, Dh, Dl, Eh, El, Fh, Fl, Gh, Gl, Hh, Hl)
	}
	roundClean() {
		clean2(SHA512_W_H, SHA512_W_L)
	}
	destroy() {
		clean2(this.buffer)
		this.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0)
	}
}

class SHA384 extends SHA512 {
	constructor() {
		super(48)
		this.Ah = SHA384_IV[0] | 0
		this.Al = SHA384_IV[1] | 0
		this.Bh = SHA384_IV[2] | 0
		this.Bl = SHA384_IV[3] | 0
		this.Ch = SHA384_IV[4] | 0
		this.Cl = SHA384_IV[5] | 0
		this.Dh = SHA384_IV[6] | 0
		this.Dl = SHA384_IV[7] | 0
		this.Eh = SHA384_IV[8] | 0
		this.El = SHA384_IV[9] | 0
		this.Fh = SHA384_IV[10] | 0
		this.Fl = SHA384_IV[11] | 0
		this.Gh = SHA384_IV[12] | 0
		this.Gl = SHA384_IV[13] | 0
		this.Hh = SHA384_IV[14] | 0
		this.Hl = SHA384_IV[15] | 0
	}
}
var sha256 = /* @__PURE__ */ createHasher(() => new SHA256())
var sha512 = /* @__PURE__ */ createHasher(() => new SHA512())
var sha384 = /* @__PURE__ */ createHasher(() => new SHA384())

// @noble/hashes/esm/hmac.js
class HMAC extends Hash2 {
	constructor(hash, _key) {
		super()
		this.finished = false
		this.destroyed = false
		ahash(hash)
		const key = toBytes2(_key)
		this.iHash = hash.create()
		if (typeof this.iHash.update !== 'function')
			throw new Error('Expected instance of class which extends utils.Hash')
		this.blockLen = this.iHash.blockLen
		this.outputLen = this.iHash.outputLen
		const blockLen = this.blockLen
		const pad = new Uint8Array(blockLen)
		pad.set(key.length > blockLen ? hash.create().update(key).digest() : key)
		for (let i = 0; i < pad.length; i++) pad[i] ^= 54
		this.iHash.update(pad)
		this.oHash = hash.create()
		for (let i = 0; i < pad.length; i++) pad[i] ^= 54 ^ 92
		this.oHash.update(pad)
		clean2(pad)
	}
	update(buf) {
		aexists2(this)
		this.iHash.update(buf)
		return this
	}
	digestInto(out) {
		aexists2(this)
		abytes2(out, this.outputLen)
		this.finished = true
		this.iHash.digestInto(out)
		this.oHash.update(out)
		this.oHash.digestInto(out)
		this.destroy()
	}
	digest() {
		const out = new Uint8Array(this.oHash.outputLen)
		this.digestInto(out)
		return out
	}
	_cloneInto(to) {
		to || (to = Object.create(Object.getPrototypeOf(this), {}))
		const { oHash, iHash, finished, destroyed, blockLen, outputLen } = this
		to = to
		to.finished = finished
		to.destroyed = destroyed
		to.blockLen = blockLen
		to.outputLen = outputLen
		to.oHash = oHash._cloneInto(to.oHash)
		to.iHash = iHash._cloneInto(to.iHash)
		return to
	}
	clone() {
		return this._cloneInto()
	}
	destroy() {
		this.destroyed = true
		this.oHash.destroy()
		this.iHash.destroy()
	}
}
var hmac = (hash, key, message) => new HMAC(hash, key).update(message).digest()
hmac.create = (hash, key) => new HMAC(hash, key)

// @noble/curves/esm/abstract/curve.js
/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
var _0n3 = BigInt(0)
var _1n3 = BigInt(1)
function constTimeNegate(condition, item) {
	const neg = item.negate()
	return condition ? neg : item
}
function validateW(W, bits) {
	if (!Number.isSafeInteger(W) || W <= 0 || W > bits)
		throw new Error('invalid window size, expected [1..' + bits + '], got W=' + W)
}
function calcWOpts(W, scalarBits) {
	validateW(W, scalarBits)
	const windows = Math.ceil(scalarBits / W) + 1
	const windowSize = 2 ** (W - 1)
	const maxNumber = 2 ** W
	const mask = bitMask(W)
	const shiftBy = BigInt(W)
	return { windows, windowSize, mask, maxNumber, shiftBy }
}
function calcOffsets(n, window, wOpts) {
	const { windowSize, mask, maxNumber, shiftBy } = wOpts
	let wbits = Number(n & mask)
	let nextN = n >> shiftBy
	if (wbits > windowSize) {
		wbits -= maxNumber
		nextN += _1n3
	}
	const offsetStart = window * windowSize
	const offset = offsetStart + Math.abs(wbits) - 1
	const isZero = wbits === 0
	const isNeg = wbits < 0
	const isNegF = window % 2 !== 0
	const offsetF = offsetStart
	return { nextN, offset, isZero, isNeg, isNegF, offsetF }
}
function validateMSMPoints(points, c) {
	if (!Array.isArray(points)) throw new Error('array expected')
	points.forEach((p, i) => {
		if (!(p instanceof c)) throw new Error('invalid point at index ' + i)
	})
}
function validateMSMScalars(scalars, field) {
	if (!Array.isArray(scalars)) throw new Error('array of scalars expected')
	scalars.forEach((s, i) => {
		if (!field.isValid(s)) throw new Error('invalid scalar at index ' + i)
	})
}
var pointPrecomputes = new WeakMap()
var pointWindowSizes = new WeakMap()
function getW(P) {
	return pointWindowSizes.get(P) || 1
}
function wNAF(c, bits) {
	return {
		constTimeNegate,
		hasPrecomputes(elm) {
			return getW(elm) !== 1
		},
		unsafeLadder(elm, n, p = c.ZERO) {
			let d = elm
			while (n > _0n3) {
				if (n & _1n3) p = p.add(d)
				d = d.double()
				n >>= _1n3
			}
			return p
		},
		precomputeWindow(elm, W) {
			const { windows, windowSize } = calcWOpts(W, bits)
			const points = []
			let p = elm
			let base = p
			for (let window = 0; window < windows; window++) {
				base = p
				points.push(base)
				for (let i = 1; i < windowSize; i++) {
					base = base.add(p)
					points.push(base)
				}
				p = base.double()
			}
			return points
		},
		wNAF(W, precomputes, n) {
			let p = c.ZERO
			let f = c.BASE
			const wo = calcWOpts(W, bits)
			for (let window = 0; window < wo.windows; window++) {
				const { nextN, offset, isZero, isNeg, isNegF, offsetF } = calcOffsets(n, window, wo)
				n = nextN
				if (isZero) {
					f = f.add(constTimeNegate(isNegF, precomputes[offsetF]))
				} else {
					p = p.add(constTimeNegate(isNeg, precomputes[offset]))
				}
			}
			return { p, f }
		},
		wNAFUnsafe(W, precomputes, n, acc = c.ZERO) {
			const wo = calcWOpts(W, bits)
			for (let window = 0; window < wo.windows; window++) {
				if (n === _0n3) break
				const { nextN, offset, isZero, isNeg } = calcOffsets(n, window, wo)
				n = nextN
				if (isZero) {
					continue
				} else {
					const item = precomputes[offset]
					acc = acc.add(isNeg ? item.negate() : item)
				}
			}
			return acc
		},
		getPrecomputes(W, P, transform) {
			let comp = pointPrecomputes.get(P)
			if (!comp) {
				comp = this.precomputeWindow(P, W)
				if (W !== 1) pointPrecomputes.set(P, transform(comp))
			}
			return comp
		},
		wNAFCached(P, n, transform) {
			const W = getW(P)
			return this.wNAF(W, this.getPrecomputes(W, P, transform), n)
		},
		wNAFCachedUnsafe(P, n, transform, prev) {
			const W = getW(P)
			if (W === 1) return this.unsafeLadder(P, n, prev)
			return this.wNAFUnsafe(W, this.getPrecomputes(W, P, transform), n, prev)
		},
		setWindowSize(P, W) {
			validateW(W, bits)
			pointWindowSizes.set(P, W)
			pointPrecomputes.delete(P)
		},
	}
}
function pippenger(c, fieldN, points, scalars) {
	validateMSMPoints(points, c)
	validateMSMScalars(scalars, fieldN)
	const plength = points.length
	const slength = scalars.length
	if (plength !== slength) throw new Error('arrays of points and scalars must have equal length')
	const zero = c.ZERO
	const wbits = bitLen(BigInt(plength))
	let windowSize = 1
	if (wbits > 12) windowSize = wbits - 3
	else if (wbits > 4) windowSize = wbits - 2
	else if (wbits > 0) windowSize = 2
	const MASK = bitMask(windowSize)
	const buckets = new Array(Number(MASK) + 1).fill(zero)
	const lastBits = Math.floor((fieldN.BITS - 1) / windowSize) * windowSize
	let sum = zero
	for (let i = lastBits; i >= 0; i -= windowSize) {
		buckets.fill(zero)
		for (let j = 0; j < slength; j++) {
			const scalar = scalars[j]
			const wbits2 = Number((scalar >> BigInt(i)) & MASK)
			buckets[wbits2] = buckets[wbits2].add(points[j])
		}
		let resI = zero
		for (let j = buckets.length - 1, sumI = zero; j > 0; j--) {
			sumI = sumI.add(buckets[j])
			resI = resI.add(sumI)
		}
		sum = sum.add(resI)
		if (i !== 0) for (let j = 0; j < windowSize; j++) sum = sum.double()
	}
	return sum
}
function validateBasic(curve) {
	validateField(curve.Fp)
	validateObject(
		curve,
		{
			n: 'bigint',
			h: 'bigint',
			Gx: 'field',
			Gy: 'field',
		},
		{
			nBitLength: 'isSafeInteger',
			nByteLength: 'isSafeInteger',
		},
	)
	return Object.freeze({
		...nLength(curve.n, curve.nBitLength),
		...curve,
		...{ p: curve.Fp.ORDER },
	})
}

// @noble/curves/esm/abstract/weierstrass.js
/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
function validateSigVerOpts(opts) {
	if (opts.lowS !== undefined) abool2('lowS', opts.lowS)
	if (opts.prehash !== undefined) abool2('prehash', opts.prehash)
}
function validatePointOpts(curve) {
	const opts = validateBasic(curve)
	validateObject(
		opts,
		{
			a: 'field',
			b: 'field',
		},
		{
			allowInfinityPoint: 'boolean',
			allowedPrivateKeyLengths: 'array',
			clearCofactor: 'function',
			fromBytes: 'function',
			isTorsionFree: 'function',
			toBytes: 'function',
			wrapPrivateKey: 'boolean',
		},
	)
	const { endo, Fp, a } = opts
	if (endo) {
		if (!Fp.eql(a, Fp.ZERO)) {
			throw new Error('invalid endo: CURVE.a must be 0')
		}
		if (
			typeof endo !== 'object' ||
			typeof endo.beta !== 'bigint' ||
			typeof endo.splitScalar !== 'function'
		) {
			throw new Error('invalid endo: expected "beta": bigint and "splitScalar": function')
		}
	}
	return Object.freeze({ ...opts })
}

class DERErr extends Error {
	constructor(m = '') {
		super(m)
	}
}
var DER = {
	Err: DERErr,
	_tlv: {
		encode: (tag, data) => {
			const { Err: E } = DER
			if (tag < 0 || tag > 256) throw new E('tlv.encode: wrong tag')
			if (data.length & 1) throw new E('tlv.encode: unpadded data')
			const dataLen = data.length / 2
			const len = numberToHexUnpadded(dataLen)
			if ((len.length / 2) & 128) throw new E('tlv.encode: long form length too big')
			const lenLen = dataLen > 127 ? numberToHexUnpadded((len.length / 2) | 128) : ''
			const t = numberToHexUnpadded(tag)
			return t + lenLen + len + data
		},
		decode(tag, data) {
			const { Err: E } = DER
			let pos = 0
			if (tag < 0 || tag > 256) throw new E('tlv.encode: wrong tag')
			if (data.length < 2 || data[pos++] !== tag) throw new E('tlv.decode: wrong tlv')
			const first = data[pos++]
			const isLong = !!(first & 128)
			let length = 0
			if (!isLong) length = first
			else {
				const lenLen = first & 127
				if (!lenLen) throw new E('tlv.decode(long): indefinite length not supported')
				if (lenLen > 4) throw new E('tlv.decode(long): byte length is too big')
				const lengthBytes = data.subarray(pos, pos + lenLen)
				if (lengthBytes.length !== lenLen) throw new E('tlv.decode: length bytes not complete')
				if (lengthBytes[0] === 0) throw new E('tlv.decode(long): zero leftmost byte')
				for (const b of lengthBytes) length = (length << 8) | b
				pos += lenLen
				if (length < 128) throw new E('tlv.decode(long): not minimal encoding')
			}
			const v = data.subarray(pos, pos + length)
			if (v.length !== length) throw new E('tlv.decode: wrong value length')
			return { v, l: data.subarray(pos + length) }
		},
	},
	_int: {
		encode(num) {
			const { Err: E } = DER
			if (num < _0n4) throw new E('integer: negative integers are not allowed')
			let hex = numberToHexUnpadded(num)
			if (Number.parseInt(hex[0], 16) & 8) hex = '00' + hex
			if (hex.length & 1) throw new E('unexpected DER parsing assertion: unpadded hex')
			return hex
		},
		decode(data) {
			const { Err: E } = DER
			if (data[0] & 128) throw new E('invalid signature integer: negative')
			if (data[0] === 0 && !(data[1] & 128))
				throw new E('invalid signature integer: unnecessary leading zero')
			return bytesToNumberBE(data)
		},
	},
	toSig(hex) {
		const { Err: E, _int: int, _tlv: tlv } = DER
		const data = ensureBytes('signature', hex)
		const { v: seqBytes, l: seqLeftBytes } = tlv.decode(48, data)
		if (seqLeftBytes.length) throw new E('invalid signature: left bytes after parsing')
		const { v: rBytes, l: rLeftBytes } = tlv.decode(2, seqBytes)
		const { v: sBytes, l: sLeftBytes } = tlv.decode(2, rLeftBytes)
		if (sLeftBytes.length) throw new E('invalid signature: left bytes after parsing')
		return { r: int.decode(rBytes), s: int.decode(sBytes) }
	},
	hexFromSig(sig) {
		const { _tlv: tlv, _int: int } = DER
		const rs = tlv.encode(2, int.encode(sig.r))
		const ss = tlv.encode(2, int.encode(sig.s))
		const seq = rs + ss
		return tlv.encode(48, seq)
	},
}
function numToSizedHex(num, size) {
	return bytesToHex(numberToBytesBE(num, size))
}
var _0n4 = BigInt(0)
var _1n4 = BigInt(1)
var _2n2 = BigInt(2)
var _3n2 = BigInt(3)
var _4n2 = BigInt(4)
function weierstrassPoints(opts) {
	const CURVE = validatePointOpts(opts)
	const { Fp } = CURVE
	const Fn = Field(CURVE.n, CURVE.nBitLength)
	const toBytes3 =
		CURVE.toBytes ||
		((_c, point, _isCompressed) => {
			const a = point.toAffine()
			return concatBytes4(Uint8Array.from([4]), Fp.toBytes(a.x), Fp.toBytes(a.y))
		})
	const fromBytes =
		CURVE.fromBytes ||
		((bytes) => {
			const tail = bytes.subarray(1)
			const x = Fp.fromBytes(tail.subarray(0, Fp.BYTES))
			const y = Fp.fromBytes(tail.subarray(Fp.BYTES, 2 * Fp.BYTES))
			return { x, y }
		})
	function weierstrassEquation(x) {
		const { a, b } = CURVE
		const x2 = Fp.sqr(x)
		const x3 = Fp.mul(x2, x)
		return Fp.add(Fp.add(x3, Fp.mul(x, a)), b)
	}
	function isValidXY(x, y) {
		const left = Fp.sqr(y)
		const right = weierstrassEquation(x)
		return Fp.eql(left, right)
	}
	if (!isValidXY(CURVE.Gx, CURVE.Gy)) throw new Error('bad curve params: generator point')
	const _4a3 = Fp.mul(Fp.pow(CURVE.a, _3n2), _4n2)
	const _27b2 = Fp.mul(Fp.sqr(CURVE.b), BigInt(27))
	if (Fp.is0(Fp.add(_4a3, _27b2))) throw new Error('bad curve params: a or b')
	function isWithinCurveOrder(num) {
		return inRange(num, _1n4, CURVE.n)
	}
	function normPrivateKeyToScalar(key) {
		const { allowedPrivateKeyLengths: lengths, nByteLength, wrapPrivateKey, n: N } = CURVE
		if (lengths && typeof key !== 'bigint') {
			if (isBytes3(key)) key = bytesToHex(key)
			if (typeof key !== 'string' || !lengths.includes(key.length))
				throw new Error('invalid private key')
			key = key.padStart(nByteLength * 2, '0')
		}
		let num
		try {
			num =
				typeof key === 'bigint'
					? key
					: bytesToNumberBE(ensureBytes('private key', key, nByteLength))
		} catch (error) {
			throw new Error(
				'invalid private key, expected hex or ' + nByteLength + ' bytes, got ' + typeof key,
			)
		}
		if (wrapPrivateKey) num = mod(num, N)
		aInRange('private key', num, _1n4, N)
		return num
	}
	function aprjpoint(other) {
		if (!(other instanceof Point)) throw new Error('ProjectivePoint expected')
	}
	const toAffineMemo = memoized((p, iz) => {
		const { px: x, py: y, pz: z } = p
		if (Fp.eql(z, Fp.ONE)) return { x, y }
		const is0 = p.is0()
		if (iz == null) iz = is0 ? Fp.ONE : Fp.inv(z)
		const ax = Fp.mul(x, iz)
		const ay = Fp.mul(y, iz)
		const zz = Fp.mul(z, iz)
		if (is0) return { x: Fp.ZERO, y: Fp.ZERO }
		if (!Fp.eql(zz, Fp.ONE)) throw new Error('invZ was invalid')
		return { x: ax, y: ay }
	})
	const assertValidMemo = memoized((p) => {
		if (p.is0()) {
			if (CURVE.allowInfinityPoint && !Fp.is0(p.py)) return
			throw new Error('bad point: ZERO')
		}
		const { x, y } = p.toAffine()
		if (!Fp.isValid(x) || !Fp.isValid(y)) throw new Error('bad point: x or y not FE')
		if (!isValidXY(x, y)) throw new Error('bad point: equation left != right')
		if (!p.isTorsionFree()) throw new Error('bad point: not in prime-order subgroup')
		return true
	})

	class Point {
		constructor(px, py, pz) {
			if (px == null || !Fp.isValid(px)) throw new Error('x required')
			if (py == null || !Fp.isValid(py) || Fp.is0(py)) throw new Error('y required')
			if (pz == null || !Fp.isValid(pz)) throw new Error('z required')
			this.px = px
			this.py = py
			this.pz = pz
			Object.freeze(this)
		}
		static fromAffine(p) {
			const { x, y } = p || {}
			if (!p || !Fp.isValid(x) || !Fp.isValid(y)) throw new Error('invalid affine point')
			if (p instanceof Point) throw new Error('projective point not allowed')
			const is0 = (i) => Fp.eql(i, Fp.ZERO)
			if (is0(x) && is0(y)) return Point.ZERO
			return new Point(x, y, Fp.ONE)
		}
		get x() {
			return this.toAffine().x
		}
		get y() {
			return this.toAffine().y
		}
		static normalizeZ(points) {
			const toInv = FpInvertBatch(
				Fp,
				points.map((p) => p.pz),
			)
			return points.map((p, i) => p.toAffine(toInv[i])).map(Point.fromAffine)
		}
		static fromHex(hex) {
			const P = Point.fromAffine(fromBytes(ensureBytes('pointHex', hex)))
			P.assertValidity()
			return P
		}
		static fromPrivateKey(privateKey) {
			return Point.BASE.multiply(normPrivateKeyToScalar(privateKey))
		}
		static msm(points, scalars) {
			return pippenger(Point, Fn, points, scalars)
		}
		_setWindowSize(windowSize) {
			wnaf.setWindowSize(this, windowSize)
		}
		assertValidity() {
			assertValidMemo(this)
		}
		hasEvenY() {
			const { y } = this.toAffine()
			if (Fp.isOdd) return !Fp.isOdd(y)
			throw new Error("Field doesn't support isOdd")
		}
		equals(other) {
			aprjpoint(other)
			const { px: X1, py: Y1, pz: Z1 } = this
			const { px: X2, py: Y2, pz: Z2 } = other
			const U1 = Fp.eql(Fp.mul(X1, Z2), Fp.mul(X2, Z1))
			const U2 = Fp.eql(Fp.mul(Y1, Z2), Fp.mul(Y2, Z1))
			return U1 && U2
		}
		negate() {
			return new Point(this.px, Fp.neg(this.py), this.pz)
		}
		double() {
			const { a, b } = CURVE
			const b3 = Fp.mul(b, _3n2)
			const { px: X1, py: Y1, pz: Z1 } = this
			let { ZERO: X3, ZERO: Y3, ZERO: Z3 } = Fp
			let t0 = Fp.mul(X1, X1)
			let t1 = Fp.mul(Y1, Y1)
			let t2 = Fp.mul(Z1, Z1)
			let t3 = Fp.mul(X1, Y1)
			t3 = Fp.add(t3, t3)
			Z3 = Fp.mul(X1, Z1)
			Z3 = Fp.add(Z3, Z3)
			X3 = Fp.mul(a, Z3)
			Y3 = Fp.mul(b3, t2)
			Y3 = Fp.add(X3, Y3)
			X3 = Fp.sub(t1, Y3)
			Y3 = Fp.add(t1, Y3)
			Y3 = Fp.mul(X3, Y3)
			X3 = Fp.mul(t3, X3)
			Z3 = Fp.mul(b3, Z3)
			t2 = Fp.mul(a, t2)
			t3 = Fp.sub(t0, t2)
			t3 = Fp.mul(a, t3)
			t3 = Fp.add(t3, Z3)
			Z3 = Fp.add(t0, t0)
			t0 = Fp.add(Z3, t0)
			t0 = Fp.add(t0, t2)
			t0 = Fp.mul(t0, t3)
			Y3 = Fp.add(Y3, t0)
			t2 = Fp.mul(Y1, Z1)
			t2 = Fp.add(t2, t2)
			t0 = Fp.mul(t2, t3)
			X3 = Fp.sub(X3, t0)
			Z3 = Fp.mul(t2, t1)
			Z3 = Fp.add(Z3, Z3)
			Z3 = Fp.add(Z3, Z3)
			return new Point(X3, Y3, Z3)
		}
		add(other) {
			aprjpoint(other)
			const { px: X1, py: Y1, pz: Z1 } = this
			const { px: X2, py: Y2, pz: Z2 } = other
			let { ZERO: X3, ZERO: Y3, ZERO: Z3 } = Fp
			const a = CURVE.a
			const b3 = Fp.mul(CURVE.b, _3n2)
			let t0 = Fp.mul(X1, X2)
			let t1 = Fp.mul(Y1, Y2)
			let t2 = Fp.mul(Z1, Z2)
			let t3 = Fp.add(X1, Y1)
			let t4 = Fp.add(X2, Y2)
			t3 = Fp.mul(t3, t4)
			t4 = Fp.add(t0, t1)
			t3 = Fp.sub(t3, t4)
			t4 = Fp.add(X1, Z1)
			let t5 = Fp.add(X2, Z2)
			t4 = Fp.mul(t4, t5)
			t5 = Fp.add(t0, t2)
			t4 = Fp.sub(t4, t5)
			t5 = Fp.add(Y1, Z1)
			X3 = Fp.add(Y2, Z2)
			t5 = Fp.mul(t5, X3)
			X3 = Fp.add(t1, t2)
			t5 = Fp.sub(t5, X3)
			Z3 = Fp.mul(a, t4)
			X3 = Fp.mul(b3, t2)
			Z3 = Fp.add(X3, Z3)
			X3 = Fp.sub(t1, Z3)
			Z3 = Fp.add(t1, Z3)
			Y3 = Fp.mul(X3, Z3)
			t1 = Fp.add(t0, t0)
			t1 = Fp.add(t1, t0)
			t2 = Fp.mul(a, t2)
			t4 = Fp.mul(b3, t4)
			t1 = Fp.add(t1, t2)
			t2 = Fp.sub(t0, t2)
			t2 = Fp.mul(a, t2)
			t4 = Fp.add(t4, t2)
			t0 = Fp.mul(t1, t4)
			Y3 = Fp.add(Y3, t0)
			t0 = Fp.mul(t5, t4)
			X3 = Fp.mul(t3, X3)
			X3 = Fp.sub(X3, t0)
			t0 = Fp.mul(t3, t1)
			Z3 = Fp.mul(t5, Z3)
			Z3 = Fp.add(Z3, t0)
			return new Point(X3, Y3, Z3)
		}
		subtract(other) {
			return this.add(other.negate())
		}
		is0() {
			return this.equals(Point.ZERO)
		}
		wNAF(n) {
			return wnaf.wNAFCached(this, n, Point.normalizeZ)
		}
		multiplyUnsafe(sc) {
			const { endo: endo2, n: N } = CURVE
			aInRange('scalar', sc, _0n4, N)
			const I = Point.ZERO
			if (sc === _0n4) return I
			if (this.is0() || sc === _1n4) return this
			if (!endo2 || wnaf.hasPrecomputes(this))
				return wnaf.wNAFCachedUnsafe(this, sc, Point.normalizeZ)
			let { k1neg, k1, k2neg, k2 } = endo2.splitScalar(sc)
			let k1p = I
			let k2p = I
			let d = this
			while (k1 > _0n4 || k2 > _0n4) {
				if (k1 & _1n4) k1p = k1p.add(d)
				if (k2 & _1n4) k2p = k2p.add(d)
				d = d.double()
				k1 >>= _1n4
				k2 >>= _1n4
			}
			if (k1neg) k1p = k1p.negate()
			if (k2neg) k2p = k2p.negate()
			k2p = new Point(Fp.mul(k2p.px, endo2.beta), k2p.py, k2p.pz)
			return k1p.add(k2p)
		}
		multiply(scalar) {
			const { endo: endo2, n: N } = CURVE
			aInRange('scalar', scalar, _1n4, N)
			let point, fake
			if (endo2) {
				const { k1neg, k1, k2neg, k2 } = endo2.splitScalar(scalar)
				let { p: k1p, f: f1p } = this.wNAF(k1)
				let { p: k2p, f: f2p } = this.wNAF(k2)
				k1p = wnaf.constTimeNegate(k1neg, k1p)
				k2p = wnaf.constTimeNegate(k2neg, k2p)
				k2p = new Point(Fp.mul(k2p.px, endo2.beta), k2p.py, k2p.pz)
				point = k1p.add(k2p)
				fake = f1p.add(f2p)
			} else {
				const { p, f } = this.wNAF(scalar)
				point = p
				fake = f
			}
			return Point.normalizeZ([point, fake])[0]
		}
		multiplyAndAddUnsafe(Q, a, b) {
			const G = Point.BASE
			const mul3 = (P, a2) =>
				a2 === _0n4 || a2 === _1n4 || !P.equals(G) ? P.multiplyUnsafe(a2) : P.multiply(a2)
			const sum = mul3(this, a).add(mul3(Q, b))
			return sum.is0() ? undefined : sum
		}
		toAffine(iz) {
			return toAffineMemo(this, iz)
		}
		isTorsionFree() {
			const { h: cofactor, isTorsionFree } = CURVE
			if (cofactor === _1n4) return true
			if (isTorsionFree) return isTorsionFree(Point, this)
			throw new Error('isTorsionFree() has not been declared for the elliptic curve')
		}
		clearCofactor() {
			const { h: cofactor, clearCofactor } = CURVE
			if (cofactor === _1n4) return this
			if (clearCofactor) return clearCofactor(Point, this)
			return this.multiplyUnsafe(CURVE.h)
		}
		toRawBytes(isCompressed = true) {
			abool2('isCompressed', isCompressed)
			this.assertValidity()
			return toBytes3(Point, this, isCompressed)
		}
		toHex(isCompressed = true) {
			abool2('isCompressed', isCompressed)
			return bytesToHex(this.toRawBytes(isCompressed))
		}
	}
	Point.BASE = new Point(CURVE.Gx, CURVE.Gy, Fp.ONE)
	Point.ZERO = new Point(Fp.ZERO, Fp.ONE, Fp.ZERO)
	const { endo, nBitLength } = CURVE
	const wnaf = wNAF(Point, endo ? Math.ceil(nBitLength / 2) : nBitLength)
	return {
		CURVE,
		ProjectivePoint: Point,
		normPrivateKeyToScalar,
		weierstrassEquation,
		isWithinCurveOrder,
	}
}
function validateOpts(curve) {
	const opts = validateBasic(curve)
	validateObject(
		opts,
		{
			hash: 'hash',
			hmac: 'function',
			randomBytes: 'function',
		},
		{
			bits2int: 'function',
			bits2int_modN: 'function',
			lowS: 'boolean',
		},
	)
	return Object.freeze({ lowS: true, ...opts })
}
function weierstrass(curveDef) {
	const CURVE = validateOpts(curveDef)
	const { Fp, n: CURVE_ORDER, nByteLength, nBitLength } = CURVE
	const compressedLen = Fp.BYTES + 1
	const uncompressedLen = 2 * Fp.BYTES + 1
	function modN(a) {
		return mod(a, CURVE_ORDER)
	}
	function invN(a) {
		return invert(a, CURVE_ORDER)
	}
	const {
		ProjectivePoint: Point,
		normPrivateKeyToScalar,
		weierstrassEquation,
		isWithinCurveOrder,
	} = weierstrassPoints({
		...CURVE,
		toBytes(_c, point, isCompressed) {
			const a = point.toAffine()
			const x = Fp.toBytes(a.x)
			const cat = concatBytes4
			abool2('isCompressed', isCompressed)
			if (isCompressed) {
				return cat(Uint8Array.from([point.hasEvenY() ? 2 : 3]), x)
			} else {
				return cat(Uint8Array.from([4]), x, Fp.toBytes(a.y))
			}
		},
		fromBytes(bytes) {
			const len = bytes.length
			const head = bytes[0]
			const tail = bytes.subarray(1)
			if (len === compressedLen && (head === 2 || head === 3)) {
				const x = bytesToNumberBE(tail)
				if (!inRange(x, _1n4, Fp.ORDER)) throw new Error('Point is not on curve')
				const y2 = weierstrassEquation(x)
				let y
				try {
					y = Fp.sqrt(y2)
				} catch (sqrtError) {
					const suffix = sqrtError instanceof Error ? ': ' + sqrtError.message : ''
					throw new Error('Point is not on curve' + suffix)
				}
				const isYOdd = (y & _1n4) === _1n4
				const isHeadOdd = (head & 1) === 1
				if (isHeadOdd !== isYOdd) y = Fp.neg(y)
				return { x, y }
			} else if (len === uncompressedLen && head === 4) {
				const x = Fp.fromBytes(tail.subarray(0, Fp.BYTES))
				const y = Fp.fromBytes(tail.subarray(Fp.BYTES, 2 * Fp.BYTES))
				return { x, y }
			} else {
				const cl = compressedLen
				const ul = uncompressedLen
				throw new Error(
					'invalid Point, expected length of ' + cl + ', or uncompressed ' + ul + ', got ' + len,
				)
			}
		},
	})
	function isBiggerThanHalfOrder(number) {
		const HALF = CURVE_ORDER >> _1n4
		return number > HALF
	}
	function normalizeS(s) {
		return isBiggerThanHalfOrder(s) ? modN(-s) : s
	}
	const slcNum = (b, from, to) => bytesToNumberBE(b.slice(from, to))

	class Signature {
		constructor(r, s, recovery) {
			aInRange('r', r, _1n4, CURVE_ORDER)
			aInRange('s', s, _1n4, CURVE_ORDER)
			this.r = r
			this.s = s
			if (recovery != null) this.recovery = recovery
			Object.freeze(this)
		}
		static fromCompact(hex) {
			const l = nByteLength
			hex = ensureBytes('compactSignature', hex, l * 2)
			return new Signature(slcNum(hex, 0, l), slcNum(hex, l, 2 * l))
		}
		static fromDER(hex) {
			const { r, s } = DER.toSig(ensureBytes('DER', hex))
			return new Signature(r, s)
		}
		assertValidity() {}
		addRecoveryBit(recovery) {
			return new Signature(this.r, this.s, recovery)
		}
		recoverPublicKey(msgHash) {
			const { r, s, recovery: rec } = this
			const h = bits2int_modN(ensureBytes('msgHash', msgHash))
			if (rec == null || ![0, 1, 2, 3].includes(rec)) throw new Error('recovery id invalid')
			const radj = rec === 2 || rec === 3 ? r + CURVE.n : r
			if (radj >= Fp.ORDER) throw new Error('recovery id 2 or 3 invalid')
			const prefix = (rec & 1) === 0 ? '02' : '03'
			const R = Point.fromHex(prefix + numToSizedHex(radj, Fp.BYTES))
			const ir = invN(radj)
			const u1 = modN(-h * ir)
			const u2 = modN(s * ir)
			const Q = Point.BASE.multiplyAndAddUnsafe(R, u1, u2)
			if (!Q) throw new Error('point at infinify')
			Q.assertValidity()
			return Q
		}
		hasHighS() {
			return isBiggerThanHalfOrder(this.s)
		}
		normalizeS() {
			return this.hasHighS() ? new Signature(this.r, modN(-this.s), this.recovery) : this
		}
		toDERRawBytes() {
			return hexToBytes(this.toDERHex())
		}
		toDERHex() {
			return DER.hexFromSig(this)
		}
		toCompactRawBytes() {
			return hexToBytes(this.toCompactHex())
		}
		toCompactHex() {
			const l = nByteLength
			return numToSizedHex(this.r, l) + numToSizedHex(this.s, l)
		}
	}
	const utils = {
		isValidPrivateKey(privateKey) {
			try {
				normPrivateKeyToScalar(privateKey)
				return true
			} catch (error) {
				return false
			}
		},
		normPrivateKeyToScalar,
		randomPrivateKey: () => {
			const length = getMinHashLength(CURVE.n)
			return mapHashToField(CURVE.randomBytes(length), CURVE.n)
		},
		precompute(windowSize = 8, point = Point.BASE) {
			point._setWindowSize(windowSize)
			point.multiply(BigInt(3))
			return point
		},
	}
	function getPublicKey(privateKey, isCompressed = true) {
		return Point.fromPrivateKey(privateKey).toRawBytes(isCompressed)
	}
	function isProbPub(item) {
		if (typeof item === 'bigint') return false
		if (item instanceof Point) return true
		const arr = ensureBytes('key', item)
		const len = arr.length
		const fpl = Fp.BYTES
		const compLen = fpl + 1
		const uncompLen = 2 * fpl + 1
		if (CURVE.allowedPrivateKeyLengths || nByteLength === compLen) {
			return
		} else {
			return len === compLen || len === uncompLen
		}
	}
	function getSharedSecret(privateA, publicB, isCompressed = true) {
		if (isProbPub(privateA) === true) throw new Error('first arg must be private key')
		if (isProbPub(publicB) === false) throw new Error('second arg must be public key')
		const b = Point.fromHex(publicB)
		return b.multiply(normPrivateKeyToScalar(privateA)).toRawBytes(isCompressed)
	}
	const bits2int =
		CURVE.bits2int ||
		function (bytes) {
			if (bytes.length > 8192) throw new Error('input is too large')
			const num = bytesToNumberBE(bytes)
			const delta = bytes.length * 8 - nBitLength
			return delta > 0 ? num >> BigInt(delta) : num
		}
	const bits2int_modN =
		CURVE.bits2int_modN ||
		function (bytes) {
			return modN(bits2int(bytes))
		}
	const ORDER_MASK = bitMask(nBitLength)
	function int2octets(num) {
		aInRange('num < 2^' + nBitLength, num, _0n4, ORDER_MASK)
		return numberToBytesBE(num, nByteLength)
	}
	function prepSig(msgHash, privateKey, opts = defaultSigOpts) {
		if (['recovered', 'canonical'].some((k) => k in opts))
			throw new Error('sign() legacy options not supported')
		const { hash, randomBytes: randomBytes2 } = CURVE
		let { lowS, prehash, extraEntropy: ent } = opts
		if (lowS == null) lowS = true
		msgHash = ensureBytes('msgHash', msgHash)
		validateSigVerOpts(opts)
		if (prehash) msgHash = ensureBytes('prehashed msgHash', hash(msgHash))
		const h1int = bits2int_modN(msgHash)
		const d = normPrivateKeyToScalar(privateKey)
		const seedArgs = [int2octets(d), int2octets(h1int)]
		if (ent != null && ent !== false) {
			const e = ent === true ? randomBytes2(Fp.BYTES) : ent
			seedArgs.push(ensureBytes('extraEntropy', e))
		}
		const seed = concatBytes4(...seedArgs)
		const m = h1int
		function k2sig(kBytes) {
			const k = bits2int(kBytes)
			if (!isWithinCurveOrder(k)) return
			const ik = invN(k)
			const q = Point.BASE.multiply(k).toAffine()
			const r = modN(q.x)
			if (r === _0n4) return
			const s = modN(ik * modN(m + r * d))
			if (s === _0n4) return
			let recovery = (q.x === r ? 0 : 2) | Number(q.y & _1n4)
			let normS = s
			if (lowS && isBiggerThanHalfOrder(s)) {
				normS = normalizeS(s)
				recovery ^= 1
			}
			return new Signature(r, normS, recovery)
		}
		return { seed, k2sig }
	}
	const defaultSigOpts = { lowS: CURVE.lowS, prehash: false }
	const defaultVerOpts = { lowS: CURVE.lowS, prehash: false }
	function sign(msgHash, privKey, opts = defaultSigOpts) {
		const { seed, k2sig } = prepSig(msgHash, privKey, opts)
		const C = CURVE
		const drbg = createHmacDrbg(C.hash.outputLen, C.nByteLength, C.hmac)
		return drbg(seed, k2sig)
	}
	Point.BASE._setWindowSize(8)
	function verify(signature, msgHash, publicKey, opts = defaultVerOpts) {
		const sg = signature
		msgHash = ensureBytes('msgHash', msgHash)
		publicKey = ensureBytes('publicKey', publicKey)
		const { lowS, prehash, format } = opts
		validateSigVerOpts(opts)
		if ('strict' in opts) throw new Error('options.strict was renamed to lowS')
		if (format !== undefined && format !== 'compact' && format !== 'der')
			throw new Error('format must be compact or der')
		const isHex = typeof sg === 'string' || isBytes3(sg)
		const isObj =
			!isHex &&
			!format &&
			typeof sg === 'object' &&
			sg !== null &&
			typeof sg.r === 'bigint' &&
			typeof sg.s === 'bigint'
		if (!isHex && !isObj)
			throw new Error('invalid signature, expected Uint8Array, hex string or Signature instance')
		let _sig = undefined
		let P
		try {
			if (isObj) _sig = new Signature(sg.r, sg.s)
			if (isHex) {
				try {
					if (format !== 'compact') _sig = Signature.fromDER(sg)
				} catch (derError) {
					if (!(derError instanceof DER.Err)) throw derError
				}
				if (!_sig && format !== 'der') _sig = Signature.fromCompact(sg)
			}
			P = Point.fromHex(publicKey)
		} catch (error) {
			return false
		}
		if (!_sig) return false
		if (lowS && _sig.hasHighS()) return false
		if (prehash) msgHash = CURVE.hash(msgHash)
		const { r, s } = _sig
		const h = bits2int_modN(msgHash)
		const is = invN(s)
		const u1 = modN(h * is)
		const u2 = modN(r * is)
		const R = Point.BASE.multiplyAndAddUnsafe(P, u1, u2)?.toAffine()
		if (!R) return false
		const v = modN(R.x)
		return v === r
	}
	return {
		CURVE,
		getPublicKey,
		getSharedSecret,
		sign,
		verify,
		ProjectivePoint: Point,
		Signature,
		utils,
	}
}

// @noble/curves/esm/_shortw_utils.js
/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
function getHash(hash) {
	return {
		hash,
		hmac: (key, ...msgs) => hmac(hash, key, concatBytes3(...msgs)),
		randomBytes,
	}
}
function createCurve(curveDef, defHash) {
	const create = (hash) => weierstrass({ ...curveDef, ...getHash(hash) })
	return { ...create(defHash), create }
}

// @noble/curves/esm/nist.js
/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
var Fp256 = Field(BigInt('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff'))
var p256_a = Fp256.create(BigInt('-3'))
var p256_b = BigInt('0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b')
var p256 = createCurve(
	{
		a: p256_a,
		b: p256_b,
		Fp: Fp256,
		n: BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551'),
		Gx: BigInt('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'),
		Gy: BigInt('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5'),
		h: BigInt(1),
		lowS: false,
	},
	sha256,
)
var Fp384 = Field(
	BigInt(
		'0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffeffffffff0000000000000000ffffffff',
	),
)
var p384_a = Fp384.create(BigInt('-3'))
var p384_b = BigInt(
	'0xb3312fa7e23ee7e4988e056be3f82d19181d9c6efe8141120314088f5013875ac656398d8a2ed19d2a85c8edd3ec2aef',
)
var p384 = createCurve(
	{
		a: p384_a,
		b: p384_b,
		Fp: Fp384,
		n: BigInt(
			'0xffffffffffffffffffffffffffffffffffffffffffffffffc7634d81f4372ddf581a0db248b0a77aecec196accc52973',
		),
		Gx: BigInt(
			'0xaa87ca22be8b05378eb1c71ef320ad746e1d3b628ba79b9859f741e082542a385502f25dbf55296c3a545e3872760ab7',
		),
		Gy: BigInt(
			'0x3617de4a96262c6f5d9e98bf9292dc29f8f41dbd289a147ce9da3113b5f0b8c00a60b1ce1d7e819d7a431d7c90ea0e5f',
		),
		h: BigInt(1),
		lowS: false,
	},
	sha384,
)
var Fp521 = Field(
	BigInt(
		'0x1ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
	),
)
var p521_a = Fp521.create(BigInt('-3'))
var p521_b = BigInt(
	'0x0051953eb9618e1c9a1f929a21a0b68540eea2da725b99b315f3b8b489918ef109e156193951ec7e937b1652c0bd3bb1bf073573df883d2c34f1ef451fd46b503f00',
)
var p521 = createCurve(
	{
		a: p521_a,
		b: p521_b,
		Fp: Fp521,
		n: BigInt(
			'0x01fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffa51868783bf2f966b7fcc0148f709a5d03bb5c9b8899c47aebb6fb71e91386409',
		),
		Gx: BigInt(
			'0x00c6858e06b70404e9cd9e3ecb662395b4429c648139053fb521f828af606b4d3dbaa14b5e77efe75928fe1dc127a2ffa8de3348b3c1856a429bf97e7e31c2e5bd66',
		),
		Gy: BigInt(
			'0x011839296a789a3bc0045c8a5fb42c7d1bd998f54449579b446817afbd17273e662c97ee72995ef42640c550b9013fad0761353c7086a272c24088be94769fd16650',
		),
		h: BigInt(1),
		lowS: false,
		allowedPrivateKeyLengths: [130, 131, 132],
	},
	sha512,
)

// @noble/curves/esm/p256.js
/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
var p2562 = p256

// @noble/hashes/esm/hkdf.js
function extract(hash, ikm, salt) {
	ahash(hash)
	if (salt === undefined) salt = new Uint8Array(hash.outputLen)
	return hmac(hash, toBytes2(salt), toBytes2(ikm))
}
var HKDF_COUNTER = /* @__PURE__ */ Uint8Array.from([0])
var EMPTY_BUFFER = /* @__PURE__ */ Uint8Array.of()
function expand(hash, prk, info, length = 32) {
	ahash(hash)
	anumber2(length)
	const olen = hash.outputLen
	if (length > 255 * olen) throw new Error('Length should be <= 255*HashLen')
	const blocks = Math.ceil(length / olen)
	if (info === undefined) info = EMPTY_BUFFER
	const okm = new Uint8Array(blocks * olen)
	const HMAC2 = hmac.create(hash, prk)
	const HMACTmp = HMAC2._cloneInto()
	const T = new Uint8Array(HMAC2.outputLen)
	for (let counter = 0; counter < blocks; counter++) {
		HKDF_COUNTER[0] = counter + 1
		HMACTmp.update(counter === 0 ? EMPTY_BUFFER : T)
			.update(info)
			.update(HKDF_COUNTER)
			.digestInto(T)
		okm.set(T, olen * counter)
		HMAC2._cloneInto(HMACTmp)
	}
	HMAC2.destroy()
	HMACTmp.destroy()
	clean2(T, HKDF_COUNTER)
	return okm.slice(0, length)
}

// packages/tee-agent-crypto/src/internal/p256.ts
var P256_SPKI_PREFIX = Uint8Array.from([
	48, 89, 48, 19, 6, 7, 42, 134, 72, 206, 61, 2, 1, 6, 8, 42, 134, 72, 206, 61, 3, 1, 7, 3, 66, 0,
])
var P256_SPKI_LENGTH = P256_SPKI_PREFIX.length + 65
function assertP256PrivateKey(privateKey, field) {
	if (
		!(privateKey instanceof Uint8Array) ||
		privateKey.length !== 32 ||
		!p2562.utils.isValidPrivateKey(privateKey)
	) {
		return fail('invalid_argument', `${field} must be a 32-byte P-256 private scalar`)
	}
}
function assertP256Point(point, field) {
	if (!(point instanceof Uint8Array) || point.length !== 65 || point[0] !== 4) {
		return fail('invalid_key', `${field} must be a 65-byte uncompressed P-256 point`)
	}
	try {
		p2562.ProjectivePoint.fromHex(point).assertValidity()
	} catch {
		return fail('invalid_key', `${field} is not a valid P-256 point`)
	}
}
function p256SharedX(privateKey, point) {
	assertP256Point(point, 'P-256 peer public key')
	return p2562.getSharedSecret(privateKey, point, true).slice(1)
}

// @noble/curves/esm/abstract/montgomery.js
/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
var _0n5 = BigInt(0)
var _1n5 = BigInt(1)
var _2n3 = BigInt(2)
function validateOpts2(curve) {
	validateObject(curve, {
		adjustScalarBytes: 'function',
		powPminus2: 'function',
	})
	return Object.freeze({ ...curve })
}
function montgomery(curveDef) {
	const CURVE = validateOpts2(curveDef)
	const { P, type, adjustScalarBytes, powPminus2 } = CURVE
	const is25519 = type === 'x25519'
	if (!is25519 && type !== 'x448') throw new Error('invalid type')
	const montgomeryBits = is25519 ? 255 : 448
	const fieldLen = is25519 ? 32 : 56
	const Gu = is25519 ? BigInt(9) : BigInt(5)
	const a24 = is25519 ? BigInt(121665) : BigInt(39081)
	const minScalar = is25519 ? _2n3 ** BigInt(254) : _2n3 ** BigInt(447)
	const maxAdded = is25519
		? BigInt(8) * _2n3 ** BigInt(251) - _1n5
		: BigInt(4) * _2n3 ** BigInt(445) - _1n5
	const maxScalar = minScalar + maxAdded + _1n5
	const modP = (n) => mod(n, P)
	const GuBytes = encodeU(Gu)
	function encodeU(u) {
		return numberToBytesLE(modP(u), fieldLen)
	}
	function decodeU(u) {
		const _u = ensureBytes('u coordinate', u, fieldLen)
		if (is25519) _u[31] &= 127
		return modP(bytesToNumberLE(_u))
	}
	function decodeScalar(scalar) {
		return bytesToNumberLE(adjustScalarBytes(ensureBytes('scalar', scalar, fieldLen)))
	}
	function scalarMult(scalar, u) {
		const pu = montgomeryLadder(decodeU(u), decodeScalar(scalar))
		if (pu === _0n5) throw new Error('invalid private or public key received')
		return encodeU(pu)
	}
	function scalarMultBase(scalar) {
		return scalarMult(scalar, GuBytes)
	}
	function cswap(swap, x_2, x_3) {
		const dummy = modP(swap * (x_2 - x_3))
		x_2 = modP(x_2 - dummy)
		x_3 = modP(x_3 + dummy)
		return { x_2, x_3 }
	}
	function montgomeryLadder(u, scalar) {
		aInRange('u', u, _0n5, P)
		aInRange('scalar', scalar, minScalar, maxScalar)
		const k = scalar
		const x_1 = u
		let x_2 = _1n5
		let z_2 = _0n5
		let x_3 = u
		let z_3 = _1n5
		let swap = _0n5
		for (let t = BigInt(montgomeryBits - 1); t >= _0n5; t--) {
			const k_t = (k >> t) & _1n5
			swap ^= k_t
			;({ x_2, x_3 } = cswap(swap, x_2, x_3))
			;({ x_2: z_2, x_3: z_3 } = cswap(swap, z_2, z_3))
			swap = k_t
			const A = x_2 + z_2
			const AA = modP(A * A)
			const B = x_2 - z_2
			const BB = modP(B * B)
			const E = AA - BB
			const C = x_3 + z_3
			const D = x_3 - z_3
			const DA = modP(D * A)
			const CB = modP(C * B)
			const dacb = DA + CB
			const da_cb = DA - CB
			x_3 = modP(dacb * dacb)
			z_3 = modP(x_1 * modP(da_cb * da_cb))
			x_2 = modP(AA * BB)
			z_2 = modP(E * (AA + modP(a24 * E)))
		}
		;({ x_2, x_3 } = cswap(swap, x_2, x_3))
		;({ x_2: z_2, x_3: z_3 } = cswap(swap, z_2, z_3))
		const z2 = powPminus2(z_2)
		return modP(x_2 * z2)
	}
	return {
		scalarMult,
		scalarMultBase,
		getSharedSecret: (privateKey, publicKey) => scalarMult(privateKey, publicKey),
		getPublicKey: (privateKey) => scalarMultBase(privateKey),
		utils: { randomPrivateKey: () => CURVE.randomBytes(fieldLen) },
		GuBytes: GuBytes.slice(),
	}
}

// @noble/curves/esm/ed25519.js
/*! noble-curves - MIT License (c) 2022 Paul Miller (paulmillr.com) */
var ED25519_P = BigInt(
	'57896044618658097711785492504343953926634992332820282019728792003956564819949',
)
var _0n6 = BigInt(0)
var _1n6 = BigInt(1)
var _2n4 = BigInt(2)
var _3n3 = BigInt(3)
var _5n2 = BigInt(5)
var _8n2 = BigInt(8)
function ed25519_pow_2_252_3(x) {
	const _10n = BigInt(10),
		_20n = BigInt(20),
		_40n = BigInt(40),
		_80n = BigInt(80)
	const P = ED25519_P
	const x2 = (x * x) % P
	const b2 = (x2 * x) % P
	const b4 = (pow2(b2, _2n4, P) * b2) % P
	const b5 = (pow2(b4, _1n6, P) * x) % P
	const b10 = (pow2(b5, _5n2, P) * b5) % P
	const b20 = (pow2(b10, _10n, P) * b10) % P
	const b40 = (pow2(b20, _20n, P) * b20) % P
	const b80 = (pow2(b40, _40n, P) * b40) % P
	const b160 = (pow2(b80, _80n, P) * b80) % P
	const b240 = (pow2(b160, _80n, P) * b80) % P
	const b250 = (pow2(b240, _10n, P) * b10) % P
	const pow_p_5_8 = (pow2(b250, _2n4, P) * x) % P
	return { pow_p_5_8, b2 }
}
function adjustScalarBytes(bytes) {
	bytes[0] &= 248
	bytes[31] &= 127
	bytes[31] |= 64
	return bytes
}
var x25519 = /* @__PURE__ */ (() =>
	montgomery({
		P: ED25519_P,
		type: 'x25519',
		powPminus2: (x) => {
			const P = ED25519_P
			const { pow_p_5_8, b2 } = ed25519_pow_2_252_3(x)
			return mod(pow2(pow_p_5_8, _3n3, P) * b2, P)
		},
		adjustScalarBytes,
		randomBytes,
	}))()

// packages/tee-agent-crypto/src/internal/x25519.ts
var P = (1n << 255n) - 19n
var PROBE_SCALAR = new Uint8Array(32).fill(90)
function littleEndianToBigInt(bytes) {
	let value = 0n
	for (let i = bytes.length - 1; i >= 0; i--) {
		value = (value << 8n) | BigInt(bytes[i])
	}
	return value
}
function assertX25519PublicKey(publicKey, field) {
	if (!(publicKey instanceof Uint8Array) || publicKey.length !== 32) {
		return fail('invalid_key', `${field} must be a 32-byte X25519 public key`)
	}
	if ((publicKey[31] & 128) !== 0 || littleEndianToBigInt(publicKey) >= P) {
		return fail('invalid_key', `${field} is not a canonical X25519 public key`)
	}
	let shared
	try {
		shared = x25519.scalarMult(PROBE_SCALAR, publicKey)
	} catch {
		return fail('invalid_key', `${field} is a low-order X25519 public key`)
	}
	if (isAllZero(shared)) {
		return fail('invalid_key', `${field} is a low-order X25519 public key`)
	}
}
function x25519PublicKeyFromScalar(scalar) {
	if (!(scalar instanceof Uint8Array) || scalar.length !== 32) {
		return fail('invalid_argument', 'X25519 private scalar must be 32 bytes')
	}
	return x25519.getPublicKey(scalar)
}
function x25519SharedSecret(scalar, publicKey) {
	if (!(scalar instanceof Uint8Array) || scalar.length !== 32) {
		return fail('invalid_argument', 'X25519 private scalar must be 32 bytes')
	}
	if (!(publicKey instanceof Uint8Array) || publicKey.length !== 32) {
		return fail('invalid_key', 'X25519 public key must be 32 bytes')
	}
	let shared
	try {
		shared = x25519.scalarMult(scalar, publicKey)
	} catch {
		return fail('invalid_key', 'X25519 shared secret is all zero')
	}
	if (isAllZero(shared)) {
		return fail('invalid_key', 'X25519 shared secret is all zero')
	}
	return shared
}

// packages/tee-agent-crypto/src/internal/hpke.ts
var KEM_P256_HKDF_SHA256 = 16
var KEM_X25519_HKDF_SHA256 = 32
var KDF_HKDF_SHA256 = 1
var AEAD_AES_128_GCM = 1
var AEAD_AES_256_GCM = 2
var AEAD_CHACHA20_POLY1305 = 3
var HPKE_V1 = utf8('HPKE-v1')
function i2osp2(value) {
	return Uint8Array.of((value >> 8) & 255, value & 255)
}
function kemSuiteId(kem) {
	return concatBytes(utf8('KEM'), i2osp2(kem))
}
function hpkeSuiteId(suite) {
	return concatBytes(utf8('HPKE'), i2osp2(suite.kem), i2osp2(suite.kdf), i2osp2(suite.aead))
}
function labeledExtract(suiteId, salt, label, ikm) {
	return extract(sha256, concatBytes(HPKE_V1, suiteId, utf8(label), ikm), salt)
}
function labeledExpand(suiteId, prk, label, info, length) {
	const labeledInfo = concatBytes(i2osp2(length), HPKE_V1, suiteId, utf8(label), info)
	return expand(sha256, prk, labeledInfo, length)
}
function aeadKeyLength(aead) {
	switch (aead) {
		case AEAD_AES_128_GCM:
			return 16
		case AEAD_AES_256_GCM:
		case AEAD_CHACHA20_POLY1305:
			return 32
		default:
			return fail('invalid_argument', 'unsupported HPKE AEAD')
	}
}
function aeadCipher(aead, key, nonce, aad) {
	return aead === AEAD_CHACHA20_POLY1305 ? chacha20poly1305(key, nonce, aad) : gcm(key, nonce, aad)
}
function assertSuite(suite) {
	if (
		(suite.kem !== KEM_P256_HKDF_SHA256 && suite.kem !== KEM_X25519_HKDF_SHA256) ||
		suite.kdf !== KDF_HKDF_SHA256
	) {
		return fail('invalid_argument', 'unsupported HPKE suite')
	}
	aeadKeyLength(suite.aead)
}
function extractAndExpand(kem, dh, kemContext) {
	const suiteId = kemSuiteId(kem)
	const eaePrk = labeledExtract(suiteId, new Uint8Array(0), 'eae_prk', dh)
	return labeledExpand(suiteId, eaePrk, 'shared_secret', kemContext, 32)
}
function keyScheduleBase(suite, sharedSecret, info) {
	const suiteId = hpkeSuiteId(suite)
	const empty = new Uint8Array(0)
	const pskIdHash = labeledExtract(suiteId, empty, 'psk_id_hash', empty)
	const infoHash = labeledExtract(suiteId, empty, 'info_hash', info)
	const context = concatBytes(Uint8Array.of(0), pskIdHash, infoHash)
	const secret = labeledExtract(suiteId, sharedSecret, 'secret', empty)
	return {
		key: labeledExpand(suiteId, secret, 'key', context, aeadKeyLength(suite.aead)),
		baseNonce: labeledExpand(suiteId, secret, 'base_nonce', context, 12),
	}
}
function encap(suite, recipientPublicKey, ephemeralPrivateKey) {
	if (suite.kem === KEM_X25519_HKDF_SHA256) {
		assertX25519PublicKey(recipientPublicKey, 'HPKE recipient public key')
		const skE2 = ephemeralPrivateKey ?? globalThis.crypto.getRandomValues(new Uint8Array(32))
		const enc2 = x25519PublicKeyFromScalar(skE2)
		const dh2 = x25519SharedSecret(skE2, recipientPublicKey)
		return {
			enc: enc2,
			sharedSecret: extractAndExpand(suite.kem, dh2, concatBytes(enc2, recipientPublicKey)),
		}
	}
	assertP256Point(recipientPublicKey, 'HPKE recipient public key')
	const skE = ephemeralPrivateKey ?? p2562.utils.randomPrivateKey()
	assertP256PrivateKey(skE, 'HPKE ephemeral key')
	const enc = p2562.getPublicKey(skE, false)
	const dh = p256SharedX(skE, recipientPublicKey)
	return {
		enc,
		sharedSecret: extractAndExpand(suite.kem, dh, concatBytes(enc, recipientPublicKey)),
	}
}
function hpkeSealBase(suite, recipientPublicKey, info, aad, plaintext, ephemeralPrivateKey) {
	assertSuite(suite)
	const { enc, sharedSecret } = encap(suite, recipientPublicKey, ephemeralPrivateKey)
	const { key, baseNonce } = keyScheduleBase(suite, sharedSecret, info)
	return { enc, ciphertext: aeadCipher(suite.aead, key, baseNonce, aad).encrypt(plaintext) }
}

// packages/tee-agent-crypto/src/internal/json.ts
function isWellFormed(text) {
	for (let i = 0; i < text.length; i++) {
		const code = text.charCodeAt(i)
		if (code >= 55296 && code <= 56319) {
			const low = text.charCodeAt(i + 1)
			if (!(low >= 56320 && low <= 57343)) {
				return false
			}
			i++
		} else if (code >= 56320 && code <= 57343) {
			return false
		}
	}
	return true
}
function canonicalJson(value) {
	if (value === null) {
		return 'null'
	}
	switch (typeof value) {
		case 'boolean':
			return value ? 'true' : 'false'
		case 'number':
			if (!Number.isSafeInteger(value)) {
				return fail('schema_invalid', 'JCS input numbers must be safe integers')
			}
			return Object.is(value, -0) ? '0' : String(value)
		case 'string':
			if (!isWellFormed(value)) {
				return fail('schema_invalid', 'JCS input string has an unpaired surrogate')
			}
			return JSON.stringify(value)
		case 'object': {
			if (Array.isArray(value)) {
				return `[${value.map((item) => canonicalJson(item)).join(',')}]`
			}
			const keys = Object.keys(value).sort()
			const members = keys.map((key) => {
				const member = value[key]
				if (member === undefined) {
					return fail('schema_invalid', 'JCS input object member is undefined')
				}
				if (!isWellFormed(key)) {
					return fail('schema_invalid', 'JCS input key has an unpaired surrogate')
				}
				return `${JSON.stringify(key)}:${canonicalJson(member)}`
			})
			return `{${members.join(',')}}`
		}
		default:
			return fail('schema_invalid', 'JCS input contains an unsupported value')
	}
}

// packages/tee-agent-crypto/src/internal/envelope.ts
var BUSINESS_ENVELOPE_SUITE = {
	kem: KEM_X25519_HKDF_SHA256,
	kdf: KDF_HKDF_SHA256,
	aead: AEAD_AES_256_GCM,
}
var ENVELOPE_VERSION = 1
var CREDENTIAL_ENVELOPE_INFO = 'pieverse/tee-agent/credential-envelope/v1'
var QUEUE_ENVELOPE_INFO = 'pieverse/tee-agent/queue-envelope/v1'
var SCHEDULE_ENVELOPE_INFO = 'pieverse/tee-agent/schedule-envelope/v1'
var MAX_ENVELOPE_PLAINTEXT_BYTES = 1024 * 1024
var MAX_ENVELOPE_BYTES = 2 * 1024 * 1024
var MAX_ENVELOPE_TEXT_BYTES = 256
var KIND = /^[a-z0-9][a-z0-9._-]{0,63}$/
function requireText(value, field) {
	if (
		typeof value !== 'string' ||
		value.length === 0 ||
		value.length > MAX_ENVELOPE_TEXT_BYTES ||
		!/^[\x20-\x7e]+$/.test(value)
	) {
		return fail('schema_invalid', `${field} must be 1..256 printable ASCII characters`)
	}
	return value
}
function validateCredentialMetadata(binding) {
	if (binding === null || typeof binding !== 'object') {
		return fail('invalid_argument', 'credential binding is required')
	}
	return {
		version: ENVELOPE_VERSION,
		purpose: 'credential',
		agent_id: requireText(binding.agentId, 'agent_id'),
		secret_kind: requireText(binding.secretKind, 'secret_kind'),
		secret_name: requireText(binding.secretName, 'secret_name'),
		revision: requirePositiveSafeInteger(binding.revision, 'revision'),
		key_version: requirePositiveSafeInteger(binding.keyVersion, 'key_version'),
	}
}
function credentialMetadata(binding) {
	return validateCredentialMetadata(binding)
}
function validateEventMetadata(purpose, binding) {
	if (purpose !== 'queue' && purpose !== 'schedule') {
		return fail('invalid_argument', 'event envelope purpose must be queue or schedule')
	}
	if (binding === null || typeof binding !== 'object') {
		return fail('invalid_argument', 'event binding is required')
	}
	if (typeof binding.kind !== 'string' || !KIND.test(binding.kind)) {
		return fail('schema_invalid', 'kind must match [a-z0-9][a-z0-9._-]{0,63}')
	}
	return {
		version: ENVELOPE_VERSION,
		purpose,
		agent_id: requireText(binding.agentId, 'agent_id'),
		key_version: requirePositiveSafeInteger(binding.keyVersion, 'key_version'),
		kind: binding.kind,
		ref: requireText(binding.ref, 'ref'),
	}
}
function eventMetadata(purpose, binding) {
	return validateEventMetadata(purpose, binding)
}
function infoFor(purpose) {
	switch (purpose) {
		case 'credential':
			return utf8(CREDENTIAL_ENVELOPE_INFO)
		case 'queue':
			return utf8(QUEUE_ENVELOPE_INFO)
		default:
			return utf8(SCHEDULE_ENVELOPE_INFO)
	}
}
function seal(metadata, recipientPublicKey, plaintext) {
	if (!(plaintext instanceof Uint8Array) || plaintext.length === 0) {
		return fail('invalid_argument', 'plaintext must be nonempty bytes')
	}
	if (plaintext.length > MAX_ENVELOPE_PLAINTEXT_BYTES) {
		return fail('too_large', 'plaintext exceeds the 1 MiB envelope bound')
	}
	const aad = utf8(canonicalJson(metadata))
	const { enc, ciphertext } = hpkeSealBase(
		BUSINESS_ENVELOPE_SUITE,
		recipientPublicKey,
		infoFor(metadata.purpose),
		aad,
		plaintext,
	)
	const envelope = { ...metadata, enc: encodeBase64Url(enc), ct: encodeBase64Url(ciphertext) }
	return { envelope, serialized: canonicalJson(envelope) }
}
function sealCredentialEnvelope(input) {
	return seal(credentialMetadata(input.binding), input.recipientPublicKey, input.plaintext)
}
function sealEventEnvelope(input) {
	return seal(
		eventMetadata(input.purpose, input.binding),
		input.recipientPublicKey,
		input.plaintext,
	)
}

// packages/tee-agent-crypto/src/internal/protected-settings.ts
var PROTECTED_CHANNEL_SETTINGS = Object.freeze({
	telegramBotToken: Object.freeze({
		secretKind: 'channel',
		secretName: 'telegram.bot-token',
	}),
	lineChannelAccessToken: Object.freeze({
		secretKind: 'channel',
		secretName: 'line.channel-access-token',
	}),
	lineChannelSecret: Object.freeze({
		secretKind: 'channel',
		secretName: 'line.channel-secret',
	}),
})
var CHANNEL_PLACEMENTS = Object.freeze({
	'telegram.bot-token': Object.freeze(['channels', 'telegram', 'botToken']),
	'line.channel-access-token': Object.freeze(['channels', 'line', 'channelAccessToken']),
	'line.channel-secret': Object.freeze(['channels', 'line', 'channelSecret']),
})
var SKILL_SLUG = /^[a-z0-9][a-z0-9-]{0,99}(?::[a-z0-9][a-z0-9-]{0,99})?$/
var SKILL_ENV_KEY = /^[A-Z_][A-Z0-9_]{0,127}$/
function isProtectedSkillSlug(slug) {
	return typeof slug === 'string' && SKILL_SLUG.test(slug)
}
function isProtectedSkillEnvKey(key) {
	return typeof key === 'string' && SKILL_ENV_KEY.test(key)
}
function skillEnvSetting(slug, envKey) {
	if (!isProtectedSkillSlug(slug)) {
		return fail('schema_invalid', 'skill slug must match the skill slug grammar')
	}
	if (!isProtectedSkillEnvKey(envKey)) {
		return fail('schema_invalid', 'skill env key must match [A-Z_][A-Z0-9_]{0,127}')
	}
	return { secretKind: 'skill-env', secretName: `${slug}/${envKey}` }
}
function validateProtectedSetting(secretKind, secretName) {
	if (secretKind === 'channel' && typeof secretName === 'string') {
		if (Object.prototype.hasOwnProperty.call(CHANNEL_PLACEMENTS, secretName))
			return { secretKind, secretName }
		return fail('schema_invalid', 'unknown protected channel setting')
	}
	if (secretKind === 'skill-env' && typeof secretName === 'string') {
		const separator = secretName.indexOf('/')
		if (separator > 0) {
			return skillEnvSetting(secretName.slice(0, separator), secretName.slice(separator + 1))
		}
	}
	return fail('schema_invalid', 'unknown protected setting')
}

// packages/tee-agent-crypto/src/browser.ts
function sealQueueEnvelope(input) {
	return sealEventEnvelope({ ...input, purpose: 'queue' })
}
function sealScheduleEnvelope(input) {
	return sealEventEnvelope({ ...input, purpose: 'schedule' })
}
var lastSealedRevision = 0
function sealProtectedSetting(input) {
	const { recipients } = input
	if (recipients === null || typeof recipients !== 'object') {
		return fail('invalid_argument', 'the confidential recipient bundle is required')
	}
	if (recipients.instanceId !== input.instanceId) {
		return fail('context_mismatch', 'the recipient bundle belongs to another agent')
	}
	if (recipients.status !== 'registered') {
		return fail(
			'context_mismatch',
			'the agent has no registered recipients to seal to (unregistered or quarantined)',
		)
	}
	const credential = recipients.recipients.find(
		(recipient) =>
			recipient.purpose === 'credential' && recipient.keyVersion === recipients.keyVersion,
	)
	if (!credential) {
		return fail('context_mismatch', 'the recipient bundle has no credential recipient')
	}
	const setting = validateProtectedSetting(input.setting?.secretKind, input.setting?.secretName)
	if (typeof input.value !== 'string' || input.value.length === 0) {
		return fail('invalid_argument', 'a protected setting value must be a nonempty string')
	}
	const revision = settingRevision(input.revision, input.storedRevision)
	const plaintext = utf8(input.value)
	try {
		const { envelope } = sealCredentialEnvelope({
			recipientPublicKey: decodeCanonicalBase64Url(credential.publicKey, 32),
			binding: {
				agentId: input.instanceId,
				secretKind: setting.secretKind,
				secretName: setting.secretName,
				revision,
				keyVersion: recipients.keyVersion,
			},
			plaintext,
		})
		lastSealedRevision = Math.max(lastSealedRevision, envelope.revision)
		return { envelope }
	} finally {
		plaintext.fill(0)
	}
}
function settingRevision(explicit, storedRevision) {
	let floor = 0
	if (storedRevision !== undefined && storedRevision !== null) {
		if (!Number.isSafeInteger(storedRevision) || storedRevision < 1) {
			return fail('invalid_argument', 'storedRevision must be a positive safe integer')
		}
		floor = storedRevision
	}
	if (explicit === undefined || explicit === null) {
		return Math.max(Date.now(), lastSealedRevision + 1, floor + 1)
	}
	if (floor === 0) return explicit
	const revision = requirePositiveSafeInteger(explicit, 'revision')
	if (revision <= floor) {
		return fail(
			'invalid_argument',
			`the revision must be greater than the stored revision ${floor}`,
		)
	}
	return revision
}
export {
	PROTECTED_CHANNEL_SETTINGS,
	TeeCryptoError,
	assertX25519PublicKey,
	sealCredentialEnvelope,
	sealEventEnvelope,
	sealProtectedSetting,
	sealQueueEnvelope,
	sealScheduleEnvelope,
	skillEnvSetting,
}
