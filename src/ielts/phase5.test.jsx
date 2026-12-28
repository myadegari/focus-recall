import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { AppProvider } from '../store'
import { ToastProvider } from '../components/ui/toast'
import App from '../App'
import { writingPrompts, speakingPrompts } from './fixtures/phase0.js'
import { normalizeEntity } from './model.js'
import { ieltsRepository } from './repository.js'

const mount = () => render(<ToastProvider><AppProvider><App /></AppProvider></ToastProvider>)
const nav = name => fireEvent.click(screen.getAllByRole('button').find(b => b.textContent.includes(name)))
const repo = () => JSON.parse(localStorage.getItem('focus-recall-ielts') || 'null')
const openPractice = async () => {
  mount()
  await screen.findByRole('heading', { name: 'Study today' })
  nav('Practice')
  await screen.findByRole('heading', { name: 'Practice' })
}

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('Phase 5 Writing and Speaking labs', () => {
  it('autosaves a writing draft and stores rubric self-scores', async () => {
    const prompt = normalizeEntity('writingPrompts', writingPrompts[0])
    await ieltsRepository.put('writingPrompts', prompt.id, prompt)
    await openPractice()
    fireEvent.focus(screen.getByRole('tab', { name: 'Writing' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Writing' }))
    expect((await screen.findAllByText('Writing lab')).length).toBeGreaterThan(0)
    expect(await screen.findByText(prompt.title)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Start writing' }))

    const answer = await screen.findByLabelText('Your answer')
    fireEvent.change(answer, { target: { value: 'One two three' } })
    expect(await screen.findByText('Word count: 3')).toBeTruthy()
    await waitFor(() => {
      const attempt = Object.values(repo()?.entities?.writingAttempts || {})[0]
      expect(attempt?.data?.wordCount).toBe(3)
    }, { timeout: 3000 })

    fireEvent.click(screen.getByRole('button', { name: 'Finish writing' }))
    const task = await screen.findByLabelText('Task response')
    fireEvent.change(task, { target: { value: '7' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save scores' }))
    await waitFor(() => {
      const attempt = Object.values(repo()?.entities?.writingAttempts || {})[0]
      expect(attempt?.data?.selfScores?.task).toBe(7)
      expect(attempt?.data?.text).toBe('One two three')
    })
  })

  it('starts a speaking prompt and reports when recording is unavailable', async () => {
    const prompt = normalizeEntity('speakingPrompts', speakingPrompts[0])
    await ieltsRepository.put('speakingPrompts', prompt.id, prompt)
    await openPractice()
    fireEvent.focus(screen.getByRole('tab', { name: 'Speaking' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Speaking' }))
    expect((await screen.findAllByText('Speaking lab')).length).toBeGreaterThan(0)
    expect(await screen.findByText(prompt.prompt)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Start speaking' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Start recording' }))
    expect(await screen.findByText('Recording is not available in this browser.')).toBeTruthy()
  })
})
