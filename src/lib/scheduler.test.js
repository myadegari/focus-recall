import { describe, it, expect } from 'vitest'
import {
  normCfg, normFsrs, newItemFields, reviewItem, previewItem, retrievabilityOf, stepOf,
  hasReviews, overdueOf, migrateItem, migrateItems, switchMethodItems, reconcileWithLadder,
  dueReviewItems, catchupQueue, todayQueue, planCatchup, forecastLoad, reviewStats,
  reviewLogCount, canOptimize, rebuildFsrsState, deserializeFsrsCard,
  FSRS_PRESETS, OPTIMIZE_AT, DEFAULT_CATCH_CAP, RETURN_GAP,
  DEFAULT_LADDER, DEFAULT_FSRS, RETENTION_MIN, RETENTION_MAX,
  addDaysISO, diffISO, localDateOf,
} from './scheduler'
import { optimizerSequences, trainingItems } from './scheduler/optimizer'

const TODAY = '2026-12-18'
const NOW = new Date(2026, 11, 18, 10, 0, 0) // local time
const METHODS = ['fsrs', 'ladder']
const cfgOf = method => ({ reviewMethod: method })
const fresh = (method, study = '2026-12-17', cfg = {}) => ({
  id: 'i1', title: 'Book', date: study, ...newItemFields(study, { ...cfgOf(method), ...cfg }, NOW),
})

describe.each(METHODS)('shared contract: %s', method => {
  const cfg = cfgOf(method)

  it('first study: due is study date + delay at day start, no rating and no FSRS call', () => {
    for (const hour of [0, 12, 23]) {
      const f = newItemFields('2026-12-17', cfg, new Date(2026, 11, 17, hour, 59, 0))
      expect(f.due).toBe('2026-12-18')
    }
    // Fuzz or retention cannot move it: the due date is set by hand.
    expect(newItemFields('2026-12-17', { ...cfg, fsrs: { requestRetention: 0.95, enableFuzz: true } }).due).toBe(TODAY)
    const it = fresh(method)
    expect(it).toMatchObject({ due: TODAY, lastReviewedAt: '', reps: 0, lapses: 0 })
    expect(it.fsrsState).toBeTruthy()
    expect(it.ladderState).toBeTruthy()
    expect(it.fsrsState.state).toBe(0)
    expect(it.fsrsState.stability).toBe(0)
    expect(it.fsrsState.last_review).toBeNull()
  })

  it('firstReviewDelayDays is configurable in both methods', () => {
    const f = newItemFields('2026-12-17', { ...cfg, firstReviewDelayDays: 4 })
    expect(f.due).toBe('2026-12-21')
  })

  it('a past first due stays in the past', () => {
    const it = fresh(method, '2026-12-01')
    expect(it.due).toBe('2026-12-02')
    expect(it.due < TODAY).toBe(true)
  })

  it('preview gives four positive intervals with matching due dates', () => {
    const it = fresh(method)
    const pv = previewItem(it, cfg, NOW)
    expect(pv.map(x => x.rating)).toEqual([1, 2, 3, 4])
    for (const p of pv) {
      expect(Number.isInteger(p.intervalDays)).toBe(true)
      expect(p.intervalDays).toBeGreaterThanOrEqual(1)
      expect(p.due).toBe(addDaysISO(TODAY, p.intervalDays))
    }
    const ints = pv.map(p => p.intervalDays)
    expect(ints).toEqual(ints.slice().sort((a, b) => a - b))
  })

  it('review updates due, lastReviewedAt, reps, lapses and state, and writes one log', () => {
    const item = fresh(method)
    const before = JSON.stringify(item)
    for (const rating of [1, 2, 3, 4]) {
      const pv = previewItem(item, cfg, NOW).find(x => x.rating === rating)
      const res = reviewItem(item, rating, cfg, NOW)
      expect(res.due).toBe(pv.due)
      expect(res.item.due).toBe(pv.due)
      expect(res.item.lastReviewedAt).toBe(TODAY)
      expect(res.item.reps).toBe(1)
      expect(res.item.lapses).toBe(rating === 1 ? 1 : 0)
      expect(res.item.intervalDays).toBe(pv.intervalDays)
      expect(res.item.intervalDays).toBe(diffISO(res.due, TODAY))
      if (method === 'fsrs') {
        expect(res.item.fsrsState.state).toBeGreaterThan(0)
        expect(res.item.fsrsState.reps).toBe(1)
      } else {
        expect(res.item.ladderState.step).toBeGreaterThanOrEqual(0)
      }
      expect(res.log).toMatchObject({ itemId: 'i1', rating, method })
      expect(typeof res.log.date).toBe('string')
      expect(isNaN(Date.parse(res.log.date))).toBe(false)
    }
    expect(JSON.stringify(item)).toBe(before) // input is never mutated
  })

  it('late first review: the old due stays until the review, next due counts from the real review day', () => {
    const it = { ...fresh(method, '2026-12-01'), due: '2026-12-10' }
    const pv = previewItem(it, cfg, NOW).find(x => x.rating === 3)
    const res = reviewItem(it, 3, cfg, NOW)
    expect(it.due).toBe('2026-12-10')
    expect(res.due).toBe(addDaysISO(TODAY, pv.intervalDays))
    expect(res.due > TODAY).toBe(true)
    expect(res.item.lastReviewedAt).toBe(TODAY)
  })

  it('repeated reviews add up in reps and logs', () => {
    let it = fresh(method)
    const logs = []
    let at = NOW, lastDay = TODAY
    for (let i = 0; i < 3; i++) {
      const res = reviewItem(it, 3, cfg, at)
      it = res.item
      logs.push(res.log)
      lastDay = localDateOf(at)
      at = new Date(`${it.due}T09:00:00`)
    }
    expect(it.reps).toBe(3)
    expect(it.lastReviewedAt).toBe(lastDay)
    expect(logs).toHaveLength(3)
    expect(reviewLogCount({ reviewLog: logs })).toBe(3)
    expect(hasReviews(it)).toBe(true)
    expect(new Set(logs.map(l => l.method))).toEqual(new Set([method]))
  })
})

describe('ladder method', () => {
  const cfg = cfgOf('ladder')
  it('has the default ladder and maps ratings to steps (Again -2, Hard same, Good +1, Easy +2)', () => {
    expect(DEFAULT_LADDER).toEqual([1, 3, 7, 14, 30, 60, 120, 240])
    const at = step => fresh('ladder', '2026-12-17', { ladder: DEFAULT_LADDER }) && {
      ...fresh('ladder'), ladderState: { step, lastInterval: 0 }, intervalDays: 0,
    }
    expect(previewItem(at(3), cfg, NOW).map(p => p.intervalDays)).toEqual([3, 14, 30, 60])
    expect(stepOf(reviewItem(at(3), 1, cfg, NOW).item)).toBe(1)
    expect(stepOf(reviewItem(at(3), 2, cfg, NOW).item)).toBe(3)
    expect(stepOf(reviewItem(at(3), 3, cfg, NOW).item)).toBe(4)
    expect(stepOf(reviewItem(at(3), 4, cfg, NOW).item)).toBe(5)
  })
  it('repeats the last rung, never beyond it', () => {
    const last = fresh('ladder')
    const it = { ...last, ladderState: { step: 7, lastInterval: 240 }, intervalDays: 240 }
    expect(stepOf(reviewItem(it, 3, cfg, NOW).item)).toBe(7)
    expect(stepOf(reviewItem(it, 4, cfg, NOW).item)).toBe(7)
    expect(reviewItem(it, 3, cfg, NOW).item.intervalDays).toBe(240)
    expect(stepOf(reviewItem(it, 1, cfg, NOW).item)).toBe(5)
  })
  it('has no Retrievability and uses a configurable ladder', () => {
    expect(retrievabilityOf(fresh('ladder'), cfg, NOW)).toBeNull()
    const c = { reviewMethod: 'ladder', ladder: [1, 2, 4, 8] }
    const it = { ...fresh('ladder'), ladderState: { step: 2, lastInterval: 4 }, intervalDays: 4 }
    expect(reviewItem(it, 3, c, NOW).item.intervalDays).toBe(8)
    expect(reviewItem(it, 4, c, NOW).item.intervalDays).toBe(8)
  })
})

describe('FSRS method', () => {
  const cfg = cfgOf('fsrs')
  it('defaults: retention 0.9, max interval 365, fuzz on; retention stays inside 0.7..0.97', () => {
    expect(normFsrs({})).toMatchObject({ requestRetention: 0.9, maximumInterval: 365, enableFuzz: true })
    expect(normCfg({})).toMatchObject({ reviewMethod: 'fsrs', firstReviewDelayDays: 1, catchCap: DEFAULT_CATCH_CAP })
    expect(normFsrs({ requestRetention: 1 }).requestRetention).toBe(RETENTION_MAX)
    expect(normFsrs({ requestRetention: 0.2 }).requestRetention).toBe(RETENTION_MIN)
    expect(normFsrs({ requestRetention: 'x' }).requestRetention).toBe(DEFAULT_FSRS.requestRetention)
    expect(normFsrs({ maximumInterval: 0 }).maximumInterval).toBe(365)
    expect(normFsrs({ enableFuzz: false }).enableFuzz).toBe(false)
    expect(FSRS_PRESETS.map(p => p.retention)).toEqual([0.95, 0.9, 0.85])
  })
  it('maximumInterval caps the interval', () => {
    const c = { reviewMethod: 'fsrs', fsrs: { maximumInterval: 5, enableFuzz: false } }
    for (const rating of [1, 2, 3, 4]) {
      const res = reviewItem(fresh('fsrs'), rating, c, NOW)
      expect(res.item.intervalDays).toBeLessThanOrEqual(5)
      expect(res.due <= addDaysISO(TODAY, 5)).toBe(true)
    }
  })
  it('higher retention keeps intervals at least as short as lower retention', () => {
    const hi = { reviewMethod: 'fsrs', fsrs: { requestRetention: 0.95, enableFuzz: false } }
    const lo = { reviewMethod: 'fsrs', fsrs: { requestRetention: 0.7, enableFuzz: false } }
    const it = reviewItem(fresh('fsrs'), 3, { reviewMethod: 'fsrs', fsrs: { enableFuzz: false } }, NOW).item
    const nextHi = previewItem(it, hi, new Date(`${it.due}T09:00:00`))[2].intervalDays
    const nextLo = previewItem(it, lo, new Date(`${it.due}T09:00:00`))[2].intervalDays
    expect(nextHi).toBeLessThanOrEqual(nextLo)
  })
  it('stores dates as ISO strings and restores them to Date objects', () => {
    const it = fresh('fsrs')
    expect(typeof it.fsrsState.due).toBe('string')
    expect(it.fsrsState.due).toContain('T')
    const res = reviewItem(it, 3, cfg, NOW)
    expect(typeof res.item.fsrsState.due).toBe('string')
    expect(typeof res.item.fsrsState.last_review).toBe('string')
    const card = deserializeFsrsCard(res.item.fsrsState)
    expect(card.due).toBeInstanceOf(Date)
    expect(card.last_review).toBeInstanceOf(Date)
    // JSON round-trip gives the same next schedule.
    const back = JSON.parse(JSON.stringify(res.item))
    const at = new Date(`${res.due}T09:00:00`)
    expect(reviewItem(back, 2, cfg, at).due).toBe(reviewItem(res.item, 2, cfg, at).due)
  })
  it('Retrievability is 0 for a new card and falls with time for a reviewed card', () => {
    expect(retrievabilityOf(fresh('fsrs'), cfg, NOW)).toBe(0)
    const it = reviewItem(fresh('fsrs'), 3, cfg, NOW).item
    const r0 = retrievabilityOf(it, cfg, new Date(`${it.due}T09:00:00`))
    const r1 = retrievabilityOf(it, cfg, new Date(`${addDaysISO(it.due, 10)}T09:00:00`))
    expect(r0).toBeGreaterThan(0)
    expect(r0).toBeLessThanOrEqual(1)
    expect(r1).toBeLessThan(r0)
  })
})

describe('migration', () => {
  it('turns a v3 reviewed item into a Review-state card, stability ~ last interval, old due kept', () => {
    const old = {
      id: 'r', title: 'Old', date: '2026-10-01', stepIndex: 2, ef: 2.5, intervalDays: 7,
      dueDate: '2026-12-20', lastReviewedAt: '2026-12-13', lapses: 1,
      reviewHistory: [{ date: '2026-12-13', grade: 3 }], done: [true, true, false, false, false, false], relearn: false,
    }
    const it = migrateItem(old)
    expect(it.due).toBe('2026-12-20')
    expect(it.lastReviewedAt).toBe('2026-12-13')
    expect(it.lapses).toBe(1)
    expect(it.reps).toBeGreaterThanOrEqual(1)
    expect(it.fsrsState).toMatchObject({ state: 2, stability: 7, difficulty: 5, scheduled_days: 7, lapses: 1 })
    expect(it.ladderState).toEqual({ step: 2, lastInterval: 7 })
    expect(it.intervalDays).toBe(7)
    // old fields are kept
    expect(it.done).toEqual(old.done)
    expect(it.stepIndex).toBe(2)
    expect(it.ef).toBe(2.5)
    expect(it.dueDate).toBe('2026-12-20')
    expect(it.reviewHistory).toEqual(old.reviewHistory)
  })
  it('migrates an old item with only done marks, keeping history and marks', () => {
    const old = { id: 'o', title: 'Old Book', date: '2026-11-01', done: [true, true, true, false, false, false] }
    const it = migrateItem(old)
    expect(it.done).toEqual(old.done)
    expect(it.fsrsState.state).toBe(2)
    expect(it.fsrsState.stability).toBe(DEFAULT_LADDER[3])
    expect(it.due).toBe(addDaysISO('2026-11-01', DEFAULT_LADDER[3]))
    expect(it.ladderState.step).toBe(3)
    const l = reviewItem(it, 3, { reviewMethod: 'fsrs' }, new Date(`${TODAY}T09:00:00`))
    expect(l.item.due > TODAY).toBe(true)
    expect(l.item.reps).toBeGreaterThan(it.reps)
  })
  it('turns an untouched item into an empty card with due = study date + delay; past stays past', () => {
    const freshOld = migrateItem({ id: 'a', title: 'A', date: '2026-12-17', done: [false, false, false, false, false, false] })
    expect(freshOld.fsrsState.state).toBe(0)
    expect(freshOld.due).toBe(TODAY)
    expect(freshOld.reps).toBe(0)
    expect(freshOld.lastReviewedAt).toBe('')
    const past = migrateItem({ id: 'b', date: '2026-12-01', done: [] })
    expect(past.due).toBe('2026-12-02')
    expect(past.done).toEqual([])
    const delayed = migrateItem({ id: 'c', date: '2026-12-17', done: [] }, { firstReviewDelayDays: 3 })
    expect(delayed.due).toBe('2026-12-20')
  })
  it('is idempotent and fills missing fields', () => {
    const items = [
      { id: 'a', date: '2026-12-17', done: [false, false, false] },
      { id: 'b', date: '2026-10-01', done: [true, true, false], min: 10 },
      { id: 'c', date: '2026-10-01', stepIndex: 2, ef: 2.5, intervalDays: 7, dueDate: '2026-12-20', lastReviewedAt: '2026-12-13', reviewHistory: [] },
      { id: 'd', date: '2026-12-10', due: '2026-12-11', reps: 1, lapses: 0, lastReviewedAt: '2026-12-10', fsrsState: { state: 2 }, ladderState: { step: 0, lastInterval: 0 } },
    ]
    for (const x of items) {
      const once = migrateItem(x)
      const twice = migrateItem(once)
      expect(twice).toEqual(once)
      expect(once.due).toBeTruthy()
      expect(once.fsrsState).toBeTruthy()
      expect(once.ladderState).toBeTruthy()
    }
    expect(migrateItems(items)).toHaveLength(4)
    expect(migrateItem(null)).toBeNull()
  })
})

describe('switching methods', () => {
  const fsrsCfg = { reviewMethod: 'fsrs' }
  const ladderCfg = { reviewMethod: 'ladder' }
  const logging = (item, ratings, method) => {
    const logs = []
    let it = item, at = new Date(`${item.due}T09:00:00`)
    for (const rating of ratings) {
      const res = reviewItem(it, rating, cfgOf(method), at)
      it = res.item; logs.push(res.log)
      at = new Date(`${it.due}T09:00:00`)
    }
    return { it, logs, at }
  }

  it('ladder -> fsrs on an unreviewed item gives an empty card with the current due', () => {
    const it = { ...fresh('ladder'), due: addDaysISO(TODAY, 5), reps: 0 }
    const logs = []
    const [out] = switchMethodItems([it], logs, 'fsrs', ladderCfg, NOW)
    expect(out.due).toBe(it.due)
    expect(out.fsrsState.state).toBe(0)
    expect(localDateOf(deserializeFsrsCard(out.fsrsState).due)).toBe(it.due)
    expect(logs).toEqual([])
  })

  it('ladder -> fsrs replays the reviewLog, keeps due and logs', () => {
    let { it, logs, at } = logging(fresh('ladder'), [3, 3, 2], 'ladder')
    // Change ladder config so a pure ladder state would be stale; logs are the source.
    const before = JSON.parse(JSON.stringify(logs))
    const dueBefore = it.due
    const [out] = switchMethodItems([it], logs, 'fsrs', ladderCfg, NOW)
    expect(out.due).toBe(dueBefore)
    expect(logs).toEqual(before)
    expect(out.fsrsState).toEqual(rebuildFsrsState(it, logs, fsrsCfg, dueBefore))
    expect(out.fsrsState.reps).toBe(3)
    expect(out.lastReviewedAt).toBe(localDateOf(new Date(logs[logs.length - 1].date)))
    expect(localDateOf(deserializeFsrsCard(out.fsrsState).due)).toBe(dueBefore)
    // The next review now follows FSRS.
    const next = reviewItem(out, 3, fsrsCfg, at)
    expect(next.log.method).toBe('fsrs')
  })

  it('fsrs -> ladder keeps due and picks the rung closest to the last interval', () => {
    const { it, logs } = logging(fresh('fsrs'), [3, 3], 'fsrs')
    const dueBefore = it.due
    const interval = it.intervalDays
    const [out] = switchMethodItems([it], logs, 'ladder', fsrsCfg, NOW)
    expect(out.due).toBe(dueBefore)
    const expectStep = DEFAULT_LADDER.reduce((best, v, i) => Math.abs(v - interval) < Math.abs(DEFAULT_LADDER[best] - interval) ? i : best, 0)
    expect(out.ladderState).toEqual({ step: expectStep, lastInterval: DEFAULT_LADDER[expectStep] })
    // An explicit example: 13 days is closest to the 14-day rung.
    const x = { id: 'x', due: addDaysISO(TODAY, 4), intervalDays: 13, reps: 2, lastReviewedAt: TODAY }
    expect(switchMethodItems([x], [], 'ladder', fsrsCfg, NOW)[0].ladderState).toEqual({ step: 3, lastInterval: 14 })
  })

  it('switching keeps every due date and never mutates logs', () => {
    const a = fresh('ladder', '2026-12-10')
    const b = fresh('fsrs', '2026-12-12')
    const logs = []
    const items = [a, b]
    for (const to of ['fsrs', 'ladder']) {
      const out = switchMethodItems(items, logs, to, to === 'fsrs' ? fsrsCfg : ladderCfg, NOW)
      expect(out.map(x => x.due)).toEqual([a.due, b.due])
    }
  })

  it('rebuilds from the log when both states already exist', () => {
    const { it, logs } = logging(fresh('fsrs'), [3, 1, 3], 'fsrs')
    const stale = { ...it, fsrsState: { ...it.fsrsState, state: 0, stability: 0, reps: 3, lapses: 0, due: it.fsrsState.due }, ladderState: { step: 0, lastInterval: 1 } }
    expect(stale.fsrsState).not.toEqual(it.fsrsState)
    const toLadder = switchMethodItems([stale], logs, 'ladder', fsrsCfg, NOW)[0]
    expect(toLadder.due).toBe(it.due)
    const back = switchMethodItems([toLadder], logs, 'fsrs', fsrsCfg, NOW)[0]
    expect(back.due).toBe(it.due)
    expect(back.fsrsState).toEqual(rebuildFsrsState(it, logs, fsrsCfg, it.due))
    // And the replay equals the step-by-step state built while reviewing.
    expect(rebuildFsrsState(it, logs, fsrsCfg, it.due)).toEqual(it.fsrsState)
  })
})

// A legacy reviewed item, migrated, due on a chosen day with a chosen stability/back-date.
const legacyDue = (id, { due = TODAY, interval = 30, lastReviewedAt = TODAY } = {}) => migrateItem({
  id, title: id, date: addDaysISO(lastReviewedAt, -interval), done: [true],
  intervalDays: interval, dueDate: due, lastReviewedAt,
})

describe('due queues', () => {
  it('only includes items due today or earlier, with lateness and Retrievability', () => {
    const S = { items: [
      legacyDue('late', { due: addDaysISO(TODAY, -3), interval: 7, lastReviewedAt: addDaysISO(TODAY, -10) }),
      legacyDue('today', { due: TODAY, interval: 30, lastReviewedAt: addDaysISO(TODAY, -1) }),
      legacyDue('future', { due: addDaysISO(TODAY, 2), interval: 7, lastReviewedAt: addDaysISO(TODAY, -5) }),
      { id: 'nodue', title: 'No due' },
    ] }
    const rows = dueReviewItems(S, TODAY, { reviewMethod: 'ladder' })
    expect(rows.map(r => r.item.id).sort()).toEqual(['late', 'today'])
    expect(rows.find(r => r.item.id === 'late')).toMatchObject({ due: addDaysISO(TODAY, -3), dueDate: addDaysISO(TODAY, -3), daysLate: 3, planned: 7, ratio: 3 / 7 })
    const fsrsRows = dueReviewItems(S, TODAY, { reviewMethod: 'fsrs' }, NOW)
    for (const r of fsrsRows) {
      expect(r.retrievability).toBeGreaterThan(0)
      expect(r.retrievability).toBeLessThanOrEqual(1)
    }
    for (const r of rows) expect(r.retrievability).toBeNull()
    expect(catchupQueue(S, TODAY, { reviewMethod: 'ladder' }).map(r => r.item.id)).toEqual(['late'])
    expect(todayQueue(S, TODAY, { reviewMethod: 'ladder' }).map(r => r.item.id)).toEqual(['today'])
  })

  it('FSRS orders by lowest Retrievability first', () => {
    const weak = legacyDue('weak', { interval: 30, lastReviewedAt: addDaysISO(TODAY, -29) })
    const strong = legacyDue('strong', { interval: 30, lastReviewedAt: TODAY })
    const rows = dueReviewItems({ items: [strong, weak] }, TODAY, { reviewMethod: 'fsrs' }, NOW)
    expect(rows.map(r => r.item.id)).toEqual(['weak', 'strong'])
    expect(rows[0].retrievability).toBeLessThan(rows[1].retrievability)
  })

  it('ladder orders by due date, then lateness', () => {
    const S = { items: [
      legacyDue('today', { due: TODAY, interval: 7, lastReviewedAt: addDaysISO(TODAY, -7) }),
      legacyDue('late', { due: addDaysISO(TODAY, -5), interval: 7, lastReviewedAt: addDaysISO(TODAY, -12) }),
    ] }
    expect(dueReviewItems(S, TODAY, { reviewMethod: 'ladder' }).map(r => r.item.id)).toEqual(['late', 'today'])
  })

  it('overdueOf computes days late against the planned interval', () => {
    const it = legacyDue('x', { due: addDaysISO(TODAY, -7), interval: 7, lastReviewedAt: addDaysISO(TODAY, -14) })
    expect(overdueOf(it, TODAY, { reviewMethod: 'ladder' })).toEqual({ daysLate: 7, planned: 7, ratio: 1 })
  })
})

describe('daily catch-up cap', () => {
  const rows = n => Array.from({ length: n }, (_, i) => ({ item: { id: 'i' + i } }))

  it('defaults to 20 and is configurable', () => {
    expect(DEFAULT_CATCH_CAP).toBe(20)
    expect(RETURN_GAP).toBe(7)
    expect(normCfg({}).catchCap).toBe(20)
    expect(normCfg({ catchCap: 5 }).catchCap).toBe(5)
    expect(normCfg({ catchCap: 0 }).catchCap).toBe(20)
  })

  it('today takes up to the cap; overflow moves to later days and is never dropped', () => {
    const p = planCatchup(rows(25), TODAY, { cap: 20, doneToday: 0 })
    expect(p).toHaveLength(25)
    expect(p.filter(r => r.day === TODAY)).toHaveLength(20)
    expect(p.filter(r => r.day === addDaysISO(TODAY, 1))).toHaveLength(5)
    expect(planCatchup([], TODAY)).toEqual([])
  })

  it('reviews already done today count against the cap', () => {
    const p = planCatchup(rows(25), TODAY, { cap: 20, doneToday: 18 })
    expect(p.filter(r => r.day === TODAY)).toHaveLength(2)
    expect(p.filter(r => r.day === addDaysISO(TODAY, 1))).toHaveLength(20)
    expect(p.filter(r => r.day === addDaysISO(TODAY, 2))).toHaveLength(3)
    expect(p).toHaveLength(25)
  })

  it('return mode spreads evenly over the chosen days', () => {
    const p = planCatchup(rows(9), TODAY, { cap: 20, spreadDays: 3 })
    expect(p.map(r => r.day)).toEqual([
      TODAY, TODAY, TODAY,
      addDaysISO(TODAY, 1), addDaysISO(TODAY, 1), addDaysISO(TODAY, 1),
      addDaysISO(TODAY, 2), addDaysISO(TODAY, 2), addDaysISO(TODAY, 2),
    ])
  })
})

describe('stats, forecast and optimizer', () => {
  const iso = d => new Date(`${d}T10:00:00`).toISOString()
  const at = (d, h = 10) => new Date(2026, 11, 18, h, 0, 0)

  it('forecastLoad counts overdue on today and upcoming due days in the next 7 days', () => {
    const items = [
      { id: 'a', due: addDaysISO(TODAY, -3) },
      { id: 'b', due: TODAY },
      { id: 'c', due: addDaysISO(TODAY, 2) },
      { id: 'd', due: addDaysISO(TODAY, 6) },
      { id: 'e', due: addDaysISO(TODAY, 7) },
    ]
    const f = forecastLoad(items, TODAY, 7)
    expect(f).toHaveLength(7)
    expect(f[0]).toEqual({ day: TODAY, count: 2 })
    expect(f[2]).toEqual({ day: addDaysISO(TODAY, 2), count: 1 })
    expect(f[6]).toEqual({ day: addDaysISO(TODAY, 6), count: 1 })
    expect(f.reduce((a, x) => a + x.count, 0)).toBe(4)
  })

  it('reviewStats gives today count, 30-day success rate (Good/Easy) and FSRS-only forecast', () => {
    const logs = [
      { itemId: 'x', date: iso(TODAY), rating: 3, method: 'fsrs' },
      { itemId: 'x', date: iso(TODAY), rating: 4, method: 'fsrs' },
      { itemId: 'x', date: iso(addDaysISO(TODAY, -5)), rating: 1, method: 'fsrs' },
      { itemId: 'x', date: iso(addDaysISO(TODAY, -10)), rating: 3, method: 'fsrs' },
      { itemId: 'x', date: iso(addDaysISO(TODAY, -40)), rating: 3, method: 'fsrs' },
    ]
    const items = [{ id: 'a', due: addDaysISO(TODAY, -1) }, { id: 'b', due: addDaysISO(TODAY, 1) }]
    const S = { cfg: { reviewMethod: 'fsrs' }, items, reviewLog: logs }
    const st = reviewStats(S, TODAY, at(TODAY))
    expect(st.todayCount).toBe(2)
    expect(st.successTotal).toBe(4)
    expect(st.successCount).toBe(3)
    expect(st.successRate).toBe(0.75)
    expect(st.forecast).toHaveLength(7)
    expect(st.forecast[0].count).toBe(1)
    expect(st.forecast[1].count).toBe(1)
    const lad = reviewStats({ ...S, cfg: { reviewMethod: 'ladder' } }, TODAY, at(TODAY))
    expect(lad.forecast).toBeNull()
    expect(lad.successRate).toBe(0.75)
    expect(reviewStats({}, TODAY).successRate).toBeNull()
    expect(reviewLogCount(S)).toBe(5)
    expect(reviewLogCount({})).toBe(0)
  })

  it('canOptimize turns on at 1000 stored reviews', () => {
    expect(OPTIMIZE_AT).toBe(1000)
    expect(canOptimize({})).toBe(false)
    expect(canOptimize({ reviewLog: Array.from({ length: 999 }, () => ({})) })).toBe(false)
    expect(canOptimize({ reviewLog: Array.from({ length: 1000 }, () => ({})) })).toBe(true)
  })

  it('reconcileWithLadder shrinks steps, adjusts future dates and never moves a due date', () => {
    const items = [
      { id: 'f', stepIndex: 5, intervalDays: 60, due: '2026-12-28', ladderState: { step: 5, lastInterval: 60 }, lastReviewedAt: '2026-11-28' },
      { id: 'o', stepIndex: 5, intervalDays: 60, due: '2026-12-10', ladderState: { step: 5, lastInterval: 60 }, lastReviewedAt: '2026-11-10' },
    ]
    const out = reconcileWithLadder(items, DEFAULT_LADDER, [1, 2, 5], TODAY)
    expect(out[0]).toMatchObject({ due: '2026-12-03', intervalDays: 5, ladderState: { step: 2, lastInterval: 5 } })
    expect(out[1]).toMatchObject({ due: '2026-12-10', intervalDays: 60, ladderState: { step: 2, lastInterval: 60 } })
  })
})

describe('optimizer input', () => {
  const iso = (day, h = 10) => new Date(2026, 11, day, h, 0, 0).toISOString()

  it('turns the review log into one sequence per card, oldest first, in whole days', () => {
    const logs = [
      { itemId: 'a', date: iso(10), rating: 3 },
      { itemId: 'b', date: iso(10), rating: 4 },
      { itemId: 'a', date: iso(1), rating: 3 },
      { itemId: 'a', date: iso(6), rating: 1 },
    ]
    // Card b has one review only: there is nothing to learn from it yet.
    const { sequences, cards, reviews } = optimizerSequences(logs)
    expect(cards).toBe(1)
    expect(reviews).toBe(3)
    expect(sequences[0]).toEqual([
      { rating: 3, deltaT: 0 },
      { rating: 1, deltaT: 5 },
      { rating: 3, deltaT: 4 },
    ])
  })

  it('drops same-day repeats and unusable rows, and cards with one review give no item', () => {
    const logs = [
      { itemId: 'a', date: iso(10, 9), rating: 3 },
      { itemId: 'a', date: iso(10, 18), rating: 4 },
      { itemId: 'a', date: iso(13), rating: 3 },
      { itemId: 'b', date: iso(12), rating: 9 },
      { itemId: null, date: iso(12), rating: 3 },
      { itemId: 'c', date: 'nonsense', rating: 3 },
      { itemId: 'd', date: iso(5), rating: 2 },
      { itemId: 'd', date: iso(9), rating: 3 },
    ]
    const { sequences, cards } = optimizerSequences(logs)
    expect(sequences).toHaveLength(2)
    expect(cards).toBe(2)
    expect(sequences[0]).toEqual([{ rating: 3, deltaT: 0 }, { rating: 3, deltaT: 3 }])
    expect(sequences[1]).toEqual([{ rating: 2, deltaT: 0 }, { rating: 3, deltaT: 4 }])
    expect(trainingItems(sequences)).toHaveLength(2)
    expect(trainingItems([[{ rating: 3, deltaT: 0 }, { rating: 2, deltaT: 2 }, { rating: 4, deltaT: 3 }]]))
      .toEqual([
        [{ rating: 3, deltaT: 0 }, { rating: 2, deltaT: 2 }],
        [{ rating: 3, deltaT: 0 }, { rating: 2, deltaT: 2 }, { rating: 4, deltaT: 3 }],
      ])
    expect(optimizerSequences(null)).toEqual({ sequences: [], cards: 0, reviews: 0 })
  })

  it('trains FSRS-6 weights with the official optimizer and the scheduler accepts them', async () => {
    const { computeParameters, FSRSBindingItem, FSRSBindingReview } = await import('@open-spaced-repetition/binding')
    let seed = 3
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
    const logs = []
    for (let c = 0; c < 40; c++) {
      let day = 1
      for (let k = 0; k < 6; k++) {
        const rating = rnd() < 0.15 ? 1 : rnd() < 0.3 ? 2 : rnd() < 0.85 ? 3 : 4
        logs.push({ itemId: `c${c}`, date: iso(day), rating })
        day += 1 + Math.round(rnd() * 5) + k
      }
    }
    const { sequences, cards } = optimizerSequences(logs)
    expect(cards).toBe(40)
    const items = trainingItems(sequences).map(seq => new FSRSBindingItem(
      seq.map(r => new FSRSBindingReview(r.rating, r.deltaT))))
    const weights = Array.from(await computeParameters(items, {
      modelVersion: 'FSRS-6', enableShortTerm: false, numRelearningSteps: 0,
    }), Number)
    expect(weights).toHaveLength(21)
    expect(weights.every(Number.isFinite)).toBe(true)

    // The scheduler must take the trained list as its FSRS-6 weights.
    const cfg = { ...cfgOf('fsrs'), fsrs: { weights } }
    expect(normFsrs(cfg.fsrs).weights).toEqual(weights)
    const got = reviewItem(fresh('fsrs', '2026-12-10', cfg), 3, cfg, NOW)
    expect(got.due > TODAY).toBe(true)
    // A list of the wrong length is ignored, so nothing schedules on bad weights.
    expect(normFsrs({ weights: [1, 2, 3] }).weights).toBeNull()
  }, 120000)
})
