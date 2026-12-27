// Pure flashcard data model and scheduling glue. No React here: the store,
// import/export and tests all use these functions.
import { newFlashcardFields } from '../../lib/scheduler/index.js'
import { rendersWithFields, clozeNumbers } from '../template-engine/index.js'

// The scheduler's fresh-card fields are part of the flashcard model too.
export { newFlashcardFields }

// Anki 26.11's stock note types (Basic, the three Basic variants and Cloze),
// with the same fields, templates and CSS as a fresh Anki collection.
const STOCK_CSS = '.card {\n    font-family: arial;\n    font-size: 20px;\n    line-height: 1.5;\n    text-align: center;\n    color: black;\n    background-color: white;\n}\n'
const CLOZE_CSS = STOCK_CSS + '.cloze {\n    font-weight: bold;\n    color: blue;\n}\n.nightMode .cloze {\n    color: lightblue;\n}\n'
const CARD1 = { name: 'Card 1', ord: 0, qfmt: '{{Front}}', afmt: '{{FrontSide}}\n\n<hr id=answer>\n\n{{Back}}' }
const CARD2 = { name: 'Card 2', ord: 1, qfmt: '{{Back}}', afmt: '{{FrontSide}}\n\n<hr id=answer>\n\n{{Front}}' }

export const BUILTIN_NOTE_TYPES = () => [
  {
    id: 1000000001, name: 'Basic', type: 'standard',
    fields: [{ name: 'Front', ord: 0 }, { name: 'Back', ord: 1 }],
    templates: [{ ...CARD1 }], css: STOCK_CSS, sortField: 0,
  },
  {
    id: 1000000002, name: 'Basic (and reversed card)', type: 'standard',
    fields: [{ name: 'Front', ord: 0 }, { name: 'Back', ord: 1 }],
    templates: [{ ...CARD1 }, { ...CARD2 }], css: STOCK_CSS, sortField: 0,
  },
  {
    id: 1000000003, name: 'Basic (optional reversed card)', type: 'standard',
    fields: [{ name: 'Front', ord: 0 }, { name: 'Back', ord: 1 }, { name: 'Add Reverse', ord: 2 }],
    templates: [
      { ...CARD1 },
      { name: 'Card 2', ord: 1, qfmt: '{{#Add Reverse}}{{Back}}{{/Add Reverse}}', afmt: '{{FrontSide}}\n\n<hr id=answer>\n\n{{Front}}' },
    ],
    css: STOCK_CSS, sortField: 0,
  },
  {
    id: 1000000004, name: 'Basic (type in the answer)', type: 'standard',
    fields: [{ name: 'Front', ord: 0 }, { name: 'Back', ord: 1 }],
    templates: [{ name: 'Card 1', ord: 0, qfmt: '{{Front}}\n\n{{type:Back}}', afmt: '{{Front}}\n\n<hr id=answer>\n\n{{type:Back}}' }],
    css: STOCK_CSS, sortField: 0,
  },
  {
    id: 1000000005, name: 'Cloze', type: 'cloze',
    fields: [{ name: 'Text', ord: 0 }, { name: 'Back Extra', ord: 1 }],
    templates: [{ name: 'Cloze', ord: 0, qfmt: '{{cloze:Text}}', afmt: '{{cloze:Text}}<br>\n{{Back Extra}}' }],
    css: CLOZE_CSS, sortField: 0,
  },
]

export const DEFAULT_FC_CFG = {
  newPerDay: 20, revPerDay: 200, ttsVoice: '', ttsRate: 0.8, ttsAuto: true,
}

export const newGuid = (rng = Math.random) => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!#$%&()*+,-./:;<=>?@[]^_`{|}~'
  let s = ''
  for (let i = 0; i < 10; i++) s += chars[Math.floor(rng() * chars.length) % chars.length]
  return s
}

export const clampCap = (v, fallback, max = 9999) => {
  const n = Math.round(+v)
  return Number.isFinite(n) && n >= 0 ? Math.min(max, n) : fallback
}

// A saved review session is valid only on the day it was saved, so no stale queue is offered later.
export function liveSession(fc, deckId, now = new Date()) {
  const key = deckId == null ? 'all' : String(deckId)
  const stored = fc?.sessions && typeof fc.sessions == 'object' ? fc.sessions : {}
  const candidates = [stored[key], fc?.session].filter(Boolean)
  for (const s of candidates) {
    if (!s?.ids?.length || (s.deckId ?? null) !== (deckId ?? null)) return null
    if (new Date(s.at).toDateString() === now.toDateString()) return s
  }
  return null
}

export function normalizeFc(fc) {
  const src = fc && typeof fc === 'object' ? fc : {}
  const cfg = { ...DEFAULT_FC_CFG, ...(src.cfg || {}) }
  cfg.newPerDay = clampCap(cfg.newPerDay, DEFAULT_FC_CFG.newPerDay)
  cfg.revPerDay = clampCap(cfg.revPerDay, DEFAULT_FC_CFG.revPerDay)
  const rate = Number(cfg.ttsRate)
  cfg.ttsRate = Number.isFinite(rate) && rate > 0 ? Math.min(2, Math.max(0.25, rate)) : DEFAULT_FC_CFG.ttsRate
  cfg.ttsAuto = cfg.ttsAuto !== false
  cfg.ttsVoice = typeof cfg.ttsVoice === 'string' ? cfg.ttsVoice : ''
  const deckGroups = []
  for (const g of Array.isArray(src.deckGroups) ? src.deckGroups : []) {
    if (!g || typeof g !== 'object' || g.id == null) continue
    if (deckGroups.some(x => String(x.id) === String(g.id))) continue
    deckGroups.push({ id: g.id, name: String(g.name ?? '').trim() || 'Group', collapsed: !!g.collapsed })
  }
  const groupRef = id => (id == null ? null : deckGroups.find(g => String(g.id) === String(id)) || null)
  const decks = Array.isArray(src.decks) && src.decks.length
    ? src.decks.map(d => ({
      id: d.id, name: String(d.name || 'Default'),
      cfg: { newPerDay: d.cfg?.newPerDay ?? null, revPerDay: d.cfg?.revPerDay ?? null },
      ankiExtra: d.ankiExtra || null, groupId: groupRef(d.groupId)?.id ?? null,
    }))
    : [{ id: 1, name: 'Default', cfg: { newPerDay: null, revPerDay: null }, ankiExtra: null, groupId: null }]
  const noteTypes = Array.isArray(src.noteTypes) && src.noteTypes.length ? src.noteTypes.slice() : []
  // Anki always ships its stock note types; add any that are missing by name.
  for (const stock of BUILTIN_NOTE_TYPES()) {
    if (!noteTypes.some(t => String(t?.name || '').toLowerCase() === stock.name.toLowerCase())) noteTypes.push(stock)
  }
  // New cards carry their Anki position (the order new cards are shown in).
  // Cards saved before this field existed get one, so their order stays stable.
  const cards = Array.isArray(src.cards) ? src.cards.map(c => (c && typeof c === 'object' ? { ...c } : c)) : []
  let maxPos = 0
  for (const c of cards) { const p = +c?.position; if (Number.isFinite(p) && p > maxPos) maxPos = p }
  for (const c of cards) {
    if (!c || typeof c !== 'object') continue
    const isNew = !c.fsrsState?.state && !c.lastReviewedAt && !(+c.reps > 0)
    if (isNew && !Number.isFinite(+c.position)) { maxPos += 1; c.position = maxPos }
  }
  // An unfinished review session waits for the user, so it survives a page change or a restart.
  const readSession = rs => (rs && Array.isArray(rs.ids) && rs.ids.length && Number.isFinite(+rs.at))
    ? { deckId: rs.deckId ?? null, ids: rs.ids.slice(), done: +rs.done || 0, at: +rs.at }
    : null
  const session = readSession(src.session)
  const sessions = {}
  if (src.sessions && typeof src.sessions === 'object' && !Array.isArray(src.sessions)) {
    for (const [key, value] of Object.entries(src.sessions)) {
      const s = readSession(value)
      if (s) sessions[key] = s
    }
  }
  // Older files keep one session; make it visible in the per-deck map too.
  if (session) {
    const key = session.deckId == null ? 'all' : String(session.deckId)
    if (!sessions[key]) sessions[key] = session
  }
  return {
    ...(session ? { session } : {}),
    ...(Object.keys(sessions).length ? { sessions } : {}),
    decks,
    deckGroups,
    noteTypes,
    notes: Array.isArray(src.notes) ? src.notes : [],
    cards,
    reviewLogs: Array.isArray(src.reviewLogs) ? src.reviewLogs : [],
    media: Array.isArray(src.media) ? src.media : [],
    dayLog: src.dayLog && typeof src.dayLog == 'object' ? { day: src.dayLog.day || '', byDeck: src.dayLog.byDeck || {} } : { day: '', byDeck: {} },
    ankiExtra: src.ankiExtra && typeof src.ankiExtra == 'object' ? src.ankiExtra : {},
    cfg,
  }
}

export const deckName = (fc, id) => fc.decks.find(d => d.id == id)?.name || 'Default'
export const deckChildrenIds = (fc, deckId) => {
  const root = fc.decks.find(d => d.id == deckId)
  if (!root) return [deckId]
  const prefix = root.name + '::'
  return fc.decks.filter(d => d.id == deckId || d.name === root.name || d.name.startsWith(prefix)).map(d => d.id)
}
export const deckDepth = name => String(name).split('::').length

// Anki's deck order: alphabetical preorder by name parts, a parent before its
// children and siblings in name order.
export const compareDeckNames = (a, b) => {
  const as = String(a || '').split('::'), bs = String(b || '').split('::')
  const n = Math.min(as.length, bs.length)
  for (let i = 0; i < n; i++) {
    const c = as[i].localeCompare(bs[i], undefined, { sensitivity: 'base' })
    if (c) return c
  }
  return as.length - bs.length
}

// Next free new-card position: after the highest position in the deck state.
export const nextNewPosition = fc => {
  let max = 0
  for (const c of fc?.cards || []) { const p = +c?.position; if (Number.isFinite(p) && p > max) max = p }
  return max + 1
}

export const fieldsOf = nt => (nt.fields || []).slice().sort((a, b) => (a.ord ?? 0) - (b.ord ?? 0)).map(f => (typeof f === 'string' ? f : f.name))
export function fieldsObject(nt, note) {
  const names = fieldsOf(nt)
  const out = {}
  names.forEach((n, i) => { out[n] = String(note.fields?.[i] ?? '') })
  return out
}
export const noteTypeOf = (fc, note) => fc.noteTypes.find(t => t.id == note?.noteTypeId) || null
export const noteOfCard = (fc, card) => fc.notes.find(n => n.id == card?.noteId) || null
export const templateOfCard = (fc, card) => {
  const note = noteOfCard(fc, card)
  const nt = noteTypeOf(fc, note)
  return { note, nt, template: nt?.templates?.[card?.templateIndex || 0] || null }
}

// Template indexes that produce a card, following Anki 26.11: a normal note
// type makes a card for each template whose question renders with the note's
// non-empty fields ({{#F}} / {{^F}} blocks count only with the fields inside
// them); a cloze note type makes one card per cloze number. A note always
// keeps at least card 0, as Anki's ensure_not_empty does.
export function cardsForNote(fc, note) {
  const nt = noteTypeOf(fc, note)
  if (!nt) return []
  const fields = fieldsObject(nt, note)
  if (nt.type === 'cloze') {
    const nums = clozeNumbers(fields)
    return nums.length ? nums.map(n => n - 1) : [0]
  }
  const ctx = {
    fields, tags: note.tags || [], deck: deckName(fc, note.deckId || 1),
    typeName: nt.name || '', cardName: '', cardFlag: 'flag0',
  }
  const ords = []
  for (let i = 0; i < (nt.templates || []).length; i++) {
    if (rendersWithFields(nt.templates[i], { ...ctx, cardName: nt.templates[i].name || `Card ${i + 1}` })) ords.push(i)
  }
  return ords.length ? ords : [0]
}

// Add or remove the note's cards after a note edit. Existing cards keep their
// scheduling state; new template fronts get fresh FSRS cards.
export function syncNoteCards(fc, note, opts = {}) {
  const want = cardsForNote(fc, note)
  fc.cards = fc.cards.filter(c => !(c.noteId == note.id && !want.includes(c.templateIndex)))
  const have = new Set(fc.cards.filter(c => c.noteId == note.id).map(c => c.templateIndex))
  for (const ord of want) {
    if (have.has(ord)) continue
    const id = opts.newId ? opts.newId() : Date.now() + fc.cards.length + 1
    fc.cards.push({
      id, noteId: note.id, templateIndex: ord, deckId: note.deckId || 1,
      suspended: false, buried: false, position: nextNewPosition(fc),
      ...newFlashcardFields(opts.now || new Date(), opts.cfg || fc.cfg),
    })
  }
}

let _lastId = 0
// Date-injectable, collision-free numeric id generator (millisecond ids like Anki).
export const makeIdGen = (now = () => Date.now()) => () => {
  const t = Math.max(Math.floor(+now()), _lastId + 1)
  _lastId = t
  return t
}

export function nextFreeId(used, now = Date.now()) {
  let id = Math.max(Math.floor(+now), _lastId + 1)
  while (used.has(id)) id++
  _lastId = id
  return id
}
