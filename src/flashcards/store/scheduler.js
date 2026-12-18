// Flashcard scheduling: FSRS-6 with Anki's minute learning steps.
// A new card learns with 1m, 6m (hard), 10m steps and a lapsed card relearns
// with 10m, the same defaults as Anki 26.11. Learning cards keep the exact
// due time (dueAt) so they come back during the day. The shared scheduler in
// src/lib/scheduler stays day-based for study items.
import { fsrs, Rating, State } from 'ts-fsrs'
import {
  normFsrs, serializeFsrsCard, serializeFsrsLog, deserializeFsrsCard, makeEmptyFsrsCard,
} from '../../lib/scheduler/fsrs.js'
import { localDateOf, startOfLocalDay, diffISO, toNow } from '../../lib/scheduler/dates.js'

export const LEARN_STEPS = [1, 10]    // minutes: Again, Hard (average), Good
export const RELEARN_STEPS = [10]     // minutes after a lapse

const RATINGS = [1, 2, 3, 4]
const stepKeys = steps => steps.map(m => `${m}m`)
const fsrsCfg = cfg => normFsrs(cfg && typeof cfg.fsrs === 'object' && cfg.fsrs ? cfg.fsrs : cfg)

const cache = new Map()
// One short-term FSRS instance per config, with Anki's default step list.
export function flashcardFsrs(cfg = {}) {
  const c = fsrsCfg(cfg)
  const key = `${c.requestRetention}|${c.maximumInterval}|${c.enableFuzz ? 1 : 0}|${c.weights ? c.weights.join(',') : ''}`
  if (cache.has(key)) return cache.get(key)
  const params = {
    request_retention: c.requestRetention,
    maximum_interval: c.maximumInterval,
    enable_fuzz: c.enableFuzz,
    enable_short_term: true,
    learning_steps: stepKeys(LEARN_STEPS),
    relearning_steps: stepKeys(RELEARN_STEPS),
  }
  if (c.weights) params.w = c.weights
  const f = fsrs(params)
  cache.set(key, f)
  return f
}

const clampStep = (n, total) => Math.min(Math.max(0, Math.round(+n || 0)), Math.max(0, total - 1))
const validRating = rating => (RATINGS.includes(+rating) ? +rating : Rating.Good)

// Stored card -> ts-fsrs card. Old cards without state start as new.
function toFsrsCard(card, nowDate) {
  if (!card?.fsrsState || typeof card.fsrsState !== 'object') {
    return makeEmptyFsrsCard(card?.due || localDateOf(nowDate), nowDate)
  }
  const c = deserializeFsrsCard(card.fsrsState)
  c.state = [0, 1, 2, 3].includes(+c.state) ? +c.state : 0
  c.learning_steps = Math.max(0, Math.round(+c.learning_steps || 0))
  return c
}

// Anki's hard delay for a card past its first learning step is the current
// step again (10m), not the average of the two steps. ts-fsrs always uses the
// average, so fix that one case for both grading and previews.
function fixHard(prev, rating, next, nowDate) {
  if (+rating !== Rating.Hard || +prev.state !== State.Learning || +next.state !== State.Learning) return
  const idx = clampStep(prev.learning_steps, LEARN_STEPS.length)
  if (idx < 1) return
  next.due = new Date(nowDate.getTime() + LEARN_STEPS[idx] * 60000)
}

const isLearningState = state => state === State.Learning || state === State.Relearning

// Next scheduling fields and log for one graded flashcard.
export function gradeFlashcard(card, rating, cfg = {}, now = new Date()) {
  const nowDate = toNow(now)
  const f = flashcardFsrs(cfg)
  const grade = validRating(rating)
  const prev = toFsrsCard(card, nowDate)
  const res = f.next(prev, nowDate, grade)
  const next = res.card
  fixHard(prev, grade, next, nowDate)
  const nowDay = localDateOf(nowDate)
  const nextState = +next.state
  const reps = +next.reps || (+card?.reps || 0) + 1
  const lapses = +next.lapses || (+card?.lapses || 0)
  let fields
  if (isLearningState(nextState)) {
    const dueAt = next.due instanceof Date ? next.due : new Date(next.due)
    fields = {
      due: localDateOf(dueAt),
      dueAt: dueAt.toISOString(),
      lastReviewedAt: nowDay,
      reps,
      lapses,
      intervalDays: 0,
      fsrsState: serializeFsrsCard({
        ...next, due: dueAt, state: nextState, scheduled_days: 0, reps, lapses,
        learning_steps: Math.max(0, Math.round(+next.learning_steps || 0)),
      }),
    }
  } else {
    const dueDay = localDateOf(next.due)
    const intervalDays = Math.max(1, diffISO(dueDay, nowDay))
    fields = {
      due: dueDay,
      dueAt: null,
      lastReviewedAt: nowDay,
      reps,
      lapses,
      intervalDays,
      fsrsState: serializeFsrsCard({
        ...next, due: startOfLocalDay(dueDay), state: State.Review, scheduled_days: intervalDays,
        reps, lapses, learning_steps: 0,
      }),
    }
  }
  const log = {
    ...serializeFsrsLog(res.log),
    itemId: card?.id, cardId: card?.id, noteId: card?.noteId, deckId: card?.deckId,
    date: nowDate.toISOString(), rating: grade, method: 'fsrs',
    state: +prev.state, learning_steps: Math.max(0, Math.round(+prev.learning_steps || 0)),
  }
  return { ...fields, log }
}

// The four button previews: minutes while the card is learning, days once it
// graduates. `minutes` is set only for learning and relearning results.
export function previewFlashcard(card, cfg = {}, now = new Date()) {
  const nowDate = toNow(now)
  const f = flashcardFsrs(cfg)
  const prev = toFsrsCard(card, nowDate)
  let all
  try { all = f.repeat(prev, nowDate) } catch { return [] }
  const today = localDateOf(nowDate)
  return RATINGS.map(rating => {
    const entry = all[rating]
    if (!entry?.card) return { rating, intervalDays: 0, due: null, dueAt: null, minutes: null }
    const next = { ...entry.card }
    fixHard(prev, rating, next, nowDate)
    const state = +next.state
    if (isLearningState(state)) {
      const dueAt = next.due instanceof Date ? next.due : new Date(next.due)
      const minutes = Math.max(1, Math.round((dueAt.getTime() - nowDate.getTime()) / 60000))
      return { rating, intervalDays: 0, due: localDateOf(dueAt), dueAt: dueAt.toISOString(), minutes, state }
    }
    const due = localDateOf(next.due)
    return {
      rating, intervalDays: Math.max(1, diffISO(due, today)), due, dueAt: null, minutes: null, state,
    }
  })
}
