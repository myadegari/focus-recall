import { describe, it, expect, afterEach, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { isStandalone, useInstallPrompt, useOnlineStatus } from './pwa.js'

const originalMatchMedia = window.matchMedia

afterEach(() => {
  if (originalMatchMedia === undefined) delete window.matchMedia
  else window.matchMedia = originalMatchMedia
})

describe('PWA helpers (phase 12A2)', () => {
  it('detects standalone display mode', () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener() {}, removeEventListener() {} })
    expect(isStandalone()).toBe(true)
    window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} })
    expect(isStandalone()).toBe(false)
  })

  it('tracks online and offline events', () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
    const { result } = renderHook(() => useOnlineStatus())
    expect(result.current).toBe(true)

    act(() => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
      window.dispatchEvent(new Event('offline'))
    })
    expect(result.current).toBe(false)

    act(() => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
      window.dispatchEvent(new Event('online'))
    })
    expect(result.current).toBe(true)
  })

  it('captures the install prompt and resolves an accepted install', async () => {
    const { result } = renderHook(() => useInstallPrompt())
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: vi.fn().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    })
    act(() => { window.dispatchEvent(event) })
    expect(result.current.canInstall).toBe(true)

    let accepted
    await act(async () => { accepted = await result.current.promptInstall() })
    expect(accepted).toBe(true)
    expect(event.prompt).toHaveBeenCalled()
    expect(result.current.canInstall).toBe(false)
  })
})
