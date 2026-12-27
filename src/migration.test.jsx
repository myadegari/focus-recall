import { render, cleanup, waitFor, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { AppProvider, useApp, addDays, today } from './store'
import { ToastProvider } from './components/ui/toast'
import { DEFAULT_LADDER } from './lib/scheduler'
import App from './App'

let api
function Probe() { api = useApp(); return null }
const mountProbe = () => render(<ToastProvider><AppProvider><Probe /></AppProvider></ToastProvider>)
const mountApp = () => render(<ToastProvider><AppProvider><App /></AppProvider></ToastProvider>)
const seed = data => localStorage.setItem('focus-recall', JSON.stringify({ v: 3, ...data }))
const stored = () => JSON.parse(localStorage.getItem('focus-recall') || 'null')
const nav = name => fireEvent.click(screen.getAllByRole('button').find(b => b.textContent.includes(name)))
beforeEach(() => { localStorage.clear(); api = null }); afterEach(cleanup)

describe('real migration path', () => {
  it('keeps old review history, migrates scheduling, and creates no automatic review tasks', async () => {
    const date = addDays(today(), -130)
    const oldDone = [true, true, true, true, true, true]
    seed({ items: [{ id: 'old1', title: 'Old Book', date, done: oldDone, min: 10 }] })

    mountProbe()
    await waitFor(() => expect(api?.ready).toBe(true))
    const it = api.S.items.find(x => x.id == 'old1')
    expect(it.due).toBe(addDays(date, DEFAULT_LADDER[6]))
    expect(it.done).toEqual(oldDone)
    expect(it.reps).toBe(6)
    expect(it.intervalDays).toBe(DEFAULT_LADDER[6])
    expect(it.fsrsState).toMatchObject({ state: 2, stability: DEFAULT_LADDER[6] })
    expect(it.ladderState).toEqual({ step: 6, lastInterval: DEFAULT_LADDER[6] })
    expect(api.S.reviewLog).toEqual([])
    expect(api.S.tasks.filter(t => t.src == 'review')).toHaveLength(0)

    const dueAfter = it.due
    const stateAfter = it.fsrsState
    cleanup()
    mountProbe()
    await waitFor(() => expect(api?.ready).toBe(true))
    await waitFor(() => {
      const s = stored()
      expect(s?.items?.find(i => i.id == 'old1')?.due).toBe(dueAfter)
    })
    const again = api.S.items.find(x => x.id == 'old1')
    expect(again.done).toEqual(oldDone)
    expect(again.reps).toBe(6)
    expect(again.fsrsState).toEqual(stateAfter)
  })
})

describe('FSRS optimizer in Settings', () => {
  it('gates the optimizer at 1000 stored reviews and enables it afterwards', async () => {
    const logs = n => Array.from({ length: n }, (_, i) => ({
      itemId: 'x', date: new Date(2026, 11, 1, 10, 0, i % 60).toISOString(), rating: 3, method: 'fsrs',
    }))
    seed({ reviewLog: logs(999) })
    mountApp()
    await screen.findByRole('heading', { name: 'Study today' })
    nav('Settings')
    await screen.findByRole('heading', { name: 'Settings' })
    let btn = await screen.findByRole('button', { name: 'Optimize parameters' })
    expect(btn.disabled).toBe(true)
    expect(screen.getByText(/1 more reviews needed/)).toBeTruthy()

    cleanup(); localStorage.clear()
    seed({ reviewLog: logs(1000) })
    mountApp()
    await screen.findByRole('heading', { name: 'Study today' })
    nav('Settings')
    await screen.findByRole('heading', { name: 'Settings' })
    btn = await screen.findByRole('button', { name: 'Optimize parameters' })
    expect(btn.disabled).toBe(false)
    expect(screen.getByText(/Ready to optimize/)).toBeTruthy()
  })
})
