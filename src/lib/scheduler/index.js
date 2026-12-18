// Shared review-scheduling interface. Every view and the store talk to this
// module, never to ts-fsrs or ladder math directly.
//
//   scheduler = schedulerFor(cfg)
//   scheduler.review(item, rating, now) -> { item, due, log }
//   scheduler.preview(item, now)        -> [{ rating, intervalDays, due } x4]
//   scheduler.retrievability(item, now) -> 0..1 (FSRS) or null (ladder)
//
// Both implementations also share the first-study rule: due is set by hand to
// study date + firstReviewDelayDays at the start of that local day.
import {
  addDaysISO, diffISO, localDateOf, startOfLocalDay, todayISO, toNow,
} from './dates.js'
import {
  FsrsScheduler, DEFAULT_FSRS, RETENTION_MIN, RETENTION_MAX,
  normFsrs, serializeFsrsCard, deserializeFsrsCard, rebuildFsrsState,
  makeEmptyFsrsCard, RATING_VALUES,
} from './fsrs.js'
import {
  LadderScheduler, DEFAULT_LADDER, normLadder, ladderStepOf, nextLadderStep,
  closestLadderStep,
} from './ladder.js'

export {
  addDaysISO, diffISO, localDateOf, todayISO, startOfLocalDay,
  DEFAULT_FSRS, RETENTION_MIN, RETENTION_MAX, normFsrs,
  serializeFsrsCard, deserializeFsrsCard, rebuildFsrsState,
  DEFAULT_LADDER, normLadder, ladderStepOf, nextLadderStep, closestLadderStep,
  RATING_VALUES,
}
export const GRADES = RATING_VALUES
export const DEFAULT_CATCH_CAP = 20
export const RETURN_GAP = 7
export const OPTIMIZE_AT = 1000
export const FSRS_PRESETS = [
  { key: 'intensive', retention: 0.95, label: 'presetIntensive', sub: 'presetIntensiveSub' },
  { key: 'balanced', retention: 0.9, label: 'presetBalanced', sub: 'presetBalancedSub' },
  { key: 'light', retention: 0.85, label: 'presetLight', sub: 'presetLightSub' },
]
export const DEFAULT_THRESHOLDS = { soft: 0.5, mid: 2, high: 4 }

const clampInt = (v, min, max, fallback) => {
  const n = Math.round(+v)
  return Number.isFinite(n) && n > 0 ? Math.min(max, Math.max(min, n)) : fallback
}

// Normalise the review-related part of the saved settings.
export function normCfg(cfg = {}) {
  const raw = Array.isArray(cfg) ? { ladder: cfg } : (cfg || {})
  const ladder = normLadder(raw.ladder)
  const fsrs = normFsrs(raw.fsrs)
  const firstReviewDelayDays = clampInt(raw.firstReviewDelayDays, 1, 365, 1)
  const catchCap = clampInt(raw.catchCap, 1, 200, DEFAULT_CATCH_CAP)
  const reviewMethod = raw.reviewMethod === 'ladder' ? 'ladder' : 'fsrs'
  return { reviewMethod, ladder, fsrs, firstReviewDelayDays, catchCap }
}

const schedCache = new Map()
// Build (or reuse) the scheduler that matches the chosen review method.
export function schedulerFor(cfg = {}) {
  const c = normCfg(cfg)
  const key = c.reviewMethod === 'fsrs'
    ? `fsrs|${c.fsrs.requestRetention}|${c.fsrs.maximumInterval}|${c.fsrs.enableFuzz ? 1 : 0}|${c.firstReviewDelayDays}|${c.fsrs.weights ? c.fsrs.weights.join(',') : ''}`
    : `ladder|${c.ladder.join(',')}|${c.firstReviewDelayDays}`
  if (schedCache.has(key)) return schedCache.get(key)
  const s = c.reviewMethod === 'fsrs' ? new FsrsScheduler(c) : new LadderScheduler(c)
  schedCache.set(key, s)
  return s
}

// Fields of a fresh study item. Both method states are created so switching
// methods later never depends on hidden state. First review is due by hand.
export function newItemFields(studyDate, cfg = {}, now = new Date()) {
  const c = normCfg(cfg)
  const date = studyDate || localDateOf(toNow(now))
  const due = addDaysISO(date, c.firstReviewDelayDays)
  const card = makeEmptyFsrsCard(due, toNow(now) || startOfLocalDay(date))
  return {
    due,
    lastReviewedAt: '',
    reps: 0,
    lapses: 0,
    intervalDays: c.firstReviewDelayDays,
    fsrsState: serializeFsrsCard(card),
    ladderState: { step: 0, lastInterval: 0 },
  }
}

// Fresh state for a flashcard: the first show is due at once from a new FSRS
// card. This is not the study rule (first review one day later); flashcards
// never use firstReviewDelayDays.
export function newFlashcardFields(now = new Date(), cfg = {}) {
  const nowDate = toNow(now)
  const today = localDateOf(nowDate)
  const c = normCfg(cfg)
  const card = makeEmptyFsrsCard(today, nowDate)
  return {
    due: today,
    dueAt: null,
    lastReviewedAt: '',
    reps: 0,
    lapses: 0,
    intervalDays: 0,
    fsrsState: serializeFsrsCard(card),
    fsrsRetention: c.fsrs.requestRetention,
  }
}

// Review one item through the chosen method.
export function reviewItem(item, rating, cfg = {}, now = new Date()) {
  const s = schedulerFor(cfg)
  return s.review(item, rating, now)
}

// Intervals under the four rating buttons for one item.
export function previewItem(item, cfg = {}, now = new Date()) {
  const s = schedulerFor(cfg)
  return s.preview(item, now)
}

// Recall probability for FSRS; null in ladder mode so its UI stays hidden.
export function retrievabilityOf(item, cfg = {}, now = new Date()) {
  const s = schedulerFor(cfg)
  return s.retrievability(item, now)
}

export function stepOf(item, ladder = DEFAULT_LADDER) {
  return ladderStepOf(item, ladder)
}

// Does this item have at least one review in any model? Used by book reports.
export function hasReviews(item) {
  return (+item?.reps || 0) > 0 || (item?.reviewHistory?.length || 0) > 0 || stepOf(item) > 0
}

// Days late against the planned interval (display and queue ratio only).
export function overdueOf(item, today, cfg = {}) {
  const c = normCfg(cfg)
  const step = ladderStepOf(item, c.ladder)
  const planned = Math.max(1, +item?.intervalDays || (c.reviewMethod === 'ladder' ? c.ladder[step] : 1) || 1)
  const due = item?.due || item?.dueDate || ''
  const daysLate = due ? Math.max(0, diffISO(today, due)) : 0
  return { daysLate, planned, ratio: daysLate / planned }
}

// ---------------- Migration ----------------
// Old items (v2 done marks, v3 SM-2 fields) get shared fields + both states.
// Old fields are kept untouched, so the migration is reversible and idempotent.
const clampStep = (step, ladder) => Math.min(Math.max(0, Math.round(+step || 0)), ladder.length - 1)

export function migrateItem(it, opts = {}) {
  if (!it || typeof it !== 'object') return it
  const c = normCfg(opts)
  const ladder = c.ladder
  const already = !!(it.fsrsState && it.ladderState && it.due != null && it.reps != null)
  if (already) {
    return {
      ...it,
      due: it.due || it.dueDate || '',
      lastReviewedAt: it.lastReviewedAt || '',
      reps: Math.max(0, +it.reps || 0),
      lapses: Math.max(0, +it.lapses || 0),
      intervalDays: Math.max(0, +it.intervalDays || 0),
      fsrsState: it.fsrsState,
      ladderState: it.ladderState,
    }
  }
  const studyDate = it.date || it.created || todayISO()
  const oldDone = Array.isArray(it.done) ? it.done : []
  const doneCount = oldDone.filter(Boolean).length
  const history = Array.isArray(it.reviewHistory) ? it.reviewHistory : []
  const hasStep = it.stepIndex != null
  const step = hasStep ? clampStep(it.stepIndex, ladder) : Math.min(doneCount, ladder.length - 1)
  const lastIdx = oldDone.reduce((a, v, i) => (v ? i : a), -1)
  const reviewed = hasStep
    ? ((+it.stepIndex || 0) > 0 || !!it.lastReviewedAt || history.length > 0 || doneCount > 0)
    : (doneCount > 0 || history.length > 0 || !!it.lastReviewedAt)

  if (!reviewed) {
    // Untouched item: empty card, due = study date + firstReviewDelayDays.
    // A past due date stays in the past so it joins the overdue queue.
    const due = addDaysISO(studyDate, c.firstReviewDelayDays)
    const card = makeEmptyFsrsCard(due, startOfLocalDay(studyDate))
    return {
      ...it,
      due,
      lastReviewedAt: '',
      reps: 0,
      lapses: 0,
      intervalDays: Math.max(1, +it.intervalDays || c.firstReviewDelayDays),
      fsrsState: serializeFsrsCard(card),
      ladderState: { step: 0, lastInterval: 0 },
    }
  }

  // Reviewed old item: Review-state card, stability ~ last interval, old due kept.
  const lastInterval = Math.max(1, +it.intervalDays || ladder[step] || 1)
  let lastReviewedAt = it.lastReviewedAt || ''
  if (!lastReviewedAt) {
    const hd = history.filter(h => h?.date).map(h => h.date).sort()
    if (hd.length) lastReviewedAt = hd[hd.length - 1]
    else if (lastIdx >= 0) lastReviewedAt = addDaysISO(studyDate, ladder[Math.min(lastIdx, ladder.length - 1)])
    else if (it.dueDate) lastReviewedAt = addDaysISO(it.dueDate, -lastInterval)
  }
  let due = it.dueDate || it.due || ''
  if (!due) due = addDaysISO(studyDate, lastInterval)
  const reps = Math.max(1, history.length || doneCount || step || 1)
  const lapses = Math.max(0, +it.lapses || 0)
  const card = {
    due: startOfLocalDay(due),
    stability: lastInterval,
    difficulty: 5,
    scheduled_days: lastInterval,
    reps,
    lapses,
    learning_steps: 0,
    state: 2, // FSRS State.Review
    last_review: lastReviewedAt ? startOfLocalDay(lastReviewedAt) : undefined,
  }
  return {
    ...it,
    due,
    lastReviewedAt,
    reps,
    lapses,
    intervalDays: lastInterval,
    fsrsState: serializeFsrsCard(card),
    ladderState: { step, lastInterval },
  }
}

export const migrateItems = (items, opts = {}) => (Array.isArray(items) ? items.map(it => migrateItem(it, opts)) : [])

// ---------------- Switching methods ----------------
const logsOf = (logs, itemId) => (Array.isArray(logs) ? logs : [])
  .filter(l => l && l.itemId == itemId && RATING_VALUES.includes(+l.rating) && l.date)
  .slice()
  .sort((a, b) => new Date(a.date) - new Date(b.date))

// Switch methods without changing any current due date. The new method applies
// from the next review. When item logs exist, the FSRS card is rebuilt by replay.
export function switchMethodItems(items, logs, toMethod, cfg = {}, now = new Date()) {
  const c = normCfg(cfg)
  const method = toMethod === 'ladder' ? 'ladder' : 'fsrs'
  return (Array.isArray(items) ? items : []).map(it => {
    if (!it || typeof it !== 'object') return it
    if (!it.due) return it
    const mine = logsOf(logs, it.id)
    if (method === 'fsrs') {
      let fsrsState
      if (mine.length) {
        fsrsState = rebuildFsrsState(it, logs, { ...c, reviewMethod: 'fsrs' }, it.due)
      } else if (it.fsrsState && ((+it.reps || 0) > 0 || +it.fsrsState.state > 0)) {
        // Legacy migrated card with no new logs: keep its memory state, current due.
        fsrsState = { ...it.fsrsState, due: startOfLocalDay(it.due).toISOString() }
      } else {
        fsrsState = serializeFsrsCard(makeEmptyFsrsCard(it.due, now))
      }
      const last = mine.length ? mine[mine.length - 1] : null
      return {
        ...it,
        due: it.due,
        fsrsState,
        reps: mine.length ? +fsrsState.reps || 0 : (+it.reps || 0),
        lapses: mine.length ? +fsrsState.lapses || 0 : (+it.lapses || 0),
        lastReviewedAt: last ? localDateOf(new Date(last.date)) : (it.lastReviewedAt || ''),
      }
    }
    // Switching to the ladder: keep due, pick the rung closest to the last interval.
    const lastInterval = +it.intervalDays || +it.fsrsState?.scheduled_days
      || (it.lastReviewedAt && it.due ? Math.max(1, diffISO(it.due, it.lastReviewedAt)) : 0)
    const reviewed = (+it.reps || 0) > 0 || lastInterval > 0 || !!it.lastReviewedAt
    const step = reviewed ? closestLadderStep(lastInterval || 1, c.ladder) : 0
    const interval = c.ladder[step]
    return { ...it, due: it.due, ladderState: { step, lastInterval: interval } }
  })
}

// Keep ladder items in step with an edited ladder. Due/late reviews stay in
// place; future ladder reviews follow the new rung from their last review.
export function reconcileWithLadder(items, oldLadder, newLadder, today) {
  const oldL = normLadder(oldLadder), newL = normLadder(newLadder)
  const last = newL.length - 1
  return (Array.isArray(items) ? items : []).map(it => {
    if (!it || typeof it != 'object' || !it.due) return it
    const stepBefore = ladderStepOf(it, oldL)
    const step = Math.min(stepBefore, last)
    const oldState = it.ladderState || { step: stepBefore, lastInterval: +it.intervalDays || oldL[stepBefore] || 1 }
    if (it.due <= today) return { ...it, ladderState: { ...oldState, step } }
    const oldInterval = Math.max(1, +oldState.lastInterval || +it.intervalDays || oldL[stepBefore] || 1)
    const interval = newL[step]
    const base = it.lastReviewedAt || addDaysISO(it.due, -oldInterval)
    return {
      ...it,
      intervalDays: interval,
      due: addDaysISO(base, interval),
      ladderState: { step, lastInterval: interval },
    }
  })
}

// ---------------- Queues and catch-up ----------------
// All items due today or earlier, in the chosen method's priority order.
// `now` is injected for deterministic Retrievability ordering in tests.
export function dueReviewItems(S, today, cfg = {}, now) {
  const c = normCfg(cfg)
  const sch = schedulerFor(c)
  const at = toNow(now || `${today}T12:00:00`)
  const rows = []
  for (const it of S?.items || []) {
    if (!it || !it.due || it.due > today) continue
    const o = overdueOf(it, today, c)
    rows.push({
      item: it,
      due: it.due,
      dueDate: it.due,
      daysLate: o.daysLate,
      planned: o.planned,
      ratio: o.ratio,
      stage: ladderStepOf(it, c.ladder),
      retrievability: sch.retrievability(it, at),
    })
  }
  return sch.sortRows(rows, at)
}

export function catchupQueue(S, today, cfg = {}, now) {
  return dueReviewItems(S, today, cfg, now).filter(r => r.due < today)
}

export function todayQueue(S, today, cfg = {}, now) {
  return dueReviewItems(S, today, cfg, now).filter(r => r.due == today)
}

// Assign each overdue review to a day. `spreadDays` (return mode) spreads them
// evenly over that many days; otherwise today takes what is left of the daily
// cap and each following day takes up to `cap`. Nothing is dropped.
export function planCatchup(queue, today, { cap = DEFAULT_CATCH_CAP, doneToday = 0, spreadDays = 0 } = {}) {
  if (!queue.length) return []
  const capN = Math.max(1, Math.round(+cap) || DEFAULT_CATCH_CAP)
  const days = Math.max(0, Math.round(+spreadDays) || 0)
  if (days > 0) {
    const per = Math.max(1, Math.ceil(queue.length / days))
    return queue.map((r, i) => ({ ...r, day: addDaysISO(today, Math.floor(i / per)) }))
  }
  const remaining = Math.max(0, capN - Math.max(0, +doneToday || 0))
  return queue.map((r, i) => i < remaining
    ? { ...r, day: today }
    : { ...r, day: addDaysISO(today, 1 + Math.floor((i - remaining) / capN)) })
}

// ---------------- Stats and future load ----------------
// Expected review load for the next `days` days (today included). Overdue
// reviews count on today because they still need a review.
export function forecastLoad(items, today, days = 7) {
  const out = []
  for (let i = 0; i < days; i++) out.push({ day: addDaysISO(today, i), count: 0 })
  const idx = new Map(out.map((x, i) => [x.day, i]))
  for (const it of items || []) {
    if (!it || !it.due) continue
    if (it.due <= today) out[0].count++
    else if (idx.has(it.due)) out[idx.get(it.due)].count++
  }
  return out
}

const dayOfLog = l => {
  const d = String(l?.date || '')
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d
  const dt = new Date(d)
  return isNaN(dt) ? '' : localDateOf(dt)
}

// Small stats block on the Reading page: today's count, 30-day success rate
// (Good/Easy), and a 7-day load forecast in FSRS mode only.
export function reviewStats(S, today, now = new Date()) {
  const c = normCfg(S?.cfg)
  const logs = Array.isArray(S?.reviewLog) ? S.reviewLog : []
  const start = addDaysISO(today, -29)
  const todayCount = logs.filter(l => dayOfLog(l) === today).length
  const recent = logs.filter(l => { const d = dayOfLog(l); return d && d >= start && d <= today })
  const good = recent.filter(l => +l.rating >= 3).length
  return {
    todayCount,
    successTotal: recent.length,
    successCount: good,
    successRate: recent.length ? good / recent.length : null,
    forecast: c.reviewMethod === 'fsrs' ? forecastLoad(S?.items, today, 7) : null,
  }
}

export const reviewLogCount = S => (Array.isArray(S?.reviewLog) ? S.reviewLog.length : 0)
export const canOptimize = S => reviewLogCount(S) >= OPTIMIZE_AT
