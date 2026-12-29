// Browser/PWA helpers. The desktop build keeps its files locally already, so
// the service worker and install prompt only matter to the web build.
import { useEffect, useState } from 'react'

export function isTauri() {
  return typeof window !== 'undefined' && !!window.__TAURI_INTERNALS__
}

export function isStandalone() {
  if (typeof window === 'undefined') return false
  return !!window.matchMedia?.('(display-mode: standalone)')?.matches || !!window.navigator?.standalone
}

export function registerServiceWorker() {
  if (typeof window === 'undefined' || isTauri()) return false
  if (!import.meta.env?.PROD) return false
  if (!('serviceWorker' in navigator)) return false
  const start = () => { navigator.serviceWorker.register('./sw.js').catch(() => {}) }
  if (document.readyState === 'complete') start()
  else window.addEventListener('load', start, { once: true })
  return true
}

// The install prompt fires once per page load on Chromium; hold on to it so the
// Settings button can ask for it later.
let installEvent = null
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault()
    installEvent = event
  })
  window.addEventListener('appinstalled', () => { installEvent = null })
}

export function useInstallPrompt() {
  const [canInstall, setCanInstall] = useState(() => !!installEvent)
  useEffect(() => {
    const onPrompt = event => { event.preventDefault(); installEvent = event; setCanInstall(true) }
    const onInstalled = () => { installEvent = null; setCanInstall(false) }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])
  const promptInstall = async () => {
    if (!installEvent) return false
    const event = installEvent
    installEvent = null
    setCanInstall(false)
    try {
      await event.prompt()
      const choice = await event.userChoice
      return choice?.outcome === 'accepted'
    } catch {
      return false
    }
  }
  return { canInstall, promptInstall }
}

export function useOnlineStatus() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false))
  useEffect(() => {
    if (typeof window === 'undefined') return
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}
