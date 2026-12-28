import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { AppProvider } from '../store'
import { ToastProvider } from '../components/ui/toast'
import App from '../App'
import { ieltsRepository } from './repository.js'
import { normalizeEntity } from './model.js'

const mount = () => render(<ToastProvider><AppProvider><App /></AppProvider></ToastProvider>)
const nav = name => fireEvent.click(screen.getAllByRole('button').find(b => b.textContent.includes(name)))
const ielts = () => JSON.parse(localStorage.getItem('focus-recall-ielts') || 'null')
const main = () => JSON.parse(localStorage.getItem('focus-recall') || 'null')

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('Phase 6 memory panel', () => {
  it('turns an error retry item into an FSRS card and resolves the error', async () => {
    const error = normalizeEntity('errors', {
      id: 'e1', sourceType: 'question', sourceId: 'q1', skill: 'reading', category: 'trap',
      prompt: 'Why was the answer wrong?', answer: 'B', explanation: 'Because B is stated.',
      note: 'I picked A.', resolved: false,
    })
    await ieltsRepository.put('errors', error.id, error)

    mount()
    await screen.findByRole('heading', { name: 'Study today' })
    nav('Review')
    expect(await screen.findByText('Memory and review')).toBeTruthy()
    expect(await screen.findByText('Why was the answer wrong?')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Add to review' }))

    await waitFor(() => {
      const stored = main()
      expect(stored?.fc?.notes?.some(note => note.fields?.[0] === 'Why was the answer wrong?')).toBe(true)
      expect(ielts()?.entities?.errors?.e1?.data?.resolved).toBe(true)
    })
  })
})
