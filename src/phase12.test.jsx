import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { localDay } from './lib/reminder'
import { AppProvider } from './store'
import { ToastProvider } from './components/ui/toast'
import App from './App'

const mount = () => render(<ToastProvider><AppProvider><App /></AppProvider></ToastProvider>)
const nav = name => fireEvent.click(screen.getAllByRole('button').find(b => b.textContent.includes(name)))

const originalNotification = globalThis.Notification
beforeEach(() => localStorage.clear())
afterEach(() => {
  cleanup()
  if (originalNotification === undefined) delete globalThis.Notification
  else globalThis.Notification = originalNotification
})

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

  it('fires the daily reminder once and records the day', async () => {
    const created = []
    class FakeNotification {
      static permission = 'granted'
      static requestPermission = () => Promise.resolve('granted')
      constructor(title, options) { created.push({ title, options }) }
    }
    globalThis.Notification = FakeNotification
    localStorage.setItem('focus-recall', JSON.stringify({
      cfg: { reminder: { enabled: true, time: '00:00', lastNotified: '' } },
    }))

    mount()
    await screen.findByRole('heading', { name: 'Study today' })
    await waitFor(() => expect(created).toHaveLength(1), { timeout: 3000 })
    expect(created[0]).toMatchObject({
      title: 'Focus Recall',
      options: { body: 'Time for your daily IELTS practice.' },
    })
    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem('focus-recall') || 'null')
      expect(stored?.cfg?.reminder?.lastNotified).toBe(localDay(new Date()))
    }, { timeout: 3000 })
  })
})
