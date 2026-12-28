import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { AppProvider } from '../store'
import { ToastProvider } from '../components/ui/toast'
import App from '../App'
import { readingTest, listeningTest, writingPrompts, speakingPrompts } from './fixtures/phase0.js'
import { normalizeEntity } from './model.js'
import { ieltsRepository } from './repository.js'

const mount = () => render(<ToastProvider><AppProvider><App /></AppProvider></ToastProvider>)
const nav = name => fireEvent.click(screen.getAllByRole('button').find(b => b.textContent.includes(name)))

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('Phase 7 Progress page', () => {
  it('shows readiness evidence, mock history and question-type performance', async () => {
    const test = normalizeEntity('tests', readingTest)
    await ieltsRepository.put('tests', test.id, test)
    const attempt = normalizeEntity('attempts', {
      id: 'a1', testId: test.id, mode: 'mock', status: 'finished', band: 7,
      rawScore: 7, totalPoints: 9, finishedAt: new Date().toISOString(),
      byType: { 'multiple-choice': { correct: 1, total: 1 } },
    })
    await ieltsRepository.put('attempts', attempt.id, attempt)

    mount()
    await screen.findByRole('heading', { name: 'Study today' })
    nav('Progress')
    expect(await screen.findByText('Readiness')).toBeTruthy()
    expect(await screen.findByText('Question-type performance')).toBeTruthy()
    expect(await screen.findByText('Learning That Sticks')).toBeTruthy()
    await waitFor(() => expect(screen.getAllByText('7').length).toBeGreaterThan(0))
  })

  it('records a full four-skill mock from the latest completed parts', async () => {
    const reading = normalizeEntity('tests', readingTest)
    const listening = normalizeEntity('tests', listeningTest)
    await ieltsRepository.put('tests', reading.id, reading)
    await ieltsRepository.put('tests', listening.id, listening)
    const readingAttempt = normalizeEntity('attempts', {
      id: 'ra1', testId: reading.id, mode: 'mock', status: 'finished', band: 6.5,
      finishedAt: new Date().toISOString(),
    })
    const listeningAttempt = normalizeEntity('attempts', {
      id: 'la1', testId: listening.id, mode: 'mock', status: 'finished', band: 7,
      finishedAt: new Date().toISOString(),
    })
    await ieltsRepository.put('attempts', readingAttempt.id, readingAttempt)
    await ieltsRepository.put('attempts', listeningAttempt.id, listeningAttempt)
    const writing = normalizeEntity('writingAttempts', {
      id: 'wa1', promptId: writingPrompts[0].id, text: 'A draft', wordCount: 2,
      selfScores: { task: 6.5, coherence: 6.5, lexical: 6.5, grammar: 6.5 },
    })
    const speaking = normalizeEntity('speakingAttempts', {
      id: 'sa1', promptId: speakingPrompts[0].id,
      selfScores: { fluency: 7, lexical: 7, grammar: 6.5, pronunciation: 7 },
    })
    await ieltsRepository.put('writingAttempts', writing.id, writing)
    await ieltsRepository.put('speakingAttempts', speaking.id, speaking)

    mount()
    await screen.findByRole('heading', { name: 'Study today' })
    nav('Progress')
    fireEvent.click(await screen.findByRole('button', { name: 'Record full mock' }))
    await waitFor(() => {
      const sessions = Object.values(JSON.parse(localStorage.getItem('focus-recall-ielts') || 'null')?.entities?.mockSessions || {})
      expect(sessions).toHaveLength(1)
      expect(sessions[0].data.status).toBe('finished')
      expect(sessions[0].data.overallBand).toBe(7)
    })
  })
})
