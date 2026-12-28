import { describe, it, expect } from 'vitest'
import studyGoal from './fixtures/phase0.js'
import {
  buildStudyPlan, buildDailyPlan, skillWeights, weeklyAllocation, sessionTotal,
  addDaysISO, daysBetween, phaseForDate, nextMockDate, isoDate, SKILL_KEYS,
} from './plan.js'

const goal = {
  ...studyGoal,
  deadline: '2027-03-01',
  target: 7,
  current: 6,
  dailyMinutes: 45,
  skillBands: { reading: 6, listening: 6, writing: 6, speaking: 6 },
}

describe('IELTS plan engine', () => {
  it('builds phases whose days cover the whole period and weekly time sums correctly', () => {
    const plan = buildStudyPlan(goal, { today: '2026-12-28' })
    expect(plan.daysLeft).toBe(daysBetween('2026-12-28', '2027-03-01'))
    expect(plan.phases.reduce((sum, phase) => sum + phase.days, 0)).toBe(plan.daysLeft + 1)
    expect(plan.phases[0].start).toBe('2026-12-28')
    expect(plan.phases.at(-1).end).toBe('2027-03-01')
    expect(plan.weeklyMinutes).toBe(315)
    expect(SKILL_KEYS.reduce((sum, skill) => sum + plan.weeklyAllocation[skill], 0)).toBe(315)
    expect(plan.mockDates.length).toBeGreaterThan(0)
    for (const date of plan.mockDates) {
      expect(date >= plan.start).toBe(true)
      expect(date <= plan.deadline).toBe(true)
    }
  })

  it('moves time toward the weakest skill without abandoning any other skill', () => {
    const weakReading = skillWeights({ ...goal, skillBands: { reading: 4, listening: 7, writing: 7, speaking: 7 } })
    expect(weakReading.reading).toBeGreaterThan(weakReading.listening)
    for (const skill of SKILL_KEYS) {
      expect(weakReading[skill]).toBeGreaterThanOrEqual(0.18)
      expect(weakReading[skill]).toBeLessThanOrEqual(0.35)
    }
    expect(Object.values(weakReading).reduce((sum, value) => sum + value, 0)).toBeCloseTo(1, 5)
  })

  it('regenerates from date and daily-time changes', () => {
    const later = buildStudyPlan(goal, { today: '2027-01-15' })
    const shorter = buildStudyPlan({ ...goal, dailyMinutes: 30 }, { today: '2026-12-28' })
    expect(later.daysLeft).toBeLessThan(buildStudyPlan(goal, { today: '2026-12-28' }).daysLeft)
    expect(later.mockDates).not.toEqual(buildStudyPlan(goal, { today: '2026-12-28' }).mockDates)
    expect(shorter.weeklyAllocation.reading).toBeLessThan(buildStudyPlan(goal, { today: '2026-12-28' }).weeklyAllocation.reading)
    expect(shorter.weeklyMinutes).toBe(210)
  })

  it('builds deterministic 15, 30 and 60 minute sessions that total the requested time', () => {
    const plan = buildStudyPlan(goal, { today: '2026-12-28' })
    const date = '2026-12-28'
    for (const minutes of [15, 30, 60]) {
      const items = buildDailyPlan(goal, plan, date, { minutes })
      expect(items.length).toBeGreaterThan(0)
      expect(sessionTotal(items)).toBe(minutes)
      for (const item of items) {
        expect(item.id).toBeTruthy()
        expect(item.titleKey).toBeTruthy()
        expect(item.reasonKey).toBeTruthy()
        expect(item.minutes).toBeGreaterThan(0)
        expect(item.date).toBe(date)
      }
    }
    expect(buildDailyPlan(goal, plan, date, { minutes: 30 })).toEqual(buildDailyPlan(goal, plan, date, { minutes: 30 }))
  })

  it('turns scheduled mock dates into a mock and analysis day', () => {
    const plan = buildStudyPlan(goal, { today: '2026-12-28' })
    const mockDate = plan.mockDates[0]
    const items = buildDailyPlan(goal, plan, mockDate, { minutes: 45 })
    expect(items.map(item => item.kind)).toEqual(['mock', 'analysis'])
    expect(items.map(item => item.titleKey)).toEqual(['planMock', 'planAnalysis'])
    expect(items.every(item => item.reasonKey)).toBe(true)
  })

  it('finds the active phase and next mock date', () => {
    const plan = buildStudyPlan(goal, { today: '2026-12-28' })
    expect(phaseForDate(plan, '2026-12-28')).toBeTruthy()
    expect(phaseForDate(plan, '2099-01-01')).toBeNull()
    expect(nextMockDate(plan, '2026-12-28')).toBe(plan.mockDates[0])
    expect(nextMockDate(plan, plan.mockDates.at(-1))).toBe('')
    expect(addDaysISO('2026-12-28', 5)).toBe('2027-01-02')
    expect(isoDate(new Date('2026-12-28T12:00:00'))).toBe('2026-12-28')
  })

  it('handles short deadlines without producing an empty or overlong plan', () => {
    const finalGoal = { ...goal, deadline: addDaysISO('2026-12-28', 5) }
    const plan = buildStudyPlan(finalGoal, { today: '2026-12-28' })
    expect(plan.phases.map(phase => phase.key)).toEqual(['final'])
    expect(plan.daysLeft).toBe(5)
    for (const skill of SKILL_KEYS) expect(weeklyAllocation(finalGoal)[skill]).toBeGreaterThan(0)
  })
})
