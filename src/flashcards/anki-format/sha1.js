// Small synchronous SHA-1 for Anki's note checksum (first 8 hex digits as int).
// Anki uses SHA-1 over the stripped sort field; Web Crypto is async, this is not.
export function sha1Hex(input) {
  const bytes = []
  const s = unescape(encodeURIComponent(String(input == null ? '' : input)))
  for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i))
  const bitLen = bytes.length * 8
  bytes.push(0x80)
  while (bytes.length % 64 !== 56) bytes.push(0)
  const hi = Math.floor(bitLen / 0x100000000), lo = bitLen >>> 0
  for (let i = 3; i >= 0; i--) bytes.push((hi >>> (i * 8)) & 255)
  for (let i = 3; i >= 0; i--) bytes.push((lo >>> (i * 8)) & 255)
  let h0 = 0x67452301, h1 = 0xefcdab89, h2 = 0x98badcfe, h3 = 0x10325476, h4 = 0xc3d2e1f0
  const w = new Array(80)
  const rol = (x, n) => ((x << n) | (x >>> (32 - n))) >>> 0
  for (let off = 0; off < bytes.length; off += 64) {
    for (let i = 0; i < 16; i++) {
      const j = off + i * 4
      w[i] = ((bytes[j] << 24) | (bytes[j + 1] << 16) | (bytes[j + 2] << 8) | bytes[j + 3]) >>> 0
    }
    for (let i = 16; i < 80; i++) w[i] = rol(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1)
    let a = h0, b = h1, c = h2, d = h3, e = h4
    for (let i = 0; i < 80; i++) {
      let f, k
      if (i < 20) { f = (b & c) | (~b & d); k = 0x5a827999 }
      else if (i < 40) { f = b ^ c ^ d; k = 0x6ed9eba1 }
      else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8f1bbcdc }
      else { f = b ^ c ^ d; k = 0xca62c1d6 }
      const t = (rol(a, 5) + f + e + k + w[i]) >>> 0
      e = d; d = c; c = rol(b, 30); b = a; a = t
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0; h4 = (h4 + e) >>> 0
  }
  return [h0, h1, h2, h3, h4].map(x => x.toString(16).padStart(8, '0')).join('')
}

// Anki csum: the first 8 hex digits of the SHA-1 as an integer (unsigned 32-bit in practice).
export function ankiChecksum(text) {
  const hex = sha1Hex(text).slice(0, 8)
  return parseInt(hex, 16) >>> 0
}
