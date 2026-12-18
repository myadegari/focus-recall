// FSRS implementation behind the shared scheduler interface.
// The library does all memory math; this file only converts between our
// weekday items, JSON-safe state and ts-fsrs Card / ReviewLog objects.
import { fsrs, createEmptyCard, Rating, State, Grades } from 'ts-fsrs'
import { addDaysISO, diffISO, localDateOf, startOfLocalDay, toNow } from './dates.js'

export { Rating, State, Grades }
export const RATING_VALUES = [1, 2, 3, 4]
export const DEFAULT_FSRS = { requestRetention: 0.9, maximumInterval: 365, enableFuzz: true }
export const RETENTION_MIN = 0.7
export const RETENTION_MAX = 0.97
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const round2 = x => Math.round(x * 100) / 100

// Read and validate the FSRS part of the settings. A bad value falls back to its default.
// Trained weights must be the 21 numbers of FSRS-6; anything else is ignored so the
// scheduler never runs on a half-written list.
export function normFsrs(f = {}) {
  const r = +f?.requestRetention
  const max = Math.round(+f?.maximumInterval)
  const w = Array.isArray(f?.weights) ? f.weights.map(Number) : null
  return {
    requestRetention: Number.isFinite(r) ? clamp(round2(r), RETENTION_MIN, RETENTION_MAX) : DEFAULT_FSRS.requestRetention,
    maximumInterval: Number.isFinite(max) && max > 0 ? clamp(max, 1, 3650) : DEFAULT_FSRS.maximumInterval,
    enableFuzz: f?.enableFuzz !== false,
    weights: w && w.length === 21 && w.every(Number.isFinite) ? w : null,
    optimizedAt: typeof f?.optimizedAt === 'string' ? f.optimizedAt : '',
  }
}

const cache = new Map()
// One ts-fsrs instance per config. The library is stateless between calls:
// every method takes the card and the injected `now`.
export function getFsrs(cfg = {}) {
  // Accept either the full app config ({ fsrs: {...} }) or the FSRS part itself.
  const c = normFsrs(cfg && typeof cfg.fsrs === 'object' && cfg.fsrs ? cfg.fsrs : cfg)
  const key = `${c.requestRetention}|${c.maximumInterval}|${c.enableFuzz ? 1 : 0}|${c.weights ? c.weights.join(',') : ''}`
  if (cache.has(key)) return cache.get(key)
  // The v6 legacy API keeps the day-based FSRS-6 model and has sync review/preview.
  // Short-term steps are off because this app schedules by calendar day. Trained
  // weights, when present, replace the built-in FSRS-6 defaults.
  const params = {
    request_retention: c.requestRetention,
    maximum_interval: c.maximumInterval,
    enable_fuzz: c.enableFuzz,
    enable_short_term: false,
  }
  if (c.weights) params.w = c.weights
  const f = fsrs(params)
  cache.set(key, f)
  return f
}

const isDateKey = k => k === 'due' || k === 'last_review' || k === 'review'
// Card and ReviewLog state -> JSON-safe object (Date fields become ISO strings).
export function serializeFsrsCard(card) {
  const out = {}
  for (const key of Object.keys(card || {})) {
    const v = card[key]
    if (v === undefined) continue
    out[key] = isDateKey(key) && v instanceof Date ? v.toISOString() : v
  }
  if (out.last_review === undefined) out.last_review = null
  return out
}
export const serializeFsrsLog = log => serializeFsrsCard(log)

// Stored state -> ts-fsrs Card with real Date objects.
export function deserializeFsrsCard(state) {
  if (!state || typeof state !== 'object') return null
  const c = { ...state }
  const due = c.due ? new Date(c.due) : new Date()
  c.due = isNaN(due) ? new Date() : due
  if (c.last_review) {
    const last = new Date(c.last_review)
    c.last_review = isNaN(last) ? undefined : last
  } else c.last_review = undefined
  return c
}

// Empty card whose first review is due at the start of the chosen local day.
export function makeEmptyFsrsCard(dueDate, now) {
  const card = createEmptyCard(toNow(now))
  card.due = startOfLocalDay(dueDate)
  card.last_review = undefined
  return card
}

function cardFromItem(item, nowDate) {
  if (item?.fsrsState) return deserializeFsrsCard(item.fsrsState)
  const due = item?.due || item?.dueDate || localDateOf(nowDate)
  const card = makeEmptyFsrsCard(due, nowDate)
  return card
}

const validRating = rating => RATING_VALUES.includes(+rating) ? +rating : Rating.Good

export class FsrsScheduler {
  constructor(cfg = {}) {
    this.method = 'fsrs'
    this.cfg = cfg
    this.f = getFsrs(cfg)
    this.firstReviewDelayDays = cfg.firstReviewDelayDays || 1
  }

  // First study: build an empty card and set its due by hand at the start of
  // `studyDate + firstReviewDelayDays`. FSRS is not called and fuzz cannot move it.
  newState(studyDate, dueDate, now) {
    const card = makeEmptyFsrsCard(dueDate, now || startOfLocalDay(studyDate))
    return serializeFsrsCard(card)
  }

  // Review one item with a rating (1 Again .. 4 Easy) at an injected `now`.
  // Returns the next item, the new due date and the ReviewLog record.
  review(item, rating, now = new Date()) {
    const nowDate = toNow(now)
    const grade = validRating(rating)
    const today = localDateOf(nowDate)
    const card = cardFromItem(item, nowDate)
    const res = this.f.next(card, nowDate, grade)
    const due = localDateOf(res.card.due)
    const state = serializeFsrsCard(res.card)
    state.due = startOfLocalDay(due).toISOString()
    const intervalDays = Math.max(1, diffISO(due, today))
    const elapsed_days = card.last_review ? Math.max(0, diffISO(today, localDateOf(card.last_review))) : 0
    const log = {
      ...serializeFsrsLog(res.log),
      elapsed_days,
      itemId: item?.id,
      date: nowDate.toISOString(),
      rating: grade,
      method: 'fsrs',
    }
    const nextItem = {
      ...item,
      due,
      lastReviewedAt: today,
      reps: +res.card.reps || (+item?.reps || 0) + 1,
      lapses: +res.card.lapses || (+item?.lapses || 0) + (grade === Rating.Again ? 1 : 0),
      intervalDays,
      fsrsState: state,
    }
    return { item: nextItem, due, log }
  }

  // Predicted next interval for all four rating buttons. Uses the library's
  // repeat() output so the numbers under the buttons are the real ones.
  preview(item, now = new Date()) {
    const nowDate = toNow(now)
    const today = localDateOf(nowDate)
    const card = cardFromItem(item, nowDate)
    const res = this.f.repeat(card, nowDate)
    return RATING_VALUES.map(rating => {
      const entry = res[rating]
      const due = localDateOf(entry.card.due)
      return { rating, intervalDays: Math.max(1, diffISO(due, today)), due }
    })
  }

  // Current recall probability 0..1. A card with no memory yet (New) is 0.
  retrievability(item, now = new Date()) {
    if (!item?.fsrsState) return 0
    const card = deserializeFsrsCard(item.fsrsState)
    if (!card || card.state === State.New || !card.last_review) return 0
    try {
      const r = this.f.retrievability(card, toNow(now))
      return Number.isFinite(r) ? clamp(r, 0, 1) : 0
    } catch { return 0 }
  }

  // Queue order: lowest Retrievability first (the item most at risk of being
  // forgotten), then oldest due date as a stable tie breaker.
  sortRows(rows) {
    return rows.slice().sort((a, b) => {
      const ra = a.retrievability == null ? 0 : a.retrievability
      const rb = b.retrievability == null ? 0 : b.retrievability
      return ra - rb || (a.due < b.due ? -1 : a.due > b.due ? 1 : 0) || String(a.item?.id).localeCompare(String(b.item?.id))
    })
  }
}

// Replay a list of ReviewLog records through FSRS. Returns a JSON-safe card.
// The log is the source of truth, so this rebuilds the same state that
// reviewing step by step produced (fuzz seeds use the stored review time).
export function replayFsrsCard(item, logs, cfg = {}) {
  const c = normFsrs(cfg)
  const f = getFsrs(c)
  const mine = (Array.isArray(logs) ? logs : [])
    .filter(l => l && l.itemId == item.id && RATING_VALUES.includes(+l.rating) && l.date)
    .slice()
    .sort((a, b) => new Date(a.date) - new Date(b.date))
  return { card: mine, f }
}

export function rebuildFsrsState(item, logs, cfg = {}, targetDue = null) {
  const { card: mine, f } = replayFsrsCard(item, logs, cfg)
  let card
  if (!mine.length) {
    card = makeEmptyFsrsCard(targetDue || item?.due || item?.dueDate || localDateOf(new Date()), item?.date)
  } else {
    card = createEmptyCard(new Date(mine[0].date))
    for (const log of mine) card = f.next(card, new Date(log.date), +log.rating).card
  }
  card.due = startOfLocalDay(targetDue || localDateOf(card.due))
  return serializeFsrsCard(card)
}
