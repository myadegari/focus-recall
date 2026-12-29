import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { AppProvider } from './store'
import { ToastProvider } from './components/ui/toast'
import App from './App'

const mount = () => render(<ToastProvider><AppProvider><App /></AppProvider></ToastProvider>)
const originalMatchMedia = window.matchMedia

beforeEach(() => {
  localStorage.clear()
  window.matchMedia = vi.fn().mockImplementation(query => ({
    matches: String(query).includes('max-width: 860px'),
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  }))
})

afterEach(() => {
  cleanup()
  if (originalMatchMedia === undefined) delete window.matchMedia
  else window.matchMedia = originalMatchMedia
})

describe('Phase 12B mobile navigation', () => {
  it('swaps the sidebar for the bottom navigation on narrow screens', async () => {
    const { container } = mount()
    await screen.findByRole('heading', { name: 'Study today' })
    expect(container.querySelector('aside')).toBeNull()
    const nav = screen.getByRole('navigation', { name: 'Study navigation' })
    expect(within(nav).getAllByRole('button')).toHaveLength(7)

    fireEvent.click(within(nav).getByRole('button', { name: 'Practice' }))
    expect(await screen.findByRole('heading', { name: 'Practice' })).toBeTruthy()

    fireEvent.click(within(nav).getByRole('button', { name: 'Settings' }))
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeTruthy()
  })
})
