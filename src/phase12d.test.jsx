import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { AppProvider } from './store'
import { ToastProvider } from './components/ui/toast'
import App from './App'
import { ieltsRepository } from './ielts/repository.js'
import { normalizeEntity } from './ielts/model.js'
import { parseSyncFile } from './lib/sync.js'

const mount = () => render(<ToastProvider><AppProvider><App /></AppProvider></ToastProvider>)
const nav = name => fireEvent.click(screen.getAllByRole('button').find(b => b.textContent.includes(name)))
const originalApi = window.api

beforeEach(() => localStorage.clear())
afterEach(() => {
  cleanup()
  if (originalApi === undefined) delete window.api
  else window.api = originalApi
})

describe('Phase 12D folder sync UI', () => {
  it('pushes a snapshot with the app payload and IELTS entities', async () => {
    const resource = normalizeEntity('resources', { id: 'sync-res', type: 'text', title: 'Synced notes', content: 'Text' })
    await ieltsRepository.put('resources', resource.id, resource)
    localStorage.setItem('focus-recall', JSON.stringify({ cfg: { syncFolder: 'C:/sync' } }))
    let captured = null
    window.api = {
      theme: () => {},
      sync: {
        pickFolder: async () => 'C:/sync',
        read: async () => ({ ok: true, exists: false }),
        write: async (folder, text) => { captured = { folder, text }; return { ok: true } },
      },
    }

    mount()
    await screen.findByRole('heading', { name: 'Study today' })
    nav('Library')
    expect(await screen.findByText('Sync folder')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Push snapshot' }))

    await waitFor(() => expect(captured).toBeTruthy(), { timeout: 3000 })
    expect(captured.folder).toBe('C:/sync')
    const parsed = parseSyncFile(captured.text)
    expect(parsed.ok).toBe(true)
    expect(parsed.snapshot.payload.cfg.syncFolder).toBe('C:/sync')
    expect(parsed.snapshot.ielts.resources.some(item => item.id === 'sync-res')).toBe(true)
  })

  it('explains that folder sync needs the desktop app', async () => {
    delete window.api
    mount()
    await screen.findByRole('heading', { name: 'Study today' })
    nav('Library')
    expect(await screen.findByText('Folder sync is available in the desktop app.')).toBeTruthy()
  })
})
