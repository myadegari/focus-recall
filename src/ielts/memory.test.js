import { describe, it, expect } from 'vitest'
import { normalizeFc } from '../flashcards/store/model.js'
import { addReviewCard, cardFromError } from './cards.js'
import {
  memorySummary, leechCards, actualRetention, estimatedReviewMinutes,
  recommendedCards, forecastDays, errorRetryQueue,
} from './memory.js'

const now = new Date('2026-12-28T12:00:00')

function fcWithCard(at = now) {
  const fc = normalizeFc(null)
  const note = addReviewCard(fc, { front: 'paraphrase important', back: 'crucial, vital, significant' }, { now: at })
  return { fc, note }
}

describe('Phase 6 memory helpers', () => {
  it('adds a tagged IELTS card to the IELTS deck and deduplicates it', () => {
    const { fc, note } = fcWithCard()
    expect(note).toBeTruthy()
    expect(fc.notes).toHaveLength(1)
    expect(fc.cards).toHaveLength(1)
    expect(fc.decks.find(deck => deck.id === note.deckId)?.name).toBe('IELTS')
    expect(note.fields[0]).toBe('paraphrase important')
    expect(note.tags).toEqual(expect.arrayContaining(['ielts']))

    const again = addReviewCard(fc, { front: 'paraphrase important', back: 'another answer' })
    expect(again.id).toBe(note.id)
    expect(fc.notes).toHaveLength(1)
  })

  it('builds a review card from an error snapshot', () => {
    const fc = normalizeFc(null)
    const error = {
      id: 'e1', sourceType: 'question', sourceId: 'q1', skill: 'reading', category: 'trap',
      prompt: 'What did the writer say?', answer: 'B', explanation: 'The writer says B.',
      note: 'Confused A with B.',
    }
    const note = cardFromError(fc, error)
    expect(note).toBeTruthy()
    expect(note.fields[0]).toBe(error.prompt)
    expect(note.fields[1]).toContain('Correct answer: B')
    expect(note.fields[1]).toContain(error.explanation)
    expect(note.fields[1]).toContain('Note: Confused A with B.')
    expect(note.tags).toEqual(expect.arrayContaining(['ielts', 'error', 'reading', 'trap']))
  })

  it('summarizes due counts, time budget, retention, leech cards and forecast', () => {
    const { fc } = fcWithCard(now)
    fc.cards[0].lapses = 4
    fc.reviewLogs = [
      { rating: 1, itemId: fc.cards[0].id },
      { rating: 2, itemId: fc.cards[0].id },
      { rating: 3, itemId: fc.cards[0].id },
      { rating: 4, itemId: fc.cards[0].id },
    ]
    const summary = memorySummary(fc, now, 30)
    expect(summary.totalCards).toBe(1)
    expect(summary.due).toBeGreaterThanOrEqual(1)
    expect(summary.leechCount).toBe(1)
    expect(summary.retention).toBeCloseTo(0.75)
    expect(summary.estimatedMinutes).toBeGreaterThan(0)
    expect(summary.recommended).toBeGreaterThanOrEqual(0)
    expect(summary.forecast).toHaveLength(7)
    expect(leechCards(fc)).toHaveLength(1)
    expect(actualRetention(fc)).toBeCloseTo(0.75)
  })

  it('estimates budgets and returns only due unresolved errors', () => {
    expect(estimatedReviewMinutes({ new: 2, learning: 1, review: 3 })).toBe(3)
    expect(recommendedCards({ new: 2, learning: 1, review: 10 }, 5)).toBe(12)
    expect(recommendedCards({ new: 0, learning: 0, review: 0 }, 30)).toBe(0)
    const errors = [
      { id: 'a', resolved: false, retryAt: '2026-12-27' },
      { id: 'b', resolved: false, retryAt: '2026-12-30' },
      { id: 'c', resolved: true, retryAt: '2026-12-27' },
      { id: 'd', resolved: false, retryAt: '' },
    ]
    expect(errorRetryQueue(errors, '2026-12-28').map(error => error.id)).toEqual(['a', 'd'])
    expect(forecastDays(fcWithCard().fc, now)).toHaveLength(7)
  })
})
