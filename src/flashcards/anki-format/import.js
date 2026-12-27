// Apply a parsed .apkg to the flashcard state.
// Pure: the caller clones nothing, this function clones `fc` itself and returns the
// new state together with a report. A failure leaves the old state untouched, so a
// rollback is simply "do not commit".
import { normalizeFc, nextFreeId, cardsForNote } from '../store/model.js'
import { todayISO } from '../../lib/scheduler/index.js'
import { convertNoteType, convertDeck, convertExtra, FIELD_SEP, ankiTagsString, splitTags } from './convert.js'
import { importCardSchedule } from './schedule.js'
import { addMedia } from './media.js'

// Note ids, card ids and deck ids come from the package unchanged when they are
// free, so a round trip keeps the same identity in Anki.
const taker = (used, now) => {
  const made = new Set()
  return {
    take(preferred) {
      let id = Math.round(+preferred)
      if (!Number.isFinite(id) || id <= 0) id = nextFreeId(new Set([...used, ...made]), +now)
      if (used.has(id) || made.has(id)) id = nextFreeId(new Set([...used, ...made]), Math.max(id + 1, +now))
      made.add(id)
      return id
    },
  }
}

const sameFields = (a, b) => a.length === b.length && a.every((n, i) => n.name === b[i].name)

function mergeNoteType(ex, conv) {
  if (!sameFields(ex.fields || [], conv.fields || [])) return false
  ex.name = conv.name
  ex.templates = conv.templates
  ex.css = conv.css
  ex.sortField = conv.sortField
  ex.type = conv.type
  ex.ankiExtra = { ...(ex.ankiExtra || {}), ...(conv.ankiExtra || {}) }
  return true
}

export function cardFlags(ankiCard) {
  const queue = Math.round(+ankiCard?.queue)
  return { suspended: queue === -1, buried: queue === -2 || queue === -3 }
}

// Where an imported card sits: the deck of its card row (Anki allows a note to
// have cards in different decks), else the note's deck.
const deckOf = (cardRow, deckMap, fallback) => {
  const d = deckMap.get(Math.round(+cardRow?.did))
  return d ? d.id : fallback
}

export function importApkg(fc0, parsed, opts = {}) {
  const {
    mode = 'ignore', preserveScheduling = true, now = new Date(),
    appCfg = {}, progress = null, maxLogsPerCard = 5000,
  } = opts
  if (!parsed || !parsed.col) throw new Error('empty package')
  const fc = normalizeFc(structuredClone(fc0 || {}))
  const report = {
    decksAdded: 0, noteTypesAdded: 0, noteTypesUpdated: 0, notesAdded: 0, notesUpdated: 0,
    notesSkipped: 0, cardsAdded: 0, cardsKept: 0, logsAdded: 0, mediaAdded: 0, approx: 0,
    warnings: [],
  }
  const warn = (code, detail) => { if (!report.warnings.some(w => w.code === code)) report.warnings.push({ code, detail }) }

  // ---- note types and decks of the package ----
  const ntByMid = new Map()
  const usedNt = new Set(fc.noteTypes.map(t => +t.id))
  const ntIds = taker(usedNt, now)
  for (const m of Object.values(parsed.col.models || {})) {
    const conv = convertNoteType(m)
    const mid = Math.round(+m.id)
    const ex = fc.noteTypes.find(t => +t.id === mid)
    if (ex) {
      if (mode === 'update') {
        if (mergeNoteType(ex, conv)) report.noteTypesUpdated++
        else warn('noteTypeKept', ex.name)
      }
      ntByMid.set(mid, ex)
      continue
    }
    conv.id = ntIds.take(mid)
    fc.noteTypes.push(conv)
    ntByMid.set(mid, conv)
    report.noteTypesAdded++
  }

  const deckByKey = new Map()
  const usedDeck = new Set(fc.decks.map(d => +d.id))
  const deckIds = taker(usedDeck, now)
  for (const d of Object.values(parsed.col.decks || {})) {
    const conv = convertDeck(d, parsed.col.dconf || {})
    const key = Math.round(+d.id)
    const ex = fc.decks.find(x => +x.id === key)
    if (ex) { deckByKey.set(key, ex); continue }
    const byName = fc.decks.find(x => x.name === conv.name)
    if (byName) { deckByKey.set(key, byName); continue }
    conv.id = deckIds.take(key)
    if (!conv.cfg.newPerDay && !conv.cfg.revPerDay) conv.cfg = { newPerDay: null, revPerDay: null }
    fc.decks.push(conv)
    deckByKey.set(key, conv)
    report.decksAdded++
  }
  if (!fc.decks.length) fc.decks.push({ id: 1, name: 'Default', cfg: { newPerDay: null, revPerDay: null }, ankiExtra: null })

  // ---- extra collection data (conf, deck options, tags) ----
  const extra = convertExtra(parsed.col)
  fc.ankiExtra = {
    ...(fc.ankiExtra || {}),
    conf: fc.ankiExtra?.conf || extra.conf || null,
    dconf: extra.dconf && Object.keys(extra.dconf).length ? extra.dconf : fc.ankiExtra?.dconf || null,
    tags: { ...(extra.tags || {}), ...(fc.ankiExtra?.tags || {}) },
    col: { ...(extra.col || {}), ...(fc.ankiExtra?.col || {}) },
  }

  // ---- indexes over what the app already has ----
  const byGuid = new Map()
  for (const n of fc.notes) if (n.guid) byGuid.set(n.guid, n)
  const cardByNoteOrd = new Map()
  for (const c of fc.cards) cardByNoteOrd.set(`${c.noteId}:${c.templateIndex}`, c)
  const usedNotes = new Set(fc.notes.map(n => +n.id))
  const usedCards = new Set(fc.cards.map(c => +c.id))
  const noteIds = taker(usedNotes, now)
  const cardIds = taker(usedCards, now)
  const logIds = new Set((fc.reviewLogs || []).map(l => +l.id))
  const revlogByCid = new Map()
  for (const r of parsed.revlog || []) {
    const cid = Math.round(+r.cid)
    if (!revlogByCid.has(cid)) revlogByCid.set(cid, [])
    revlogByCid.get(cid).push(r)
  }
  const cardsByNid = new Map()
  for (const c of parsed.cards || []) {
    const nid = Math.round(+c.nid)
    if (!cardsByNid.has(nid)) cardsByNid.set(nid, [])
    cardsByNid.get(nid).push(c)
  }

  const crt = +parsed.col.crt || Math.floor(+now / 1000)
  const total = (parsed.notes || []).length
  let done = 0

  // One note row: add it, update it, or skip it.
  for (const row of parsed.notes || []) {
    if (progress && done % 20 === 0) progress({ phase: 'notes', done, total })
    done++
    const mid = Math.round(+row.mid)
    const nt = ntByMid.get(mid)
    if (!nt) { report.notesSkipped++; warn('missingNoteType', String(row.mid)); continue }
    const fields = String(row.flds ?? '').split(FIELD_SEP)
    if (fields.length !== (nt.fields || []).length) { report.notesSkipped++; warn('fieldCount', nt.name); continue }
    const tags = splitTags(row.tags)
    const cardRows = cardsByNid.get(Math.round(+row.id)) || []
    const existing = row.guid ? byGuid.get(row.guid) : null

    if (existing && mode === 'ignore') { report.notesSkipped++; continue }
    if (existing && mode === 'new') {
      // A deliberate copy: new guid, new ids, its own cards.
      const nid = noteIds.take(0)
      const note = {
        id: nid, guid: copyGuid(row.guid, byGuid), noteTypeId: nt.id,
        deckId: deckOf(cardRows[0], deckByKey, fc.decks[0].id),
        fields: fields.slice(), tags, mod: Math.max(0, Math.round(+row.mod || 0)),
        ankiExtra: { flags: +row.flags || 0, data: row.data || '' },
      }
      fc.notes.push(note)
      byGuid.set(note.guid, note)
      report.notesAdded++
      addCards(fc, note, cardRows, { nt, deckByKey, cardIds, usedCardsHint: usedCards, revlogByCid, crt, preserveScheduling, now, appCfg, logIds, report, warn, maxLogsPerCard })
      continue
    }

    if (existing) {
      // Update: the schedule of the cards the app already has stays as it is.
      existing.fields = fields.slice()
      existing.tags = tags
      existing.noteTypeId = nt.id
      existing.mod = Math.max(existing.mod || 0, Math.round(+row.mod || 0))
      existing.deckId = deckOf(cardRows[0], deckByKey, existing.deckId || fc.decks[0].id)
      if (existing.ankiExtra?.flags == null) existing.ankiExtra = { ...(existing.ankiExtra || {}), flags: +row.flags || 0, data: row.data || '' }
      report.notesUpdated++
      for (const c of cardRows) {
        const ord = Math.round(+c.ord)
        const have = cardByNoteOrd.get(`${existing.id}:${ord}`)
        if (have) { report.cardsKept++; continue }
        addCards(fc, existing, [c], { nt, deckByKey, cardIds, revlogByCid, crt, preserveScheduling, now, appCfg, logIds, report, warn, maxLogsPerCard })
      }
      continue
    }

    const nid = noteIds.take(Math.round(+row.id))
    const note = {
      id: nid, guid: String(row.guid || ''), noteTypeId: nt.id,
      deckId: deckOf(cardRows[0], deckByKey, fc.decks[0].id),
      fields: fields.slice(), tags, mod: Math.max(0, Math.round(+row.mod || 0)),
      ankiExtra: { flags: +row.flags || 0, data: row.data || '' },
    }
    if (!note.guid) note.guid = copyGuid('', byGuid)
    fc.notes.push(note)
    byGuid.set(note.guid, note)
    report.notesAdded++
    addCards(fc, note, cardRows, { nt, deckByKey, cardIds, revlogByCid, crt, preserveScheduling, now, appCfg, logIds, report, warn, maxLogsPerCard })
  }

  if (progress) progress({ phase: 'notes', done: total, total })

  // ---- media (embedded as data URLs, same names the cards use) ----
  const mediaEntries = Object.entries(parsed.mediaFiles || {})
  for (let i = 0; i < mediaEntries.length; i++) {
    if (progress && i % 20 === 0) progress({ phase: 'media', done: i, total: mediaEntries.length })
    const [name, bytes] = mediaEntries[i]
    if (addMedia(fc, name, bytes)) report.mediaAdded++
  }
  if (progress && mediaEntries.length) progress({ phase: 'media', done: mediaEntries.length, total: mediaEntries.length })

  if (progress) progress({ phase: 'done', done: total, total })
  return { fc, report }
}

// A fresh guid for a deliberate copy, avoiding the ones already in the state.
function copyGuid(guid, byGuid) {
  const seed = String(guid || 'copy')
  let n = 0
  let g = `${seed}~${Date.now().toString(36)}${n}`
  while (byGuid.has(g)) { n++; g = `${seed}~${Date.now().toString(36)}${n}` }
  return g
}

// Add the cards of one note row: mapped by (noteId, templateIndex), suspended and
// buried kept, scheduling from the package when the option is on.
function addCards(fc, note, cardRows, ctx) {
  const { nt, deckByKey, cardIds, revlogByCid, crt, preserveScheduling, now, appCfg, logIds, report, warn, maxLogsPerCard } = ctx
  const clozeOrds = nt.type === 'cloze' ? new Set(cardsForNote(fc, note)) : null
  for (const row of cardRows) {
    const ord = Math.round(+row.ord)
    if (ord < 0 || (clozeOrds ? !clozeOrds.has(ord) : ord >= (nt.templates || []).length)) { warn('badOrdinal', nt.name); continue }
    const { logs, approx, ...schedule } = importCardSchedule(row, revlogByCid.get(Math.round(+row.id)) || [], crt, { preserve: preserveScheduling, now, appCfg })
    const id = cardIds.take(Math.round(+row.id))
    const flags = cardFlags(row)
    // A new card's `due` in Anki is its position; keeping it preserves Anki's order.
    const pos = +row.type === 0 && Number.isFinite(+row.due) ? Math.max(0, Math.round(+row.due)) : null
    const isNewState = !schedule.fsrsState?.state && !schedule.lastReviewedAt
    const card = {
      id, noteId: note.id, templateIndex: ord, deckId: deckOf(row, deckByKey, note.deckId),
      ...flags, ...(flags.buried ? { buriedOn: todayISO(now) } : {}),
      ...(pos != null && isNewState ? { position: pos } : {}),
      ...schedule,
      ankiExtra: { flags: +row.flags || 0, data: row.data || '', mod: Math.max(0, Math.round(+row.mod || 0)), originalId: Math.round(+row.id) },
    }
    fc.cards.push(card)
    report.cardsAdded++
    if (approx) report.approx++
    // The package's review history becomes app review logs, so FSRS can be rebuilt and shown.
    if (Array.isArray(logs) && logs.length) {
      for (const log of logs.slice(-maxLogsPerCard)) {
        if (logIds.has(+log.id)) continue
        logIds.add(+log.id)
        fc.reviewLogs.push({ ...log, itemId: id, cardId: id, noteId: note.id, deckId: card.deckId })
        report.logsAdded++
      }
    }
  }
}

// One note row's tags in Anki's own format, reused by the exporter.
export { ankiTagsString }
