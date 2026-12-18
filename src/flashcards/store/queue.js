// Queues, daily caps, card phases and FSRS grading for flashcards.
import { todayISO } from '../../lib/scheduler/index.js'
import { gradeFlashcard, previewFlashcard } from './scheduler.js'
import { deckChildrenIds, deckName, fieldsObject, noteOfCard, noteTypeOf, templateOfCard } from './model.js'
import { renderCard } from '../template-engine/index.js'
import { stripHtml } from '../template-engine/html.js'

// 'new' | 'learning' | 'review' | 'suspended' | 'buried'
export function cardPhase(card) {
  if (card?.suspended) return 'suspended'
  if (card?.buried) return 'buried'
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
  const learning = [], review = [], fresh = []
  for (const c of all) {
    const p = cardPhase(c)
    if (p === 'learning') { if (dueMsOf(c) <= nowMs) learning.push(c); continue }
    if (p === 'review') { if (!c.due || c.due <= day) review.push(c); continue }
    if (p === 'new' && (!c.due || c.due <= day)) fresh.push(c)
  }
  learning.sort((a, b) => dueMsOf(a) - dueMsOf(b) || a.id - b.id)
  review.sort((a, b) => String(a.due).localeCompare(String(b.due)) || a.id - b.id)
  fresh.sort((a, b) => a.id - b.id)
  return {
    day,
    learning, review: review.slice(0, capRev), fresh: fresh.slice(0, capNew),
    ids: [...learning.map(c => c.id), ...review.slice(0, capRev).map(c => c.id), ...fresh.slice(0, capNew).map(c => c.id)],
    counts: {
      new: Math.min(fresh.length, capNew), learning: learning.length,
      review: Math.min(review.length, capRev),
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
  const before = cardPhase(card)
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

export function setCardFlags(fc, cardId, flags) {
  const next = structuredClone(fc)
  const card = next.cards.find(c => c.id == cardId)
  if (!card) return next
  if ('suspended' in flags) card.suspended = !!flags.suspended
  if ('buried' in flags) card.buried = !!flags.buried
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
  if (!showAnswer && stripHtml(out.html) === '' && !/<(img|audio|video|iframe|hr|table|canvas|svg)/i.test(out.html)) {
    out.html = '<div>The front of this card is blank.</div>'
  }
  return { ...out, note, nt, template, deck }
}
