import { describe, it, expect } from 'vitest'
import { pickInterleaved, recallTimeLimit, recallStats, shuffle } from './recall.js'

const prompts = [
  { id: 'a1', kind: 'short-answer', tags: ['reading'] },
  { id: 'a2', kind: 'short-answer', tags: ['reading'] },
  { id: 'b1', kind: 'free-recall', tags: ['writing'] },
  { id: 'b2', kind: 'free-recall', tags: ['writing'] },
  { id: 'c1', kind: 'timed-quiz', tags: ['vocab'] },
  { id: 'c2', kind: 'timed-quiz', tags: ['vocab'] },
]

describe('Phase 9 active recall helpers', () => {
  it('uses the timed-quiz limit and leaves open recall untimed', () => {
    expect(recallTimeLimit({ kind: 'timed-quiz' })).toBe(90)
    expect(recallTimeLimit({ kind: 'short-answer' })).toBe(0)
    expect(recallTimeLimit({ kind: 'free-recall' })).toBe(0)
  })

  it('shuffles without losing items', () => {
    const out = shuffle(prompts, () => 0.5)
    expect(out).toHaveLength(prompts.length)
    expect(new Set(out.map(prompt => prompt.id)).size).toBe(prompts.length)
  })

  it('picks a unique interleaved set and avoids the same adjacent topic when possible', () => {
    const out = pickInterleaved(prompts, { limit: 5, random: () => 0.37 })
    expect(out).toHaveLength(5)
    expect(new Set(out.map(prompt => prompt.id)).size).toBe(5)
    for (let index = 1; index < out.length; index++) {
      const previous = `${out[index - 1].kind}:${out[index - 1].tags?.[0] || ''}`
      const current = `${out[index].kind}:${out[index].tags?.[0] || ''}`
      expect(current).not.toBe(previous)
    }
  })

  it('summarizes self-scores', () => {
    expect(recallStats([])).toEqual({ count: 0, average: null })
    expect(recallStats([{ selfScore: 3 }, { selfScore: 4 }, { selfScore: 5 }])).toEqual({ count: 3, average: 4 })
  })
})
