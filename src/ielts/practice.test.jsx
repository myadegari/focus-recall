import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { AppProvider } from '../store'
import { ToastProvider } from '../components/ui/toast'
import App from '../App'
import { readingTest } from './fixtures/phase0.js'
import { normalizeEntity } from './model.js'
import { ieltsRepository } from './repository.js'

const mount = () => render(<ToastProvider><AppProvider><App /></AppProvider></ToastProvider>)
const nav = name => fireEvent.click(screen.getAllByRole('button').find(b => b.textContent.includes(name)))
const repo = () => JSON.parse(localStorage.getItem('focus-recall-ielts') || 'null')

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('Phase 4 test runner', () => {
  it('runs the reading sample, scores every answer, and stores a finished attempt', async () => {
    const test = normalizeEntity('tests', readingTest)
    await ieltsRepository.put('tests', test.id, test)
    mount()
    await screen.findByRole('heading', { name: 'Study today' })
    nav('Practice')
    expect(await screen.findByText(test.title)).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: 'Practice' }).at(-1))

    const questions = test.sections[0].questions
    for (let index = 0; index < questions.length; index++) {
      const question = questions[index]
      await screen.findAllByText(question.prompt)
      if (question.options?.length) {
        fireEvent.click(screen.getByRole('radio', { name: new RegExp(`^${question.answer}\\.`) }))
      } else {
        fireEvent.change(screen.getByRole('textbox'), { target: { value: question.answer } })
      }
      const last = index === questions.length - 1
      fireEvent.click(screen.getAllByRole('button', { name: last ? 'Finish test' : 'Next' }).at(-1))
    }

    await waitFor(() => {
      const attempts = Object.values(repo()?.entities?.attempts || {})
      expect(attempts).toHaveLength(1)
      expect(attempts[0].data.status).toBe('finished')
      expect(attempts[0].data.rawScore).toBe(9)
    })
    expect(await screen.findByText('All answers are correct.')).toBeTruthy()
    expect(screen.getByText('Band')).toBeTruthy()
  })
})
