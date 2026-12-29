import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { AppProvider } from '../store'
import { ToastProvider } from '../components/ui/toast'
import App from '../App'
import { ieltsRepository } from './repository.js'
import { normalizeEntity } from './model.js'

const mount = () => render(<ToastProvider><AppProvider><App /></AppProvider></ToastProvider>)
const nav = name => fireEvent.click(screen.getAllByRole('button').find(b => b.textContent.includes(name)))

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('Phase 9 Active Recall Studio', () => {
  it('runs a recall prompt and saves the response with a self-score', async () => {
    const prompt = normalizeEntity('recallPrompts', {
      id: 'recall1', kind: 'short-answer', prompt: 'Why does spacing help?',
      expectedPoints: ['creates effortful retrieval', 'repeats after a delay'],
    })
    await ieltsRepository.put('recallPrompts', prompt.id, prompt)

    mount()
    await screen.findByRole('heading', { name: 'Study today' })
    nav('Practice')
    const tab = await screen.findByRole('tab', { name: 'Active recall' })
    fireEvent.focus(tab)
    fireEvent.click(tab)
    expect(await screen.findByText('Why does spacing help?')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Start recall' }))

    fireEvent.change(await screen.findByRole('textbox'), { target: { value: 'It makes retrieval effortful.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Finish response' }))
    fireEvent.change(screen.getByLabelText('Self-score (0–5)'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save response' }))

    await waitFor(() => {
      const responses = Object.values(JSON.parse(localStorage.getItem('focus-recall-ielts') || 'null')?.entities?.recallResponses || {})
      expect(responses).toHaveLength(1)
      expect(responses[0].data).toMatchObject({ promptId: 'recall1', text: 'It makes retrieval effortful.', selfScore: 4 })
    })
  })
})
