import { describe, it, expect } from 'vitest'
import { normalizeFc, newFlashcardFields } from './store/model.js'
import { queueFor, gradeCard, previewCard, cardPhase } from './store/queue.js'
import { cardRow } from './anki-format/write.js'
import { importCardSchedule } from './anki-format/schedule.js'
import { todayISO } from '../lib/scheduler/index.js'

// Local-time "now" so day boundaries are the same in every timezone.
const NOW = new Date(2026, 11, 18, 10, 0, 0)
const DAY = 86400000
const plus = (date, ms) => new Date(date.getTime() + ms)

const mkCard = (id = 1) => ({
  id, noteId: 1, templateIndex: 0, deckId: 1, suspended: false, buried: false,
  ...newFlashcardFields(NOW, {}),
})
const fcWith = (...cards) => { const fc = normalizeFc({}); fc.cards = cards; return fc }
const previewOf = (card, at) => Object.fromEntries(previewCard(card, {}, at).map(p => [p.rating, p]))

describe('Anki minute learning steps', () => {
  it('shows new card steps as Again 1m, Hard 6m, Good 10m', () => {
    const p = previewOf(mkCard(), NOW)
    expect(p[1].minutes).toBe(1)
    expect(p[2].minutes).toBe(6)
    expect(p[3].minutes).toBe(10)
    expect(Date.parse(p[2].dueAt) - NOW.getTime()).toBe(330000) // Anki's hard delay: 5.5 min
    expect(Date.parse(p[3].dueAt) - NOW.getTime()).toBe(600000)
    expect(p[4].minutes).toBeNull()
    expect(p[4].intervalDays).toBeGreaterThanOrEqual(1)
  })

  it('schedules Again 1m, then Good 10m, then graduates after 1 day', () => {
    const fc = fcWith(mkCard(1))
    const again = gradeCard(fc, 1, 1, {}, NOW)
    const c1 = again.fc.cards[0]
    expect(cardPhase(c1)).toBe('learning')
    expect(c1.fsrsState.state).toBe(1)
    expect(c1.dueAt).toBe(plus(NOW, 60000).toISOString())
    expect(c1.due).toBe(todayISO(NOW))
    expect(c1.intervalDays).toBe(0)
    expect(again.fc.dayLog.byDeck[1].new).toBe(1)

    // Counted as learning today right away, but not due to study until the minute is up.
    const early = queueFor(again.fc, null, {}, plus(NOW, 59000))
    expect(early.counts).toMatchObject({ learning: 1, new: 0 })
    expect(early.learning).toHaveLength(0)
    expect(early.ids).toEqual([1])
    const dueNow = queueFor(again.fc, null, {}, plus(NOW, 60000))
    expect(dueNow.counts.learning).toBe(1)
    expect(dueNow.learning.map(c => c.id)).toEqual([1])
    expect(dueNow.ids).toEqual([1])

    const at1 = plus(NOW, 60000)
    const p1 = previewOf(c1, at1)
    expect([p1[1].minutes, p1[2].minutes, p1[3].minutes]).toEqual([1, 6, 10])
    expect(p1[4].intervalDays).toBeGreaterThanOrEqual(1)

    const good = gradeCard(again.fc, 1, 3, {}, at1)
    const c2 = good.fc.cards[0]
    expect(c2.fsrsState.state).toBe(1)
    expect(c2.fsrsState.learning_steps).toBe(1)
    expect(c2.dueAt).toBe(plus(at1, 600000).toISOString())

    // At the last step Anki's Hard is the step again (10m), not the average.
    const at2 = plus(at1, 600000)
    const p2 = previewOf(c2, at2)
    expect([p2[1].minutes, p2[2].minutes]).toEqual([1, 10])
    expect(p2[3].minutes).toBeNull()
    expect(p2[3].intervalDays).toBe(1)

    const grad = gradeCard(good.fc, 1, 3, {}, at2)
    const c3 = grad.fc.cards[0]
    expect(cardPhase(c3)).toBe('review')
    expect(c3.fsrsState.state).toBe(2)
    expect(c3.dueAt).toBeNull()
    expect(c3.due).toBe(todayISO(plus(at2, DAY)))
    expect(c3.intervalDays).toBe(1)
    expect(c3.fsrsState.learning_steps).toBe(0)
  })

  it('keeps Hard on the first step at 5.5 minutes and the last step at 10 minutes', () => {
    const fc = fcWith(mkCard(1))
    const hard = gradeCard(fc, 1, 2, {}, NOW)
    const c = hard.fc.cards[0]
    expect(c.fsrsState.state).toBe(1)
    expect(c.dueAt).toBe(plus(NOW, 330000).toISOString())

    const good = gradeCard(fcWith(mkCard(2)), 2, 3, {}, NOW)
    const at = plus(NOW, 600000)
    const p = previewOf(good.fc.cards[0], at)
    expect(p[2].minutes).toBe(10)
    const h2 = gradeCard(good.fc, 2, 2, {}, at)
    expect(h2.fc.cards[0].fsrsState.state).toBe(1)
    expect(h2.fc.cards[0].fsrsState.learning_steps).toBe(1)
    expect(h2.fc.cards[0].dueAt).toBe(plus(at, 600000).toISOString())
  })

  it('relearns a lapsed review card after 10 minutes (Hard 15m)', () => {
    const fc = fcWith(mkCard(1))
    const easy = gradeCard(fc, 1, 4, {}, NOW)
    const review = easy.fc.cards[0]
    expect(cardPhase(review)).toBe('review')
    const later = plus(NOW, 10 * DAY)

    const lapse = gradeCard(easy.fc, 1, 1, {}, later)
    const c = lapse.fc.cards[0]
    expect(cardPhase(c)).toBe('learning')
    expect(c.fsrsState.state).toBe(3)
    expect(c.lapses).toBe(1)
    expect(c.dueAt).toBe(plus(later, 600000).toISOString())
    expect(c.intervalDays).toBe(0)
    expect(lapse.fc.dayLog.byDeck[1].rev).toBe(1)

    // Learning cards do not use up the new or review cap.
    const beforeDue = queueFor(lapse.fc, null, {}, plus(later, 9 * 60000))
    expect(beforeDue.counts.learning).toBe(1)
    expect(beforeDue.learning).toHaveLength(0)
    expect(queueFor(lapse.fc, null, {}, plus(later, 10 * 60000)).learning).toHaveLength(1)

    const at = plus(later, 600000)
    const p = previewOf(c, at)
    expect([p[1].minutes, p[2].minutes]).toEqual([10, 15])
    expect(p[3].minutes).toBeNull()
    expect(p[3].intervalDays).toBeGreaterThanOrEqual(1)
    expect(p[4].intervalDays).toBeGreaterThanOrEqual(p[3].intervalDays)

    const done = gradeCard(lapse.fc, 1, 3, {}, at)
    const back = done.fc.cards[0]
    expect(cardPhase(back)).toBe('review')
    expect(back.dueAt).toBeNull()
    expect(back.intervalDays).toBeGreaterThanOrEqual(1)
    expect(back.lapses).toBe(1)
  })

  it('exports and imports learning cards with minute due stamps and steps left', () => {
    const fc = fcWith(mkCard(7))
    const again = gradeCard(fc, 7, 1, {}, NOW).fc.cards[0]
    const row = cardRow(again, { includeScheduling: true, now: NOW, crtDay: 0 })
    expect(row).toMatchObject({ type: 1, queue: 1, left: 2, ivl: 0 })
    expect(row.due).toBe(Math.floor(plus(NOW, 60000).getTime() / 1000))

    const imported = importCardSchedule(
      { id: 1, nid: 1, did: 1, type: 1, queue: 1, due: row.due, ivl: 0, reps: 1, lapses: 0, left: 2 },
      [], 0, { preserve: true, now: NOW },
    )
    expect(imported.fsrsState.state).toBe(1)
    expect(imported.fsrsState.learning_steps).toBe(0)
    expect(imported.dueAt).toBe(plus(NOW, 60000).toISOString())
    expect(imported.due).toBe(todayISO(NOW))
    expect(imported.intervalDays).toBe(0)

    // After the Good step the same card exports with one step left.
    const good = gradeCard(fcWith(mkCard(8)), 8, 3, {}, NOW).fc.cards[0]
    const row2 = cardRow(good, { includeScheduling: true, now: NOW, crtDay: 0 })
    expect(row2).toMatchObject({ type: 1, queue: 1, left: 1 })
    expect(row2.due).toBe(Math.floor(plus(NOW, 600000).getTime() / 1000))
  })

  it('counts a learning card today, keeps it after midnight, and waits until tomorrow if its step crosses midnight', () => {
    const fc = fcWith(mkCard(1))
    const good = gradeCard(fc, 1, 3, {}, NOW)
    const c = good.fc.cards[0]
    // Still waiting a few minutes later: counted as learning and kept in the session last.
    const q = queueFor(good.fc, null, {}, plus(NOW, 60000))
    expect(q.counts).toMatchObject({ learning: 1, new: 0, review: 0 })
    expect(q.learning).toHaveLength(0)
    expect(q.ids).toEqual([1])
    // The next morning the card is overdue, not lost.
    const nextDay = new Date(2026, 11, 19, 9, 0, 0)
    const later = queueFor(good.fc, null, {}, nextDay)
    expect(later.counts.learning).toBe(1)
    expect(later.learning.map(x => x.id)).toEqual([1])
    // Suspended learning cards are hidden from every count.
    const hidden = structuredClone(good.fc)
    hidden.cards[0].suspended = true
    expect(queueFor(hidden, null, {}, NOW).counts.learning).toBe(0)
    expect(queueFor(hidden, null, {}, NOW).ids).toEqual([])
    // A step that ends after midnight belongs to the next day.
    const late = new Date(2026, 11, 18, 23, 55, 0)
    const crossed = gradeCard(fc, 1, 3, {}, late).fc.cards[0]
    expect(crossed.due).toBe(todayISO(plus(late, 600000)))
    const sameNight = queueFor(fcWith(crossed), null, {}, plus(late, 60000))
    expect(sameNight.counts.learning).toBe(0)
    expect(sameNight.ids).toEqual([])
    const afterMidnight = queueFor(fcWith(crossed), null, {}, plus(late, 11 * 60000))
    expect(afterMidnight.counts.learning).toBe(1)
    expect(afterMidnight.learning.map(x => x.id)).toEqual([1])
  })

  it('keeps a relearning card as type 3 with one relearn step left', () => {
    const fc = fcWith(mkCard(1))
    const easy = gradeCard(fc, 1, 4, {}, NOW).fc
    const later = plus(NOW, 10 * DAY)
    const lapse = gradeCard(easy, 1, 1, {}, later).fc.cards[0]
    const row = cardRow(lapse, { includeScheduling: true, now: later, crtDay: 0 })
    expect(row).toMatchObject({ type: 3, queue: 1, left: 1, ivl: 0 })
    expect(row.due).toBe(Math.floor(plus(later, 600000).getTime() / 1000))

    const imported = importCardSchedule(
      { id: 2, nid: 1, did: 1, type: 3, queue: 1, due: row.due, ivl: 0, reps: 2, lapses: 1, left: 1 },
      [], 0, { preserve: true, now: later },
    )
    expect(imported.fsrsState.state).toBe(3)
    expect(imported.fsrsState.learning_steps).toBe(0)
    expect(imported.dueAt).toBe(plus(later, 600000).toISOString())
    expect(cardPhase(imported)).toBe('learning')
  })
})
