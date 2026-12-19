// Queues, daily caps, card phases and FSRS grading for flashcards.
// The queue follows Anki's v3 scheduler defaults: intraday learning cards due
// now first, review cards by due day then a stable hash, new cards gathered by
// deck order and position then sorted by template ordinal, and new cards mixed
// evenly with the reviews.
import { todayISO } from '../../lib/scheduler/index.js'
import { gradeFlashcard, previewFlashcard } from './scheduler.js'
import { deckChildrenIds, deckName, fieldsObject, noteOfCard, noteTypeOf, templateOfCard, compareDeckNames } from './model.js'
import { renderCard } from '../template-engine/index.js'
import { stripHtml } from '../template-engine/html.js'

// 'new' | 'learning' | 'review' | 'suspended' | 'buried'
// A buried card only stays hidden for the day it was buried (as in Anki).
export function cardPhase(card, day = null) {
  if (card?.suspended) return 'suspended'
  if (card?.buried) {
    const today = day || dayStamp(new Date())
    if (!card.buriedOn || card.buriedOn === today) return 'buried'
  }
  const s = card?.fsrsState?.state
  if (s === 2) return 'review'
  if (s === 1 || s === 3) return 'learning'
  return 'new'
}

export const dayStamp = now => todayISO(now || new Date())

// Exact due moment of a card: a learning card's dueAt, or the start of its due day.
export function dueMsOf(card) {
  if (card?.dueAt) {
    const t = Date.parse(card.dueAt)
    if (Number.isFinite(t)) return t
  }
  return card?.due ? Date.parse(`${card.due}T00:00`) || 0 : 0
}

export function dayDone(fc, day, deckIds = null) {
  const dl = fc.dayLog || {}
  if (dl.day !== day) return { newDone: 0, revDone: 0 }
  let n = 0, r = 0
  for (const [id, v] of Object.entries(dl.byDeck || {})) {
    if (deckIds && !deckIds.has(+id) && !deckIds.has(String(id))) continue
    n += +v.new || 0; r += +v.rev || 0
  }
  return { newDone: n, revDone: r }
}

// 64-bit FNV-1a over the card id and mod (little-endian i64 words), the same
// tie-break Anki uses for "due date, then random" review order.
export function ankiFnvHash(id, mod = 0) {
  let h = 0xcbf29ce484222325n
  const prime = 0x100000001b3n
  const mask = 0xffffffffffffffffn
  for (const n of [id, mod]) {
    const v = BigInt.asUintN(64, BigInt(Math.trunc(+n || 0)))
    for (let i = 0n; i < 8n; i++) {
      h ^= (v >> (8n * i)) & 0xffn
      h = (h * prime) & mask
    }
  }
  return BigInt.asIntN(64, h)
}
const cmpHash = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

// Evenly mix two ordered lists, as Anki's Intersperser does when new cards
// are mixed with reviews: the ratio comes from the two lengths.
export function intersperse(one, two) {
  const a = one || [], b = two || []
  if (!a.length) return b.slice()
  if (!b.length) return a.slice()
  const ratio = (a.length + 1) / (b.length + 1)
  const out = []
  let i1 = 0, i2 = 0
  while (i1 < a.length && i2 < b.length) {
    const relative2 = (i2 + 1) * ratio
    if (relative2 < (i1 + 1)) out.push(b[i2++])
    else out.push(a[i1++])
  }
  while (i1 < a.length) out.push(a[i1++])
  while (i2 < b.length) out.push(b[i2++])
  return out
}

const newPositionOf = card => (Number.isFinite(+card?.position) ? +card.position : Number.MAX_SAFE_INTEGER)

// Cards that are due now. Limits follow the deck's caps, or the global ones.
export function queueFor(fc, deckId, cfg = fc.cfg, now = new Date()) {
  const nowDate = now instanceof Date ? now : new Date(now)
  const nowMs = nowDate.getTime()
  const day = dayStamp(nowDate)
  const deck = deckId == null ? null : fc.decks.find(d => d.id == deckId)
  const ids = deck ? new Set(deckChildrenIds(fc, deck.id)) : null
  const done = dayDone(fc, day, ids)
  const capNew = Math.max(0, (deck?.cfg?.newPerDay ?? cfg.newPerDay ?? 20) - done.newDone)
  const capRev = Math.max(0, (deck?.cfg?.revPerDay ?? cfg.revPerDay ?? 200) - done.revDone)
  const all = fc.cards.filter(c => !ids || ids.has(c.deckId))
  const learning = [], learningLater = [], review = [], fresh = []
  for (const c of all) {
    const p = cardPhase(c, day)
    if (p === 'learning') {
      // Due now, or still in learning later today (Anki counts both as Learn).
      if (dueMsOf(c) <= nowMs) learning.push(c)
      else if (!c.due || c.due <= day) learningLater.push(c)
      continue
    }
    if (p === 'review') { if (!c.due || c.due <= day) review.push(c); continue }
    if (p === 'new' && (!c.due || c.due <= day)) fresh.push(c)
  }
  // Intraday learning due now: previously seen cards first, then by due time.
  const attempted = c => ((+c.reps || 0) > 0 ? 0 : 1)
  learning.sort((a, b) => attempted(a) - attempted(b) || dueMsOf(a) - dueMsOf(b) || a.id - b.id)
  learningLater.sort((a, b) => attempted(a) - attempted(b) || dueMsOf(a) - dueMsOf(b) || a.id - b.id)

  // Review order (default): due day, then Anki's fnvhash(id, mod).
  const modOf = c => Math.round(+c.ankiExtra?.mod || 0)
  const hashes = new Map()
  const hashOf = c => {
    const k = `${c.id}:${modOf(c)}`
    if (!hashes.has(k)) hashes.set(k, ankiFnvHash(Math.round(+c.id || 0), modOf(c)))
    return hashes.get(k)
  }
  review.sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0) || cmpHash(hashOf(a), hashOf(b)) || a.id - b.id)

  // New gather order (default): decks in alphabetical preorder, then ascending
  // position; siblings with the same position stay in template order.
  const decksInScope = fc.decks.filter(d => !ids || ids.has(d.id)).slice().sort((a, b) => compareDeckNames(a.name, b.name) || a.id - b.id)
  const rank = new Map(decksInScope.map((d, i) => [d.id, i]))
  const rankOf = c => (rank.has(c.deckId) ? rank.get(c.deckId) : Number.MAX_SAFE_INTEGER)
  fresh.sort((a, b) => rankOf(a) - rankOf(b) || newPositionOf(a) - newPositionOf(b)
    || (+a.templateIndex || 0) - (+b.templateIndex || 0) || a.id - b.id)

  // New sort order (default): template ordinal, gather order kept inside it.
  const reviewSlice = review.slice(0, capRev)
  const freshSlice = fresh.slice(0, capNew)
    .map((c, i) => ({ c, i }))
    .sort((a, b) => ((+a.c.templateIndex || 0) - (+b.c.templateIndex || 0)) || a.i - b.i)
    .map(x => x.c)

  // Mix new cards with the reviews (default "show after/before" is not used).
  const main = intersperse(reviewSlice, freshSlice)
  return {
    day,
    learning, review: reviewSlice, fresh: freshSlice,
    // Learning cards due later today come last, so the session waits for them.
    ids: [...learning.map(c => c.id), ...main.map(c => c.id), ...learningLater.map(c => c.id)],
    counts: {
      new: freshSlice.length, learning: learning.length + learningLater.length,
      review: reviewSlice.length,
      newRaw: fresh.length, reviewRaw: review.length,
    },
  }
}

export function deckCounts(fc, deckId, cfg = fc.cfg, now = new Date()) {
  return queueFor(fc, deckId, cfg, now).counts
}

export function allCounts(fc, cfg = fc.cfg, now = new Date()) {
  return queueFor(fc, null, cfg, now).counts
}

export const dueTotal = counts => (+counts.new || 0) + (+counts.learning || 0) + (+counts.review || 0)

export function previewCard(card, cfg, now = new Date()) {
  try { return previewFlashcard(card, cfg, now) } catch { return [] }
}

// Grade one card with FSRS and Anki's learning steps; return a new fc state plus the log.
export function gradeCard(fc, cardId, rating, cfg, now = new Date(), extra = {}) {
  const next = structuredClone(fc)
  const card = next.cards.find(c => c.id == cardId)
  if (!card) return null
  const day = dayStamp(now)
  const before = cardPhase(card, day)
  const res = gradeFlashcard(card, rating, cfg, now)
  Object.assign(card, {
    due: res.due, dueAt: res.dueAt ?? null, lastReviewedAt: res.lastReviewedAt,
    reps: res.reps, lapses: res.lapses, intervalDays: res.intervalDays,
    fsrsState: res.fsrsState,
  })
  const log = {
    ...res.log, itemId: card.id, cardId: card.id, noteId: card.noteId, deckId: card.deckId,
    date: new Date(now).toISOString(), rating: +rating,
    timeMs: Math.max(0, Math.round(+extra.durationMs || 0)),
  }
  if (!Array.isArray(next.reviewLogs)) next.reviewLogs = []
  next.reviewLogs.push(log)
  const dl = next.dayLog && next.dayLog.day === day ? next.dayLog : { day, byDeck: {} }
  const cur = dl.byDeck[card.deckId] || { new: 0, rev: 0 }
  if (before === 'new') cur.new = (+cur.new || 0) + 1
  else if (before === 'review') cur.rev = (+cur.rev || 0) + 1
  dl.byDeck[card.deckId] = cur
  next.dayLog = dl
  return { fc: next, card, log }
}

export function setCardFlags(fc, cardId, flags, now = new Date()) {
  const next = structuredClone(fc)
  const card = next.cards.find(c => c.id == cardId)
  if (!card) return next
  if ('suspended' in flags) card.suspended = !!flags.suspended
  if ('buried' in flags) {
    card.buried = !!flags.buried
    if (card.buried) card.buriedOn = dayStamp(now)
    else delete card.buriedOn
  }
  return next
}

// What the review screen shows for one card.
const cardFlagOf = card => `flag${(+card?.ankiExtra?.flags || 0) & 7}`
export function renderForCard(fc, card, { showAnswer = false, front = null, typed = null } = {}) {
  const { note, nt, template } = templateOfCard(fc, card)
  if (!note || !nt || !template) return { html: '', tts: [], autoTts: [], note: null, nt: null, template: null, cards: [] }
  const fields = fieldsObject(nt, note)
  const deck = deckName(fc, card.deckId)
  const out = renderCard({ template, noteType: nt, fields, tags: note.tags || [], deck, cardOrd: card.templateIndex || 0, showAnswer, front, typed, cardFlag: cardFlagOf(card) })
  // Anki shows a message instead of an empty question side.
  if (!showAnswer && stripHtml(out.html) === '' && !/<(img|audio|video|iframe|hr|table|canvas|svg)\b/i.test(out.html)) {
    out.html = '<div>The front of this card is blank.</div>'
  }
  return { ...out, note, nt, template, deck }
}
