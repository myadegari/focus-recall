import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { AppProvider } from './store'
import { ToastProvider } from './components/ui/toast'
import App from './App'

const mount = () => render(<ToastProvider><AppProvider><App /></AppProvider></ToastProvider>)
const nav = name => fireEvent.click(screen.getAllByRole('button').find(b => b.textContent.includes(name)))

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('Phase 12 PWA and reminders', () => {
  it('exposes install and daily reminder controls in Settings', async () => {
    mount()
    await screen.findByRole('heading', { name: 'Study today' })
    nav('Settings')
    expect(await screen.findByText('Install app')).toBeTruthy()
    expect(screen.getByText('Daily study reminder')).toBeTruthy()

    fireEvent.click(screen.getByRole('switch', { name: 'Daily study reminder' }))
    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem('focus-recall') || 'null')
      expect(stored?.cfg?.reminder?.enabled).toBe(true)
    }, { timeout: 3000 })
  })
})
