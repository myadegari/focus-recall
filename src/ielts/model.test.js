import { describe, it, expect } from 'vitest'
import phase0, {
  readingTest, listeningTest, writingPrompts, speakingPrompts, vocabCards,
  recallPrompts, errorExamples, studyGoal,
} from './fixtures/phase0.js'
import {
  normalizeEntity, validateEntity, normalizeAndValidate, IeltsValidationError,
  validateTestForImport, normalizeTest, ENTITY_KINDS, newId,
} from './model.js'

describe('IELTS domain model', () => {
  it('normalizes the Phase 0 fixtures into valid entities', () => {
    const entities = [
      ['studyGoals', studyGoal], ['tests', readingTest], ['tests', listeningTest],
      ['writingPrompts', writingPrompts[0]], ['speakingPrompts', speakingPrompts[1]],
      ['recallPrompts', recallPrompts[0]], ['errors', errorExamples[0]], ['cards', vocabCards[0]],
    ]
    for (const [kind, value] of entities) {
      const normalized = normalizeEntity(kind, value)
      expect(normalized.id, `${kind} id`).toBeTruthy()
      expect(validateEntity(kind, normalized), `${kind} validation`).toMatchObject({ ok: true })
    }
  })

  it('validates every question in the Reading and Listening fixtures', () => {
    for (const test of [readingTest, listeningTest]) {
      const result = validateTestForImport(test)
      expect(result.ok, result.errors.join('\n')).toBe(true)
      expect(result.test.sections[0].questions.length).toBe(test.sections[0].questions.length)
    }
  })

  it('rejects incomplete questions and objective questions without a valid option answer', () => {
    const base = normalizeEntity('questions', readingTest.sections[0].questions[0])
    expect(validateEntity('questions', { ...base, prompt: '' })).toMatchObject({ ok: false })
    expect(validateEntity('questions', { ...base, answer: 'Z' })).toMatchObject({ ok: false })
    expect(validateEntity('questions', { ...base, options: [] })).toMatchObject({ ok: false })
    expect(validateEntity('questions', { ...base, type: 'unknown' })).toMatchObject({ ok: false })
  })

  it('normalizes nested sections, questions and defaults without dropping extra fields', () => {
    const custom = normalizeTest({ ...readingTest, uniqueField: 'keep-me' })
    expect(custom.uniqueField).toBe('keep-me')
    expect(custom.sections).toHaveLength(1)
    expect(custom.sections[0].questions).toHaveLength(9)
    expect(custom.sections[0].questions[0]).toMatchObject({ type: 'multiple-choice', order: 1, points: 1 })
    expect(custom.sections[0].questions[0].extra).toBeUndefined()
  })

  it('validates attempt answers and study goal fields', () => {
    const attempt = normalizeEntity('attempts', {
      id: 'a1', testId: 't1', status: 'in_progress',
      answers: [{ questionId: 'q1', value: 'A', correct: true }],
    })
    expect(validateEntity('attempts', attempt)).toMatchObject({ ok: true })
    expect(validateEntity('attempts', { ...attempt, answers: 'not-an-array' })).toMatchObject({ ok: false })
    expect(validateEntity('attempts', { ...attempt, answers: [{}] })).toMatchObject({ ok: false })
    expect(validateEntity('studyGoals', normalizeEntity('studyGoals', { ...studyGoal, deadline: '2027/03/01' }))).toMatchObject({ ok: false })
  })

  it('provides normalizeAndValidate and a typed validation error', () => {
    const valid = normalizeAndValidate('errors', errorExamples[1])
    expect(valid.category).toBe('grammar')
    expect(() => normalizeAndValidate('recallPrompts', { prompt: '', kind: 'free-recall' }))
      .toThrow(IeltsValidationError)
  })

  it('generates unique ids and lists all repository kinds', () => {
    expect(newId('test')).not.toBe(newId('test'))
    expect(ENTITY_KINDS).toEqual(expect.arrayContaining([
      'resources', 'tests', 'sections', 'questions', 'attempts', 'answers',
      'writingPrompts', 'speakingPrompts', 'writingAttempts', 'speakingAttempts',
      'recallPrompts', 'recallResponses', 'errors', 'planItems', 'sessions',
    ]))
    expect(phase0.meta.license).toBe('CC0-1.0')
  })

  it('normalizes reader resources and highlight annotations', () => {
    const resource = normalizeEntity('resources', {
      type: 'epub', title: 'Book', content: 'Text', chapters: [{ title: 'One', text: 'Hello' }],
    })
    expect(validateEntity('resources', resource)).toMatchObject({ ok: true })
    expect(resource.chapters[0]).toMatchObject({ title: 'One', text: 'Hello' })
    const annotation = normalizeEntity('annotations', {
      resourceId: resource.id, text: 'Hello', note: 'Important', page: 2,
    })
    expect(validateEntity('annotations', annotation)).toMatchObject({ ok: true })
    expect(validateEntity('annotations', { ...annotation, resourceId: '' })).toMatchObject({ ok: false })
  })
})
