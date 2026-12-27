// Build an Anki .apkg (schema 11) from the flashcard state.
// Runs in the import/export worker too, so it only touches plain JS, sql.js and fflate.
import { zipSync, strToU8 } from 'fflate'
import { loadSql } from './read.js'
import { SCHEMA_V11 } from './schema.js'
import { ankiChecksum } from './sha1.js'
import { stripHtml } from '../template-engine/html.js'
import { parseTemplateNodes, templateIsEmpty } from '../template-engine/index.js'
import { fieldsOf, deckChildrenIds } from '../store/model.js'
import { exportCardSchedule } from './schedule.js'
import { base64ToBytes as base64Bytes } from './media.js'

const LATEX_PRE = '\\documentclass[12pt]{article}\n\\special{papersize=3in,5in}\n\\usepackage[utf8]{inputenc}\n\\usepackage{amssymb,amsmath}\n\\pagestyle{empty}\n\\setlength{\\parindent}{0in}\n\\begin{document}\n'
const LATEX_POST = '\\end{document}'
export const FIELD_SEP = '\x1f'

const pad = n => String(n).padStart(2, '0')
export const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const dayNum = iso => Math.round(new Date(iso + 'T00:00').getTime() / 86400000)
const sec = d => Math.floor(new Date(d).getTime() / 1000)

// The collection's creation day: Anki stores review due dates as days since this
// day, so keeping the original day (when the imported package had one) keeps the
// schedule of the source package meaningful.
export function crtOf(fc, now = new Date()) {
  const raw = +fc?.ankiExtra?.col?.crt || 0
  const day = raw > 0 ? isoOf(new Date(raw * 1000)) : isoOf(now)
  return Math.floor(new Date(day + 'T00:00').getTime() / 1000)
}

// Anki's `req` (ParsedTemplate::requirements): a field that alone makes the
// template render gives "any"; otherwise the fields that cannot be removed
// without emptying the template give "all"; otherwise "none".
export function computeReq(nt, templates = nt?.templates || []) {
  const names = fieldsOf(nt)
  return templates.map((t, i) => {
    const nodes = parseTemplateNodes(t.qfmt)
    const renders = set => !templateIsEmpty(set, nodes, false)
    const any = []
    for (let ord = 0; ord < names.length; ord++) {
      if (renders(new Set([names[ord]]))) any.push(ord)
    }
    if (any.length) return [i, 'any', any]
    const all = new Set(names)
    const ords = new Set(names.map((_, k) => k))
    for (let ord = 0; ord < names.length; ord++) {
      all.delete(names[ord])
      if (renders(all)) ords.delete(ord)
      all.add(names[ord])
    }
    if (ords.size && renders(all)) return [i, 'all', [...ords].sort((a, b) => a - b)]
    return [i, 'none', []]
  })
}

// Anki 26.11's default deck config (col.decks.config_dict_for_deck_id(1)).
export const DEFAULT_DCONF = () => ({
  1: {
    id: 1, mod: 0, name: 'Default', usn: 0, maxTaken: 60, autoplay: true, timer: 0, replayq: true,
    new: { bury: false, delays: [1, 10], initialFactor: 2500, ints: [1, 4, 0], order: 1, perDay: 20 },
    rev: { bury: false, ease4: 1.3, ivlFct: 1, maxIvl: 36500, perDay: 200, hardFactor: 1.2 },
    lapse: { delays: [10], leechAction: 1, leechFails: 8, minInt: 1, mult: 0 },
    dyn: false, newMix: 0, newPerDayMinimum: 0, interdayLearningMix: 0, reviewOrder: 0,
    newSortOrder: 0, newGatherPriority: 0, buryInterdayLearning: false,
    fsrsWeights: [], fsrsParams5: [], fsrsParams6: [], desiredRetention: 0.9,
    ignoreRevlogsBeforeDate: '', easyDaysPercentages: [1, 1, 1, 1, 1, 1, 1],
    stopTimerOnAnswer: false, secondsToShowQuestion: 0, secondsToShowAnswer: 0,
    questionAction: 0, answerAction: 0, waitForAudio: true, sm2Retention: 0.9, weightSearch: '',
  },
})

export const DEFAULT_CONF = () => ({
  activeDecks: [1], addToCur: true, collapseTime: 1200, curDeck: 1, curModel: null,
  dueCounts: true, estTimes: true, newBury: false, newSpread: 0, nextPos: 1,
  sortBackwards: false, sortType: 'noteFld', timeLim: 0,
})

export function modelJson(nt, modelId, deckId, nowSec = Math.floor(Date.now() / 1000)) {
  const extra = nt.ankiExtra || {}
  const fields = (nt.fields || []).slice().sort((a, b) => (a.ord ?? 0) - (b.ord ?? 0))
  const templates = (nt.templates || []).slice().sort((a, b) => (a.ord ?? 0) - (b.ord ?? 0))
  return {
    ...extra,
    id: modelId, name: nt.name || 'Note type', type: nt.type === 'cloze' ? 1 : 0,
    mod: +extra.mod || nowSec, usn: -1, did: +deckId || 1,
    flds: fields.map((f, i) => ({ ...(f.ankiExtra || {}), name: f.name, ord: i })),
    tmpls: templates.map((t, i) => ({ ...(t.ankiExtra || {}), name: t.name || `Card ${i + 1}`, ord: i, qfmt: t.qfmt || '', afmt: t.afmt || '' })),
    css: nt.css || '', sortf: +nt.sortField || 0,
    req: computeReq(nt, templates),
    latexPre: extra.latexPre || LATEX_PRE, latexPost: extra.latexPost || LATEX_POST,
    latexsvg: !!extra.latexsvg, tags: extra.tags || [], vers: extra.vers || [],
  }
}

export function deckJson(deck, nowSec = Math.floor(Date.now() / 1000)) {
  const extra = deck.ankiExtra || {}
  return {
    ...extra,
    id: +deck.id, name: deck.name, conf: +extra.conf || 1, dyn: 0, desc: extra.desc || '',
    mod: +extra.mod || nowSec, usn: -1, collapsed: !!extra.collapsed,
    newToday: extra.newToday || [0, 0], revToday: extra.revToday || [0, 0],
    lrnToday: extra.lrnToday || [0, 0], timeToday: extra.timeToday || [0, 0],
    extendNew: extra.extendNew || 0, extendRev: extra.extendRev || 50,
  }
}

// Which notes, cards and decks go into the package.
export function pickExport(fc, deckIds = null) {
  const ids = deckIds && deckIds.length ? new Set(deckIds.flatMap(id => deckChildrenIds(fc, id))) : null
  const cards = (fc.cards || []).filter(c => !ids || ids.has(c.deckId))
  const noteIds = new Set(cards.map(c => c.noteId))
  const notes = (fc.notes || []).filter(n => noteIds.has(n.id))
  const usedDecks = new Set(cards.map(c => c.deckId))
  if (!usedDecks.size) usedDecks.add(1)
  return { cards, notes, usedDecks }
}

const allParents = name => {
  const parts = String(name || '').split('::').filter(Boolean)
  return parts.map((_, i) => parts.slice(0, i + 1).join('::'))
}

// Build the .apkg bytes: schema 11 tables, JSON models/decks/dconf/conf, media.
export async function buildApkg(fc, opts = {}) {
  const { wasmBinary, now = new Date(), includeScheduling = true, includeMedia = true, deckIds = null, progress = null } = opts
  const SQL = await loadSql(wasmBinary)
  const db = new SQL.Database()
  db.run(SCHEMA_V11)
  const nowSec = Math.floor(+now / 1000), nowMs = +now
  const crt = crtOf(fc, now)
  const crtDay = dayNum(isoOf(new Date(crt * 1000)))
  const { cards, notes, usedDecks } = pickExport(fc, deckIds)

  // ---- decks: the used ones, their parents, and Default ----
  const byName = new Map((fc.decks || []).map(d => [d.name, d]))
  const deckSet = new Map()
  for (const d of fc.decks || []) if (usedDecks.has(d.id)) deckSet.set(d.id, d)
  for (const d of [...deckSet.values()]) {
    for (const p of allParents(d.name)) {
      const parent = byName.get(p)
      if (parent && !deckSet.has(parent.id)) deckSet.set(parent.id, parent)
    }
  }
  if (!deckSet.has(1)) deckSet.set(1, byName.get('Default') || { id: 1, name: 'Default' })
  const decks = {}
  for (const d of deckSet.values()) decks[d.id] = deckJson(d, nowSec)

  // ---- note types of the exported notes ----
  const models = {}
  for (const nt of fc.noteTypes || []) {
    if (!notes.some(n => n.noteTypeId == nt.id)) continue
    const deckId = notes.find(n => n.noteTypeId == nt.id)?.deckId || 1
    models[nt.id] = modelJson(nt, nt.id, deckId, nowSec)
  }

  const dconf = fc.ankiExtra?.dconf && Object.keys(fc.ankiExtra.dconf).length ? fc.ankiExtra.dconf : DEFAULT_DCONF()
  const conf = { ...DEFAULT_CONF(), ...(fc.ankiExtra?.conf || {}) }
  const tagsJson = fc.ankiExtra?.tags && typeof fc.ankiExtra.tags === 'object' ? fc.ankiExtra.tags : {}

  db.run('insert into col values (?,?,?,?,?,?,?,?,?,?,?,?,?)', [
    1, crt, nowMs, nowMs, 11, 0, 0, 0,
    JSON.stringify(conf), JSON.stringify(models), JSON.stringify(decks), JSON.stringify(dconf), JSON.stringify(tagsJson),
  ])

  // ---- notes: fields joined with \x1f, sfld and csum from the sort field ----
  for (let i = 0; i < notes.length; i++) {
    const note = notes[i]
    const nt = (fc.noteTypes || []).find(t => t.id == note.noteTypeId) || { fields: [] }
    const names = fieldsOf(nt)
    const fields = names.map((_, k) => String(note.fields?.[k] ?? ''))
    const sortIdx = Math.min(Math.max(0, +nt.sortField || 0), Math.max(0, fields.length - 1))
    const sfld = stripHtml(fields[sortIdx] || '').trim()
    db.run('insert into notes values (?,?,?,?,?,?,?,?,?,?,?)', [
      +note.id, String(note.guid || ''), +nt.id || +note.noteTypeId, Math.max(0, Math.round(+note.mod || nowSec)),
      -1, ankiTags(note.tags), fields.join(FIELD_SEP), sfld, ankiChecksum(sfld),
      +note.ankiExtra?.flags || 0, String(note.ankiExtra?.data || ''),
    ])
    if (progress && i % 40 === 0) progress({ phase: 'notes', done: i, total: notes.length })
  }
  if (progress) progress({ phase: 'notes', done: notes.length, total: notes.length })

  // ---- cards ----
  for (let i = 0; i < cards.length; i++) {
    if (progress && i % 40 === 0) progress({ phase: 'cards', done: i, total: cards.length })
    const card = cards[i]
    const row = cardRow(card, { includeScheduling, now, crtDay })
    db.run('insert into cards values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [
      +card.id, +card.noteId, +card.deckId || 1, +card.templateIndex || 0,
      nowSec, -1, row.type, row.queue, row.due, row.ivl, row.factor, row.reps, row.lapses, row.left, 0, 0,
      +card.ankiExtra?.flags || 0, String(card.ankiExtra?.data || ''),
    ])
  }

  // ---- review history ----
  const cardIds = new Set(cards.map(c => +c.id))
  const logs = (fc.reviewLogs || []).filter(l => cardIds.has(+l.cardId))
  for (const log of logs) {
    const id = Math.max(1, +log.id || sec(log.date) * 1000)
    db.run('insert or ignore into revlog values (?,?,?,?,?,?,?,?,?)', [
      id, +log.cardId, -1, Math.min(4, Math.max(1, +log.rating || 3)),
      Math.round(+log.ivl || 0), Math.round(+log.lastIvl || 0), Math.round(+log.factor || 2500),
      Math.max(0, Math.round(+log.timeMs || 0) / 1000), Math.round(+log.ankiType || 0),
    ])
  }

  if (progress) progress({ phase: 'cards', done: cards.length, total: cards.length })

  const dbBytes = db.export()
  try { db.close() } catch {}

  // ---- zip: the collection plus numbered media files ----
  const files = { 'collection.anki2': dbBytes }
  const mediaMap = {}
  if (includeMedia) {
    const media = (fc.media || []).filter(m => m?.data && m?.name)
    let n = 0
    for (let i = 0; i < media.length; i++) {
      if (progress && i % 20 === 0) progress({ phase: 'media', done: i, total: media.length })
      const m = media[i]
      const b64 = String(m.data).split(',').pop()
      files[String(n)] = base64Bytes(b64)
      mediaMap[String(n)] = m.name
      n++
    }
    if (progress && media.length) progress({ phase: 'media', done: media.length, total: media.length })
  }
  files.media = strToU8(JSON.stringify(mediaMap))
  if (progress) progress({ phase: 'zip', done: 0, total: 1 })
  const bytes = zipSync(files, { level: 6 })
  if (progress) progress({ phase: 'zip', done: 1, total: 1 })
  return { bytes, stats: { notes: notes.length, cards: cards.length, media: Object.keys(mediaMap).length, decks: Object.keys(decks).length } }
}

const ankiTags = tags => (Array.isArray(tags) && tags.length ? ' ' + tags.join(' ') + ' ' : '')

// Anki's card columns from one card of the app. A review card's due date is a
// number of days since the collection was created; a learning card's is a stamp.
export function cardRow(card, { includeScheduling = true, now = new Date(), crtDay = 0 } = {}) {
  if (!includeScheduling) return { type: 0, queue: 0, due: 0, ivl: 0, factor: 0, reps: 0, lapses: 0, left: 0 }
  const s = exportCardSchedule(card, now)
  const dueISO = card.due || isoOf(now)
  const newPos = Number.isFinite(+card.position) ? +card.position : (+s.due || 0)
  const due = s.type === 2 ? Math.max(0, dayNum(dueISO) - crtDay)
    : (s.type === 1 || s.type === 3) ? s.due
    : s.type === 0 ? Math.max(0, Math.round(newPos)) : 0
  const queue = card.suspended ? -1 : card.buried ? -2 : s.queue
  return { type: s.type, queue, due, ivl: s.ivl, factor: s.factor, reps: s.reps, lapses: s.lapses, left: s.left }
}
