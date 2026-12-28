import { describe, it, expect } from 'vitest'
import { readingTest } from './fixtures/phase0.js'
import {
  bandForRaw, gradeAttempt, isAnswerCorrect, normalizeAnswerText, rawBandTable, flattenQuestions,
} from './scoring.js'

const answers = {
  'phase0-r-q1': { value: 'C' },
  'phase0-r-q2': { value: 'FALSE' },
  'phase0-r-q3': { value: 'NO' },
  'phase0-r-q4': { value: 'C' },
  'phase0-r-q5': { value: 'D' },
  'phase0-r-q6': { value: 'pathways' },
  'phase0-r-q7': { value: 'difficult' },
  'phase0-r-q8': { value: 'intervals' },
  'phase0-r-q9': { value: 'questions' },
}

describe('IELTS scoring', () => {
  it('handles choice, true/false/not-given variants and completion answers', () => {
    const choice = readingTest.sections[0].questions[0]
    expect(isAnswerCorrect(choice, 'C')).toBe(true)
    expect(isAnswerCorrect(choice, 'c')).toBe(true)
    expect(isAnswerCorrect(choice, 'B')).toBe(false)
    const tfng = readingTest.sections[0].questions[1]
    expect(isAnswerCorrect(tfng, 'False')).toBe(true)
    expect(isAnswerCorrect(tfng, 'false')).toBe(true)
    expect(isAnswerCorrect(tfng, 'not given')).toBe(false)
    expect(isAnswerCorrect(tfng, '')).toBe(false)
    const completion = readingTest.sections[0].questions[5]
    expect(isAnswerCorrect(completion, 'Pathways')).toBe(true)
    expect(isAnswerCorrect(completion, 'pathway')).toBe(true)
    expect(isAnswerCorrect(completion, 'the pathways')).toBe(true)
    expect(isAnswerCorrect(completion, 'routes')).toBe(false)
  })

  it('normalizes spaces, apostrophes and Persian digits', () => {
    expect(normalizeAnswerText('  Not   Given ')).toBe('not given')
    expect(normalizeAnswerText('۲۹')).toBe('29')
  })

  it('converts raw scores for Listening, Academic Reading and General Reading', () => {
    expect(bandForRaw('listening', 39)).toBe(9)
    expect(bandForRaw('listening', 30)).toBe(7)
    expect(bandForRaw('listening', 0)).toBe(0)
    expect(bandForRaw('reading', 30, 40, 'academic')).toBe(7)
    expect(bandForRaw('reading', 30, 40, 'general')).toBe(5.5)
    expect(bandForRaw('reading', 9, 9, 'academic')).toBe(9)
    expect(rawBandTable('reading', 'academic')).toHaveLength(41)
  })

  it('grades all questions in the synthetic Reading test', () => {
    const result = gradeAttempt(readingTest, answers)
    expect(result.totalQuestions).toBe(9)
    expect(result.rawScore).toBe(9)
    expect(result.totalPoints).toBe(9)
    expect(result.band).toBe(9)
    expect(result.scaled).toBe(true)
    expect(result.answers.filter(answer => answer.correct)).toHaveLength(9)
    expect(flattenQuestions(readingTest)).toHaveLength(9)
  })

  it('reports per-question-type statistics and empty answers as wrong', () => {
    const result = gradeAttempt(readingTest, {
      ...answers,
      'phase0-r-q1': undefined,
      'phase0-r-q5': { value: 'A' },
      'phase0-r-q6': { value: '' },
    })
    expect(result.rawScore).toBe(6)
    expect(result.byType['multiple-choice']).toMatchObject({ correct: 0, total: 1 })
    expect(result.byType['matching-information']).toMatchObject({ correct: 0, total: 1 })
    expect(result.byType['sentence-completion']).toMatchObject({ correct: 0, total: 1 })
    expect(result.answers.find(answer => answer.questionId === 'phase0-r-q1').correct).toBe(false)
  })
})
