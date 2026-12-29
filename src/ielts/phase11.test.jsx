import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { AppProvider } from '../store'
import { ToastProvider } from '../components/ui/toast'
import App from '../App'

const mount = () => render(<ToastProvider><AppProvider><App /></AppProvider></ToastProvider>)
const nav = name => fireEvent.click(screen.getAllByRole('button').find(b => b.textContent.includes(name)))

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('Phase 11 local speech settings', () => {
  it('shows both speech engines and keeps their settings', async () => {
    mount()
    await screen.findByRole('heading', { name: 'Study today' })
    nav('Settings')
    expect(await screen.findByText('Local speech engines')).toBeTruthy()
    expect(screen.getByText('TinyASR helper')).toBeTruthy()
    expect(screen.getByText('Local speech-to-text')).toBeTruthy()

    // The browser preview has no desktop bridge, so the section explains that.
    expect(screen.getByText('Local speech engines are available in the desktop app only.')).toBeTruthy()

    const toggle = screen.getByRole('switch', { name: 'Local speech-to-text' })
    fireEvent.click(toggle)
    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem('focus-recall') || 'null')
      expect(stored?.cfg?.speech?.asrEnabled).toBe(true)
    }, { timeout: 3000 })
  })
})
