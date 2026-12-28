import { describe, it, expect } from 'vitest'
import {
  readiness, skillSnapshots, mockHistory, questionTypeStats, errorBreakdown,
  overallBand, weeklyLoad, fullMockCandidate, latestCriterionScores,
} from './readiness.js'

const tests = [
  { id: 'r1', title: 'Reading 1', skill: 'reading' },
  { id: 'l1', title: 'Listening 1', skill: 'listening' },
]
const attempts = [
  {
    id: 'a1', testId: 'r1', mode: 'mock', status: 'finished', band: 6.5, rawScore: 27, totalPoints: 40,
    finishedAt: '2026-12-20T10:00:00Z', byType: { 'multiple-choice': { correct: 4, total: 5 } },
  },
  {
    id: 'a2', testId: 'l1', mode: 'mock', status: 'finished', band: 7, rawScore: 30, totalPoints: 40,
    finishedAt: '2026-12-21T10:00:00Z', byType: { 'table-completion': { correct: 2, total: 3 } },
  },
  { id: 'a3', testId: 'r1', mode: 'practice', status: 'finished', band: 5.5, finishedAt: '2026-12-22T10:00:00Z' },
]
const writingAttempts = [
  { id: 'w1', selfScores: { task: 6, coherence: 6.5, lexical: 6.5, grammar: 7 }, updatedAt: '2026-12-21T10:00:00Z' },
]
const speakingAttempts = [
  { id: 's1', selfScores: { fluency: 7, lexical: 7, grammar: 6.5, pronunciation: 7 }, updatedAt: '2026-12-21T10:00:00Z' },
]

describe('Phase 7 readiness and progress', () => {
  it('combines all four skills into an estimated overall band and range', () => {
    const result = readiness({ attempts, tests, writingAttempts, speakingAttempts, goal: { target: 7 } })
    expect(result.bands).toEqual({ reading: 6.5, listening: 7, writing: 6.5, speaking: 7 })
    expect(result.overall).toBe(7)
    expect(result.target).toBe(7)
    expect(result.range).toEqual({ low: 6.5, high: 7.5 })
    expect(result.missing).toEqual([])
    expect(result.nextAction).toEqual({ key: 'weakest', skill: 'reading' })
    expect(result.confidence).toBe('medium')
    expect(overallBand({ reading: 6.5 })).toBeNull()
  })

  it('reports missing skills and asks for a diagnostic when there is no data', () => {
    const partial = readiness({ attempts: [attempts[0]], tests, goal: { target: 7 } })
    expect(partial.overall).toBeNull()
    expect(partial.missing).toEqual(expect.arrayContaining(['listening', 'writing', 'speaking']))
    expect(partial.nextAction).toEqual({ key: 'missing', skill: 'listening' })
    const empty = readiness({ goal: { target: 7 } })
    expect(empty.nextAction).toEqual({ key: 'diagnostic' })
    expect(empty.overall).toBeNull()
  })

  it('uses the latest self-assessment for Writing and Speaking only when all four criteria exist', () => {
    const snapshots = skillSnapshots({
      attempts, tests,
      writingAttempts: [
        ...writingAttempts,
        { id: 'w2', selfScores: { task: 5, coherence: 0, lexical: 0, grammar: 0 }, updatedAt: '2026-12-23T10:00:00Z' },
      ],
      speakingAttempts,
    })
    expect(snapshots.writing.band).toBeNull()
    expect(snapshots.speaking.band).toBe(7)
  })

  it('summarizes mock history, question types, errors and weekly load', () => {
    const history = mockHistory({ attempts, tests })
    expect(history.map(item => item.id)).toEqual(['a2', 'a1'])
    expect(questionTypeStats(attempts)).toEqual({
      'multiple-choice': { correct: 4, total: 5, attempts: 1 },
      'table-completion': { correct: 2, total: 3, attempts: 1 },
    })
    const errors = errorBreakdown([
      { category: 'trap', skill: 'reading', resolved: false },
      { category: 'trap', skill: 'reading', resolved: true },
      { category: 'grammar', skill: 'writing', resolved: false },
    ])
    expect(errors.total).toBe(3)
    expect(errors.unresolved).toBe(2)
    expect(errors.categories.trap).toBe(2)
    const load = weeklyLoad({
      plan: { weeklyMinutes: 315, weeklyAllocation: { reading: 80, listening: 80, writing: 80, speaking: 75 }, start: '2026-12-28', mockDates: ['2027-01-07'] },
      memory: { due: 12, estimatedMinutes: 6 },
    })
    expect(load).toMatchObject({ weeklyMinutes: 315, dueNow: 12, estimatedMinutes: 6, nextMock: '2027-01-07' })
  })

  it('builds a full-mock candidate only from valid completed parts', () => {
    const full = fullMockCandidate({ attempts, tests, writingAttempts, speakingAttempts })
    expect(full.ready).toBe(true)
    expect(full.overall).toBe(7)
    expect(full.attempts.reading.id).toBe('a1')
    expect(full.attempts.listening.id).toBe('a2')
    expect(full.attempts.writing.id).toBe('w1')
    expect(full.attempts.speaking.id).toBe('s1')

    const practiceOnly = fullMockCandidate({ attempts: [attempts[2]], tests })
    expect(practiceOnly.ready).toBe(false)
    expect(practiceOnly.missing).toEqual(expect.arrayContaining(['reading', 'listening', 'writing', 'speaking']))

    const criteria = latestCriterionScores({ writingAttempts, speakingAttempts })
    expect(criteria.writing).toMatchObject({ task: 6, grammar: 7 })
    expect(criteria.speaking).toMatchObject({ fluency: 7, pronunciation: 7 })
  })
})
