// HTML helpers for flashcard rendering. All card content is untrusted text from
// packages, so everything that reaches the DOM passes through sanitizeHtml.

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

export function decodeEntities(s) {
  return String(s == null ? '' : s).replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
    if (e[0] == '#') {
      const n = e[1].toLowerCase() == 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(n) ? String.fromCodePoint(Math.min(0x10ffff, Math.max(0, n))) : ''
    }
    const v = NAMED[e.toLowerCase()]
    return v != null ? v : m
  })
}

// Plain text of an HTML fragment, as TTS needs it. Uses the DOM when present
// so entities and stray markup are decoded the same way the browser sees them.
export function stripHtml(html) {
  const s = String(html == null ? '' : html)
  if (typeof document !== 'undefined') {
    try {
      const t = document.createElement('template')
      t.innerHTML = s
      return (t.content.textContent || '').replace(/\s+/g, ' ').trim()
    } catch {}
  }
  return decodeEntities(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
}

export const escapeHtml = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

const BAD_TAGS = new Set(['script', 'iframe', 'object', 'embed', 'link', 'meta', 'base', 'form', 'style', 'template', 'noscript'])
const URL_ATTRS = new Set(['href', 'src', 'xlink:href', 'action', 'formaction', 'poster', 'background', 'data'])
const BAD_URL = /^\s*(javascript|vbscript|data:text\/html)/i

// Remove scripts, event handlers and dangerous URLs. Keeps card markup, classes,
// ids, images (including data: images from media) and inline styles.
export function sanitizeHtml(html) {
  const s = String(html == null ? '' : html)
  if (typeof document === 'undefined') {
    return s.replace(/<\s*(script|iframe|object|embed|link|meta|style)[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
      .replace(/<\s*(script|iframe|object|embed|link|meta|style)[^>]*>/gi, '')
      .replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/\s(href|src)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, '')
  }
  try {
    const t = document.createElement('template')
    t.innerHTML = s
    const walk = node => {
      for (const el of Array.from(node.children)) {
        const tag = el.tagName.toLowerCase()
        if (BAD_TAGS.has(tag)) { el.remove(); continue }
        for (const a of Array.from(el.attributes)) {
          const name = a.name.toLowerCase()
          const val = a.value
          if (name.startsWith('on') || name == 'srcdoc') { el.removeAttribute(a.name); continue }
          if (URL_ATTRS.has(name) && BAD_URL.test(val)) { el.removeAttribute(a.name); continue }
          if (name == 'style' && /expression\s*\(|javascript:|url\s*\(\s*['"]?\s*javascript:/i.test(val)) el.removeAttribute(a.name)
        }
        walk(el)
      }
    }
    walk(t.content)
    return t.innerHTML
  } catch {
    return ''
  }
}
