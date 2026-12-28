import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { AppProvider } from '../store'
import { ToastProvider } from '../components/ui/toast'
import App from '../App'
import { ieltsRepository } from './repository.js'
import { normalizeEntity } from './model.js'

const mount = () => render(<ToastProvider><AppProvider><App /></AppProvider></ToastProvider>)
const nav = name => fireEvent.click(screen.getAllByRole('button').find(b => b.textContent.includes(name)))
const main = () => JSON.parse(localStorage.getItem('focus-recall') || 'null')

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('Phase 8 Library and Reader', () => {
  it('opens a text resource, saves a highlight and creates a review card', async () => {
    const resource = normalizeEntity('resources', {
      id: 'r1', type: 'text', title: 'Sample text',
      content: 'Focus on retrieval and spacing.', chapters: [{ title: 'Sample text', text: 'Focus on retrieval and spacing.' }],
    })
    await ieltsRepository.put('resources', resource.id, resource)

    mount()
    await screen.findByRole('heading', { name: 'Study today' })
    nav('Library')
    expect(await screen.findByText('Sample text')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reader' }))
    expect(await screen.findByText('Focus on retrieval and spacing.')).toBeTruthy()

    const originalSelection = window.getSelection
    window.getSelection = () => ({ toString: () => 'Focus on retrieval' })
    try {
      fireEvent.mouseUp(screen.getByText('Focus on retrieval and spacing.'))
      fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'Spacing helps retrieval.' } })
      fireEvent.click(screen.getByRole('button', { name: 'Save highlight' }))
      await waitFor(() => {
        const annotations = Object.values(JSON.parse(localStorage.getItem('focus-recall-ielts') || 'null')?.entities?.annotations || {})
        expect(annotations[0]?.data?.text).toBe('Focus on retrieval')
        expect(annotations[0]?.data?.note).toBe('Spacing helps retrieval.')
      })
      fireEvent.click(screen.getByRole('button', { name: 'Make card' }))
      fireEvent.click(await screen.findByRole('button', { name: 'Save' }))
      await waitFor(() => {
        const note = main()?.fc?.notes?.find(item => item.fields?.[0] === 'Focus on retrieval')
        expect(note).toBeTruthy()
        expect(note.fields[1]).toContain('Source: Sample text')
      })
    } finally {
      window.getSelection = originalSelection
    }
  })
})
