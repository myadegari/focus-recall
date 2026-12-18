// Fixed-ladder implementation behind the shared scheduler interface.
// No FSRS code here: ratings move a step index on the editable ladder.
import { addDaysISO, diffISO, localDateOf, toNow } from './dates.js'

export const DEFAULT_LADDER = [1, 3, 7, 14, 30, 60, 120, 240]
export const RATING_VALUES = [1, 2, 3, 4]

export const normLadder = l => {
  const a = Array.isArray(l) ? l.map(Number).filter(n => isFinite(n) && n > 0).map(n => Math.max(1, Math.round(n))) : []
  return a.length ? a : DEFAULT_LADDER.slice()
}
const clampStep = (step, ladder) => Math.min(Math.max(0, Math.round(+step || 0)), ladder.length - 1)

// Current ladder step of an item. New items carry ladderState; old items fall
// back to stepIndex or the old done marks so migration never loses progress.
export function ladderStepOf(item, ladder = DEFAULT_LADDER) {
  const l = normLadder(ladder)
  if (item?.ladderState && item.ladderState.step != null) return clampStep(item.ladderState.step, l)
  if (item?.stepIndex != null) return clampStep(item.stepIndex, l)
  return Math.min(Math.max(0, (item?.done || []).filter(Boolean).length), l.length - 1)
}

// Step after a rating: Again -2, Hard same, Good +1, Easy +2, inside the ladder.
export function nextLadderStep(step, rating, ladder = DEFAULT_LADDER) {
  const l = normLadder(ladder)
  const s = clampStep(step, l), last = l.length - 1, g = +rating
  if (g === 1) return Math.max(0, s - 2)
  if (g === 2) return s
  if (g === 4) return Math.min(last, s + 2)
  return Math.min(last, s + 1)
}

// Closest rung to a last interval (used when switching from FSRS to the ladder).
export function closestLadderStep(interval, ladder = DEFAULT_LADDER) {
  const l = normLadder(ladder)
  const x = Math.max(1, +interval || 1)
  let best = 0
  for (let i = 1; i < l.length; i++) {
    const d = Math.abs(l[i] - x), bd = Math.abs(l[best] - x)
    if (d < bd) best = i
  }
  return best
}

export class LadderScheduler {
  constructor(cfg = {}) {
    this.method = 'ladder'
    this.cfg = cfg
    this.ladder = normLadder(cfg.ladder)
    this.firstReviewDelayDays = cfg.firstReviewDelayDays || 1
  }

  newState(studyDate) {
    return { step: 0, lastInterval: 0 }
  }

  review(item, rating, now = new Date()) {
    const nowDate = toNow(now)
    const grade = RATING_VALUES.includes(+rating) ? +rating : 3
    const today = localDateOf(nowDate)
    const stepBefore = ladderStepOf(item, this.ladder)
    const step = nextLadderStep(stepBefore, grade, this.ladder)
    const interval = this.ladder[step]
    const due = addDaysISO(today, interval)
    const elapsed = item?.lastReviewedAt ? Math.max(0, diffISO(today, item.lastReviewedAt)) : 0
    const log = {
      itemId: item?.id,
      date: nowDate.toISOString(),
      review: nowDate.toISOString(),
      due: `${due}T00:00:00.000Z`,
      rating: grade,
      method: 'ladder',
      state: stepBefore,
      scheduled_days: interval,
      elapsed_days: elapsed,
    }
    const nextItem = {
      ...item,
      due,
      lastReviewedAt: today,
      reps: (+item?.reps || 0) + 1,
      lapses: (+item?.lapses || 0) + (grade === 1 ? 1 : 0),
      intervalDays: interval,
      ladderState: { step, lastInterval: interval },
    }
    return { item: nextItem, due, log }
  }

  preview(item, now = new Date()) {
    const today = localDateOf(toNow(now))
    const stepBefore = ladderStepOf(item, this.ladder)
    return RATING_VALUES.map(rating => {
      const step = nextLadderStep(stepBefore, rating, this.ladder)
      const intervalDays = this.ladder[step]
      return { rating, intervalDays, due: addDaysISO(today, intervalDays) }
    })
  }

  // Ladder mode has no memory model, so Retrievability is not shown.
  retrievability() { return null }

  // Ladder queue order: oldest due date first, then most days late.
  sortRows(rows) {
    return rows.slice().sort((a, b) => {
      if (a.due !== b.due) return a.due < b.due ? -1 : 1
      if ((b.daysLate || 0) !== (a.daysLate || 0)) return (b.daysLate || 0) - (a.daysLate || 0)
      return String(a.item?.id).localeCompare(String(b.item?.id))
    })
  }
}
