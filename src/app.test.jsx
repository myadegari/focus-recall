import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { AppProvider, today } from './store'
import { ToastProvider } from './components/ui/toast'
import App from './App'

const mount = () => render(<ToastProvider><AppProvider><App /></AppProvider></ToastProvider>)
const nav = name => fireEvent.click(screen.getAllByRole('button').find(b => b.textContent.includes(name)))
beforeEach(() => localStorage.clear()); afterEach(cleanup)

describe('Focus Recall Phase 1 shell', () => {
  it('opens in English with the new seven-page study shell', async () => {
    mount()
    expect(await screen.findByRole('heading', { name: 'Study today' })).toBeTruthy()
    expect(document.documentElement.dir).toBe('ltr')

    for (const name of ['Today', 'Practice', 'Review', 'Plan', 'Progress', 'Library']) {
      expect(screen.getAllByRole('button').some(b => b.getAttribute('title') === name)).toBe(true)
    }
    for (const name of ['Tasks', 'Habits', 'Goals', 'Focus', 'History']) {
      expect(screen.queryByRole('button', { name })).toBeNull()
    }
  })

  it('navigates every study page from the sidebar', async () => {
    mount()
    await screen.findByRole('heading', { name: 'Study today' })

    nav('Practice')
    expect(await screen.findByRole('heading', { name: 'Practice' })).toBeTruthy()
    nav('Review')
    expect(await screen.findByRole('heading', { name: 'Review' })).toBeTruthy()
    nav('Plan')
    expect(await screen.findByRole('heading', { name: 'Plan' })).toBeTruthy()
    nav('Progress')
    expect(await screen.findByRole('heading', { name: 'Progress' })).toBeTruthy()
    nav('Library')
    expect(await screen.findByRole('heading', { name: 'Library' })).toBeTruthy()
  })

  it('keeps Persian available from Settings while the default stays English', async () => {
    mount()
    await screen.findByRole('heading', { name: 'Study today' })
    expect(document.documentElement.dir).toBe('ltr')

    nav('Settings')
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Persian' }))
    expect(await screen.findByRole('heading', { name: 'تنظیمات' })).toBeTruthy()
    expect(document.documentElement.dir).toBe('rtl')

    fireEvent.click(screen.getByRole('button', { name: 'انگلیسی' }))
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeTruthy()
    expect(document.documentElement.dir).toBe('ltr')
  })

  it('preserves legacy productivity data while hiding it from the new shell', async () => {
    const legacy = {
      v: 4,
      tasks: [{ id: 'legacy-task', title: 'Legacy task', q: 'do', due: today(), src: '', done: false }],
      goals: { 'w:2026-12-27': { items: [{ id: 'legacy-goal', text: 'Legacy goal', done: false }] } },
      books: [{ id: 'legacy-book', title: 'Legacy book', author: '', created: today() }],
    }
    localStorage.setItem('focus-recall', JSON.stringify(legacy))
    mount()
    await screen.findByRole('heading', { name: 'Study today' })

    expect(screen.queryByText('Legacy task')).toBeNull()
    expect(screen.queryByText('Legacy goal')).toBeNull()
    expect(screen.queryByText('Legacy book')).toBeNull()

    // A normal save must not delete the archived productivity data.
    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem('focus-recall') || 'null')
      expect(stored?.tasks?.some(t => t.id == 'legacy-task')).toBe(true)
      expect(stored?.books?.some(b => b.id == 'legacy-book')).toBe(true)
    }, { timeout: 3000 })
  })
})
