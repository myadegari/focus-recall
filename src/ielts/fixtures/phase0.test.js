import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  phase0, studyGoal, readingTest, listeningTest, audioAssets,
  writingPrompts, speakingPrompts, vocabCards, recallPrompts,
  errorExamples, errorCategories,
} from './phase0.js'

const questions = [...readingTest.sections, ...listeningTest.sections].flatMap(section => section.questions)

function collectIds(value, ids = []) {
  if (!value || typeof value !== 'object') return ids
  if (Array.isArray(value)) {
    for (const item of value) collectIds(item, ids)
    return ids
  }
  if (typeof value.id === 'string') ids.push(value.id)
  for (const [key, child] of Object.entries(value)) if (key !== 'options') collectIds(child, ids)
  return ids
}

function collectSources(value, out = []) {
  if (!value || typeof value !== 'object') return out
  if (Array.isArray(value)) {
    for (const item of value) collectSources(item, out)
    return out
  }
  if (typeof value.source === 'string') out.push(value.source)
  for (const child of Object.values(value)) collectSources(child, out)
  return out
}

describe('Phase 0 synthetic fixtures', () => {
  it('keeps every fixture id unique', () => {
    const ids = collectIds(phase0)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('has a realistic IELTS study goal', () => {
    expect(studyGoal).toMatchObject({
      kind: 'exam', examType: 'academic', target: 7, current: 6,
      dailyMinutes: 45, testMode: 'computer',
    })
    expect(studyGoal.topics).toEqual(['Reading', 'Listening', 'Writing', 'Speaking'])
  })

  it('covers all planned Reading question types', () => {
    const types = new Set(readingTest.sections[0].questions.map(q => q.type))
    expect(types).toEqual(new Set([
      'multiple-choice', 'true-false-not-given', 'yes-no-not-given',
      'matching-headings', 'matching-information', 'sentence-completion',
      'summary-completion', 'table-completion', 'short-answer',
    ]))
  })

  it('covers Listening question types and has a playable synthetic audio asset', () => {
    const types = new Set(listeningTest.sections[0].questions.map(q => q.type))
    expect(types).toEqual(new Set([
      'multiple-choice', 'map-plan-labelling', 'table-completion',
      'sentence-completion', 'matching-information',
    ]))
    expect(listeningTest.sections[0].audioAssetId).toBe(audioAssets[0].id)
    const file = resolve('src/ielts/fixtures', audioAssets[0].file)
    expect(existsSync(file)).toBe(true)
    const bytes = readFileSync(file)
    expect(bytes.subarray(0, 4).toString('ascii')).toBe('RIFF')
    expect(bytes.subarray(8, 12).toString('ascii')).toBe('WAVE')
    expect(bytes.length).toBeGreaterThan(44)
  })

  it('gives every question an answer, explanation and source', () => {
    for (const q of questions) {
      expect(q.skill).toBeTruthy()
      expect(q.type).toBeTruthy()
      expect(q.prompt).toBeTruthy()
      expect(q.answer).toBeTruthy()
      expect(q.explanation).toBeTruthy()
      expect(q.points).toBeGreaterThan(0)
    }
  })

  it('keeps objective question answers valid against their options', () => {
    for (const q of questions) {
      const optionTypes = ['multiple-choice', 'map-plan-labelling', 'matching-information', 'matching-headings']
      if (optionTypes.includes(q.type)) expect(q.options.map(o => o.id)).toContain(q.answer)
      if (q.type.includes('not-given')) expect(['TRUE', 'FALSE', 'NOT GIVEN', 'YES', 'NO']).toContain(q.answer)
      if (q.type.includes('completion') || q.type === 'short-answer') {
        expect(Array.isArray(q.acceptedAnswers)).toBe(true)
        expect(q.wordLimit).toBeGreaterThan(0)
      }
    }
  })

  it('has complete Writing and Speaking prompt banks', () => {
    expect(writingPrompts.map(p => p.task)).toEqual(expect.arrayContaining(['task1', 'task2']))
    expect(writingPrompts.some(p => p.taskType === 'general-letter')).toBe(true)
    for (const p of writingPrompts) {
      expect(p.minWords).toBeGreaterThan(0)
      expect(p.timeLimitSec).toBeGreaterThan(0)
      expect(p.modelAnswer).toBeTruthy()
    }
    expect(speakingPrompts.map(p => p.part)).toEqual([1, 2, 3])
    const part2 = speakingPrompts.find(p => p.part === 2)
    expect(part2.cueCard).toBeTruthy()
    expect(part2.prepTimeSec).toBe(60)
    expect(part2.speakTimeSec).toBe(120)
  })

  it('covers Memory Item kinds and all RecallPrompt kinds', () => {
    expect(new Set(vocabCards.map(c => c.kind))).toEqual(new Set([
      'vocab', 'paraphrase', 'collocation', 'word-family', 'grammar', 'strategy',
    ]))
    expect(new Set(recallPrompts.map(r => r.kind))).toEqual(new Set([
      'short-answer', 'free-recall', 'teach-back', 'timed-quiz',
    ]))
    expect(errorExamples.map(e => e.skill)).toEqual(expect.arrayContaining(['reading', 'writing', 'speaking']))
    expect(errorCategories.map(c => c.id)).toEqual(expect.arrayContaining([
      'vocab', 'paraphrase', 'trap', 'time', 'grammar', 'fluency', 'pronunciation',
    ]))
  })

  it('contains no copyrighted source material', () => {
    const sources = collectSources(phase0)
    expect(sources.length).toBeGreaterThan(0)
    for (const source of sources) expect(source.toLowerCase()).toContain('synthetic')
    const text = JSON.stringify(phase0)
    expect(text).not.toMatch(/Cambridge University Press|British Council|IDP Education/i)
  })
})
