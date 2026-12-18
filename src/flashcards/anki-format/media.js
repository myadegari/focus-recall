// Media of a package, kept inside the payload as data URLs.
// A card refers to media by its original name (`<img src="cat.jpg">`, `[sound:hi.mp3]`),
// so the renderer only has to swap that name for the stored data URL.
const TYPES = {
  mp3: 'audio/mpeg', ogg: 'audio/ogg', oga: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', opus: 'audio/opus', flac: 'audio/flac',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp',
  mp4: 'video/mp4', webm: 'video/webm', ogv: 'video/ogg',
}
export const mimeOf = name => TYPES[String(name || '').split('.').pop().toLowerCase()] || 'application/octet-stream'

export function bytesToBase64(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || [])
  let out = ''
  // A multiple of 3 so every chunk is valid base64 on its own (no padding in the middle).
  const chunk = 0x8001
  for (let i = 0; i < arr.length; i += chunk) {
    const part = arr.subarray(i, i + chunk)
    let s = ''
    for (let j = 0; j < part.length; j++) s += String.fromCharCode(part[j])
    out += btoa(s)
  }
  return out
}

export function base64ToBytes(b64) {
  const s = atob(String(b64 || ''))
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}

export const toDataUrl = (name, bytes) => `data:${mimeOf(name)};base64,${bytesToBase64(bytes)}`

// Add one media file to the flashcard state. Same name = same file: no duplicate.
export function addMedia(fc, name, bytes) {
  const key = String(name || '').trim()
  if (!key || !bytes || !bytes.length) return false
  if (!Array.isArray(fc.media)) fc.media = []
  const ex = fc.media.find(m => m.name === key)
  const entry = { name: key, type: mimeOf(key), data: toDataUrl(key, bytes), size: bytes.length }
  if (ex) { ex.type = entry.type; ex.data = entry.data; ex.size = entry.size; return false }
  fc.media.push(entry)
  return true
}

export const mediaMapOf = fc => new Map((fc.media || []).map(m => [m.name, m.data]))

const escAttr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;')

// Swap every media name in rendered card HTML for its stored data URL.
export function resolveMedia(html, media, { player = false } = {}) {
  let out = String(html || '')
  if (!out) return out
  for (const m of media || []) {
    if (!m?.name || !m.data) continue
    const name = m.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    out = out.replace(new RegExp(`(src|href)=(["'])${name}\\2`, 'gi'), (all, attr, q) => `${attr}=${q}${escAttr(m.data)}${q}`)
    if (player) {
      // [sound:file.mp3] stays readable in the markup; a small player takes its place.
      out = out.replace(new RegExp(`\\[sound:${name}\\]`, 'gi'), () => `<audio class="fc-media-audio" controls preload="none" src="${escAttr(m.data)}"></audio>`)
    }
  }
  if (player) {
    // A sound whose file is not in the package still gets a play marker, not raw text.
    out = out.replace(/\[sound:([^\]]+)\]/gi, (all, name) => `<span class="fc-sound-missing" title="${escAttr(name)}">🔊</span>`)
  }
  return out
}
