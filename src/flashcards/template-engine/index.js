// A small Anki template renderer: fields, special fields, conditionals, cloze,
// hint/text/type/furigana filters and {{tts lang speed=N:Field}}. It returns HTML
// plus the list of TTS directives so the UI can play them in order with one engine.
// Markup follows Anki 26.11 (cloze spans, hint link + hidden div, ruby tags).
import { escapeHtml, sanitizeHtml, stripHtml } from './html.js'

export const normLang = l => String(l || 'en-US').replace(/_/g, '-')

// {{tts en_US speed=0.8:Say1}} -> { lang, rate, field }
export function parseTtsToken(inner) {
  const m = /^tts\s+([^\s:]+)((?:\s+[\w-]+=\S+)*)\s*:\s*(.*)$/i.exec(inner.trim())
  if (!m) return null
  const opts = {}
  for (const part of (m[2] || '').trim().split(/\s+/)) {
    const eq = part.indexOf('=')
    if (eq > 0) opts[part.slice(0, eq).toLowerCase()] = part.slice(eq + 1)
  }
  const rate = Number(opts.speed)
  return { lang: normLang(m[1]), rate: Number.isFinite(rate) && rate > 0 ? Math.min(3, Math.max(0.25, rate)) : null, field: (m[3] || '').trim() }
}

// ---------- cloze (same tokenizer and markup as Anki's cloze.rs) ----------

const CLOZE_OPEN = /^\{\{c([\d,]+)::/

function tokenizeCloze(src) {
  const out = []
  let i = 0
  while (i < src.length) {
    const open = src.indexOf('{{c', i)
    const close = src.indexOf('}}', i)
    let pos = -1, kind = ''
    if (open >= 0) {
      const m = CLOZE_OPEN.exec(src.slice(open))
      if (m) { pos = open; kind = 'open' }
    }
    if (close >= 0 && (pos < 0 || close < pos)) { pos = close; kind = 'close' }
    if (pos < 0) { out.push({ t: 'text', v: src.slice(i) }); break }
    if (pos > i) out.push({ t: 'text', v: src.slice(i, pos) })
    if (kind === 'open') {
      const m = CLOZE_OPEN.exec(src.slice(pos))
      const ords = m[1].split(',').map(s => parseInt(s, 10)).filter(n => Number.isFinite(n))
      out.push({ t: 'open', ords })
      i = pos + m[0].length
    } else {
      out.push({ t: 'close' })
      i = pos + 2
    }
  }
  return out
}

// Parse a field into text and cloze nodes. Nested clozes are kept up to 10 deep;
// the first "::" inside a cloze starts its hint (as in Anki).
function parseClozes(value) {
  const root = []
  const stack = []
  const push = node => (stack.length ? stack[stack.length - 1].nodes : root).push(node)
  for (const tok of tokenizeCloze(String(value == null ? '' : value))) {
    if (tok.t === 'open') {
      if (stack.length < 10) stack.push({ ords: tok.ords, nodes: [], hint: null })
    } else if (tok.t === 'text') {
      let text = tok.v
      if (stack.length) {
        const c = stack[stack.length - 1]
        if (!text.startsWith('image-occlusion:')) {
          const idx = text.indexOf('::')
          if (idx >= 0) { c.hint = text.slice(idx + 2); text = text.slice(0, idx) }
        }
        c.nodes.push({ text })
      } else root.push({ text })
    } else if (stack.length) {
      push({ cloze: stack.pop() })
    } else {
      root.push({ text: '}}' })
    }
  }
  return root
}

const ordsStr = ords => ords.join(',')

function renderClozeNodes(nodes, ord, showAnswer) {
  let out = ''
  for (const n of nodes) {
    if (n.text != null) out += n.text
    else out += renderCloze(n.cloze, ord, showAnswer)
  }
  return out
}

function renderCloze(c, ord, showAnswer) {
  const active = c.ords.includes(ord)
  const inner = renderClozeNodes(c.nodes, ord, showAnswer)
  const ords = ordsStr(c.ords)
  if (active && !showAnswer) {
    return `<span class="cloze" data-cloze="${escapeHtml(inner)}" data-ordinal="${ords}">[${c.hint != null ? c.hint : '...'}]</span>`
  }
  if (active) return `<span class="cloze" data-ordinal="${ords}">${inner}</span>`
  return `<span class="cloze-inactive" data-ordinal="${ords}">${inner}</span>`
}

// Apply cloze deletion to a field for the card at zero-based ord.
export function applyCloze(value, ord = 0, showAnswer = false) {
  return renderClozeNodes(parseClozes(value), ord + 1, showAnswer)
}

// Only the active cloze's text (Anki's {{cloze-only:Field}} filter): each
// active cloze gives its hint on the question and its text on the answer,
// joined with ", " (nested active clozes included).
function clozeOnly(value, ord, showAnswer) {
  const target = ord + 1
  const out = []
  const clozedText = c => c.nodes.map(n => (n.text != null ? n.text : clozedText(n.cloze))).join('')
  const walk = node => {
    if (node.text != null) return
    const c = node.cloze
    if (c.ords.includes(target)) out.push(showAnswer ? clozedText(c) : (c.hint != null ? c.hint : '...'))
    for (const n of c.nodes) walk(n)
  }
  for (const n of parseClozes(value)) walk(n)
  return out.join(', ')
}

// All cloze numbers present in a note (1-based). A cloze note makes one card per number.
export function clozeNumbers(fields) {
  const set = new Set()
  const walk = nodes => {
    for (const n of nodes) {
      if (n.text != null) continue
      for (const o of n.cloze.ords) if (o !== 0) set.add(o)
      walk(n.cloze.nodes)
    }
  }
  for (const v of Object.values(fields || {})) walk(parseClozes(v))
  return Array.from(set).sort((a, b) => a - b)
}

export const isClozeTemplate = (noteType, template) => noteType?.type === 'cloze' || noteType?.type === 1 || /\{\{c[\d,]+::/.test(String(template?.qfmt || ''))

// ---------- filters ----------

const FURIGANA = / ?([^ >]+?)\[(.+?)\]/g
const rubyFilter = (value, kind) => String(value == null ? '' : value).replace(/&nbsp;/g, ' ').replace(FURIGANA, (m, kanji, kana) => {
  if (kana.startsWith('sound:')) return m
  if (kind === 'kana') return kana
  if (kind === 'kanji') return kanji
  return `<ruby><rb>${kanji}</rb><rt>${kana}</rt></ruby>`
})

// A stable 64-bit FNV-1a hash in hex, for the hint's DOM id.
function hashId(text) {
  let h = 0xcbf29ce484222325n
  for (let i = 0; i < text.length; i++) {
    h ^= BigInt(text.charCodeAt(i))
    h = (h * 0x100000001b3n) & 0xffffffffffffffffn
  }
  return h.toString(16).padStart(16, '0')
}

// {{hint:Field}} -> a clickable field name plus a hidden div (Anki's markup).
// The inline onclick is dropped by the sanitizer; CardView toggles the div.
function hintFilter(text, fieldName) {
  if (String(text).trim() === '') return text
  const id = hashId(`${text}\u0000${fieldName}`)
  return `<a class="hint" href="#" data-hint="hint${id}" draggable="false">${escapeHtml(fieldName)}</a><div id="hint${id}" class="hint" style="display: none">${text}</div>`
}

// Anki's field_is_empty: only whitespace and empty <br>/<div> tags count as empty.
const EMPTY_FIELD = /^(?:\s|<\/?(?:br|div)\s*\/?>)*$/i
const isEmptyValue = v => EMPTY_FIELD.test(String(v == null ? '' : v))

// ---------- template nodes and card generation (Anki's template_is_empty) ----------

// Parse a template into the node kinds Anki's card generation and req care
// about: field replacements (with or without filters), {{#F}} and {{^F}} blocks.
// Normal text and HTML comments are ignored.
export function parseTemplateNodes(src) {
  const root = []
  const stack = [root]
  let i = 0
  const text = String(src == null ? '' : src)
  while (i < text.length) {
    const start = text.indexOf('{{', i)
    const comment = text.indexOf('<!--', i)
    if (comment >= 0 && (start < 0 || comment < start)) {
      const endC = text.indexOf('-->', comment + 4)
      if (endC < 0) break
      i = endC + 3
      continue
    }
    if (start < 0) break
    const end = text.indexOf('}}', start + 2)
    if (end < 0) break
    const inner = text.slice(start + 2, end).trim()
    i = end + 2
    if (!inner) continue
    const sigil = inner[0]
    if ((sigil === '#' || sigil === '^') && inner.length > 1) {
      const node = { type: sigil === '#' ? 'cond' : 'neg', key: inner.slice(1).trim(), children: [] }
      stack[stack.length - 1].push(node)
      stack.push(node.children)
      continue
    }
    if (sigil === '/') { if (stack.length > 1) stack.pop(); continue }
    const key = inner.includes(':') ? inner.slice(inner.lastIndexOf(':') + 1).trim() : inner
    stack[stack.length - 1].push({ type: 'rep', key })
  }
  return root
}

// Anki's template_is_empty: text is ignored; a replacement is non-empty when its
// field is in the non-empty set; a conditional only counts when its key is set;
// a negated conditional counts its children unless checkNegated and the key is set.
export function templateIsEmpty(nonempty, nodes, checkNegated) {
  for (const n of nodes) {
    if (n.type === 'rep') { if (nonempty.has(n.key)) return false }
    else if (n.type === 'cond') {
      if (!nonempty.has(n.key)) continue
      if (!templateIsEmpty(nonempty, n.children, checkNegated)) return false
    } else {
      if (checkNegated && nonempty.has(n.key)) continue
      if (!templateIsEmpty(nonempty, n.children, checkNegated)) return false
    }
  }
  return true
}

// Does this template make a card for the note? Anki's renders_with_fields:
// the non-empty set holds the note's non-empty fields plus the special fields
// (Tags only when the note has tags), and negated conditionals are checked.
export function rendersWithFields(tmpl, ctx = {}) {
  const nonempty = new Set()
  const fields = ctx.fields || {}
  for (const [k, v] of Object.entries(fields)) if (!isEmptyValue(v)) nonempty.add(k)
  const names = new Set(Object.keys(fields).map(k => k.toLowerCase()))
  for (const sp of ['Card', 'CardFlag', 'Deck', 'Subdeck', 'Type']) if (!names.has(sp.toLowerCase())) nonempty.add(sp)
  if ((ctx.tags || []).length && !names.has('tags')) nonempty.add('Tags')
  return !templateIsEmpty(nonempty, parseTemplateNodes(tmpl?.qfmt), true)
}

// Special fields Anki adds to every card (template.py): Tags, Type, Deck,
// Subdeck, Card, CardFlag and FrontSide. They also work in conditionals.
function specialField(name, ctx) {
  switch (String(name || '').toLowerCase()) {
    case 'tags': return (ctx.tags || []).join(' ')
    case 'type': return ctx.typeName || ''
    case 'deck': return ctx.deck || ''
    case 'subdeck': return String(ctx.deck || '').split('::').pop()
    case 'card': return ctx.cardName || ''
    case 'cardflag': return ctx.cardFlag || ''
    case 'frontside': return ctx.frontSideHtml != null ? String(ctx.frontSideHtml) : ''
    default: return null
  }
}

function makeFieldLookup(fields, ctx) {
  const map = new Map()
  for (const [k, v] of Object.entries(fields || {})) map.set(k.toLowerCase(), { name: k, value: String(v == null ? '' : v) })
  return name => {
    const special = specialField(name, ctx)
    if (special != null) return { name, value: special }
    return map.get(String(name || '').toLowerCase()) || { name, value: '' }
  }
}

// Render one template string. `state` carries the TTS counter and collected list
// so the answer can continue numbering after the question's buttons.
function renderTemplate(tmpl, ctx, state) {
  const src = String(tmpl == null ? '' : tmpl)
  const lookup = makeFieldLookup(ctx.fields, ctx)
  let out = ''
  let i = 0
  while (i < src.length) {
    const start = src.indexOf('{{', i)
    const comment = src.indexOf('<!--', i)
    if (comment >= 0 && (start < 0 || comment < start)) {
      const endC = src.indexOf('-->', comment + 4)
      if (endC < 0) { out += src.slice(i); break }
      out += src.slice(i, endC + 3)
      i = endC + 3
      continue
    }
    if (start < 0) { out += src.slice(i); break }
    const end = src.indexOf('}}', start + 2)
    if (end < 0) { out += src.slice(i); break }
    out += src.slice(i, start)
    const inner = src.slice(start + 2, end).trim()
    i = end + 2
    if (!inner) continue
    const sigil = inner[0]
    if ((sigil === '#' || sigil === '^') && inner.length > 1 && !inner.includes(':')) {
      const name = inner.slice(1).trim()
      const close = findClose(src, i, name)
      if (!close) continue
      const body = src.slice(i, close.start)
      i = close.end
      const f = lookup(name)
      const cond = !isEmptyValue(f.value)
      if (sigil === '#' ? cond : !cond) out += renderTemplate(body, ctx, state)
      continue
    }
    if (sigil === '/') continue
    out += renderToken(inner, ctx, state, lookup)
  }
  return out
}

// Find the matching {{/name}} for a block, respecting nested blocks of the same name.
function findClose(src, from, name) {
  const re = /\{\{\s*([#^/])\s*([^{}]+?)\s*\}\}/g
  re.lastIndex = from
  let depth = 1
  let m
  while ((m = re.exec(src))) {
    if (m[2].trim().toLowerCase() !== name.toLowerCase()) continue
    if (m[1] === '/') { depth--; if (!depth) return { start: m.index, end: m.index + m[0].length } }
    else depth++
  }
  return null
}

function renderToken(inner, ctx, state, lookup) {
  // TTS directive: button + text extracted from the field with HTML stripped.
  const tts = parseTtsToken(inner)
  if (tts) {
    const f = lookup(tts.field)
    const text = stripHtml(f.value)
    if (!text) return ''
    const index = state.tts.length
    state.tts.push({ lang: tts.lang, rate: tts.rate, text, field: f.name })
    return `<button type="button" class="fc-tts" data-tts-index="${index}" aria-label="Play audio" title="Play audio">🔊</button>`
  }
  const colon = inner.indexOf(':')
  if (colon > 0) {
    const filter = inner.slice(0, colon).trim().toLowerCase()
    const arg = inner.slice(colon + 1).trim()
    const f = lookup(arg)
    if (filter === 'cloze') return applyCloze(f.value, ctx.clozeOrd || 0, !!ctx.showAnswer)
    if (filter === 'cloze-only') return clozeOnly(f.value, ctx.clozeOrd || 0, !!ctx.showAnswer)
    if (filter === 'hint') return hintFilter(f.value, f.name)
    if (filter === 'text') return escapeHtml(stripHtml(f.value))
    if (filter === 'furigana' || filter === 'kana' || filter === 'kanji') return rubyFilter(f.value, filter)
    if (filter === 'type' || filter === 'type-cloze' || filter === 'type-nc' || filter === 'type-ci') {
      if (ctx.showAnswer) {
        const answer = stripHtml(f.value)
        const typed = ctx.typed && ctx.typed[f.name]
        if (typed == null || typed === '') return `<div class="fc-type-answer" data-field="${escapeHtml(f.name)}">${escapeHtml(answer)}</div>`
        const ok = String(typed).trim().toLowerCase() === answer.trim().toLowerCase()
        return `<div class="fc-type-result ${ok ? 'ok' : 'bad'}" data-field="${escapeHtml(f.name)}">${escapeHtml(answer)} <span class="fc-type-mark">${ok ? '✓' : '✗'}</span></div>`
      }
      return `<input type="text" class="fc-type" data-field="${escapeHtml(f.name)}" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="${escapeHtml(f.name)}">`
    }
  }
  const low = inner.toLowerCase()
  if (low === 'frontside') return ctx.frontSideHtml != null ? String(ctx.frontSideHtml) : ''
  if (low === 'tags' || low === 'deck' || low === 'subdeck' || low === 'type' || low === 'card' || low === 'cardflag') {
    return escapeHtml(specialField(low, ctx))
  }
  const f = lookup(inner)
  if (ctx.isCloze) return applyCloze(f.value, ctx.clozeOrd || 0, !!ctx.showAnswer)
  return f.value
}

// Render the question or the answer of one card. `front` is an optional already
// rendered question ({html, tts}) reused by the answer so its buttons keep the
// same indexes and its TTS lines are not played twice.
export function renderCard({ template, noteType, fields, tags = [], deck = '', cardOrd = 0, showAnswer = false, front = null, typed = null, cardFlag = '' }) {
  if (!template) return { html: '', tts: [], autoTts: [], ownTts: [] }
  const isCloze = isClozeTemplate(noteType, template)
  const base = {
    fields: fields || {}, tags: tags || [], deck, typeName: noteType?.name || '', cardName: template.name || '',
    isCloze, clozeOrd: cardOrd, showAnswer: false, typed, cardFlag: cardFlag || 'flag0',
  }
  const q = front || (() => {
    const state = { tts: [] }
    const html = sanitizeHtml(renderTemplate(template.qfmt, { ...base, showAnswer: false, clozeOrd: cardOrd }, state))
    return { html, tts: state.tts }
  })()
  if (!showAnswer) return { html: q.html, tts: q.tts, autoTts: q.tts, ownTts: q.tts }
  // The answer's {{tts}} buttons continue the numbering from the question, and
  // the combined list is what the review screen indexes when a button is clicked.
  // autoTts still carries only the answer's own lines for autoplay.
  const introCount = q.tts.length
  const state = { tts: q.tts.slice() }
  const own = sanitizeHtml(renderTemplate(template.afmt, {
    // Mark the copied question side so its own sounds are not played a second
    // time when the answer appears (Anki only auto-plays new answer audio).
    ...base, showAnswer: true, frontSideHtml: `<div data-frontside>${q.html}</div>`,
  }, state))
  const ownTts = state.tts.slice(introCount)
  return { html: own, tts: state.tts, autoTts: ownTts, ownTts }
}
