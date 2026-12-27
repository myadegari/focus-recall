import { render, act, cleanup, waitFor } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { AppProvider, useApp, today, addDays } from './store'
import { ToastProvider } from './components/ui/toast'
import { newItemFields } from './lib/scheduler'

let api
function Probe() { api = useApp(); return null }
const mount = () => render(<ToastProvider><AppProvider><Probe /></AppProvider></ToastProvider>)
const stored = () => JSON.parse(localStorage.getItem('focus-recall') || 'null')

beforeEach(() => { localStorage.clear(); api = null })
afterEach(cleanup)

describe('Phase 1 review boundary', () => {
  it('does not create automatic review tasks for due study items', async () => {
    const d = today()
    localStorage.setItem('focus-recall', JSON.stringify({
      items: [{ id: 'i1', title: 'Book', date: addDays(d, -2), ...newItemFields(d, {}), due: d }],
      tasks: [],
      reviewLog: [],
    }))
    mount()
    await waitFor(() => expect(api?.ready).toBe(true))

    act(() => api.syncNow())
    expect(api.S.tasks.filter(t => t.src == 'review')).toHaveLength(0)
    expect(stored()?.tasks?.filter(t => t.src == 'review') || []).toHaveLength(0)
  })

  it('leaves existing legacy review tasks in the archive instead of deleting them', async () => {
    const d = today()
    localStorage.setItem('focus-recall', JSON.stringify({
      tasks: [{ id: 'rev-i1', title: '', q: 'do', due: d, src: 'review', item: 'i1', done: false }],
      items: [{ id: 'i1', title: 'Book', date: addDays(d, -2), ...newItemFields(d, {}), due: d }],
    }))
    mount()
    await waitFor(() => expect(api?.ready).toBe(true))

    act(() => api.syncNow())
    expect(api.S.tasks.some(t => t.id == 'rev-i1')).toBe(true)
  })
})
