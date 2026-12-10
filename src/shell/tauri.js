// The desktop shell's bridge. It replaces the Electron preload and keeps the exact same
// `window.api` contract, so the React app does not know which shell it runs in.
// In the browser preview (and in the jsdom tests) nothing here installs: `window.api` stays
// undefined and the store falls back to localStorage.
import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'

const isTauri = typeof window != 'undefined' && !!window.__TAURI_INTERNALS__

if (isTauri) {
  const win = getCurrentWindow()
  const watchers = new Set()
  // Two independent facts: what the shell reports (focus/resize/minimise) and whether the
  // webview itself is visible. A view transition only makes sense when both say "on screen".
  let shellShown = true
  const pageShown = () => document.visibilityState != 'hidden'
  const push = () => { const on = shellShown && pageShown(); watchers.forEach(cb => { try { cb(on) } catch {} }) }
  listen('window-visible', e => { shellShown = !!e.payload; push() }).catch(() => {})
  document.addEventListener('visibilitychange', push)

  window.api = {
    shell: 'tauri',
    // The window is undecorated on Windows, so the app draws its own title bar and controls.
    customChrome: true,
    theme: dark => { invoke('theme', { dark: !!dark }).catch(() => {}) },
    windowVisible: () => invoke('window_visible'),
    onWindowVisible: cb => {
      watchers.add(cb)
      invoke('window_visible').then(v => { shellShown = !!v; push() }).catch(() => {})
      return () => watchers.delete(cb)
    },
    // JSON backup: both resolve to '' when the user cancels the native dialog.
    saveJson: (name, text) => invoke('save_json', { name, text }),
    openJson: () => invoke('open_json'),
    // The state lives in one SQLite file; load and save never throw, they answer {ok, error}.
    // `saveSync` is a normal async write here: Tauri has no synchronous IPC, and the close
    // handshake below awaits it before the window goes away.
    db: {
      load: () => invoke('db_load'),
      save: json => invoke('db_save', { json }),
      saveSync: json => invoke('db_save', { json }),
      info: () => invoke('db_info'),
      backup: () => invoke('db_backup').then(r => (r && r.ok && r.json) ? r.json : null).catch(() => null),
    },
    // Windows toast at the chosen time (and for the Pomodoro alert), even when hidden.
    notifyNative: async (title, body) => {
      try {
        const n = await import('@tauri-apps/plugin-notification')
        let granted = await n.isPermissionGranted()
        if (!granted) granted = (await n.requestPermission()) == 'granted'
        if (granted) n.sendNotification({ title, body })
      } catch {}
    },
    setAutostart: on => { invoke('set_autostart', { on: !!on }).catch(() => {}) },
    // The daily reminder is a Windows scheduled task, so it fires at the chosen time even
    // when the app is closed. Empty time removes the task.
    setReminderSchedule: time => invoke('set_reminder_schedule', { time: String(time || '') }).catch(() => ({ ok: false })),
    reminderInfo: () => invoke('reminder_info').catch(() => ({ ok: false, exists: false, next: '' })),
    reminderTest: () => invoke('reminder_test').catch(() => ({ ok: false })),
    // Quick capture from any app; the Rust handler shows and focuses this window too.
    // The switch in Settings calls setQuickCapture, which registers or unregisters the
    // Ctrl+Shift+Space shortcut in Rust at once.
    setQuickCapture: on => invoke('set_quick_capture', { on: !!on }).catch(() => ({ ok: false })),
    quickCaptureInfo: () => invoke('quick_capture_info').catch(() => ({ ok: false, on: false })),
    onQuickCapture: cb => { const un = listen('quick-capture', cb).catch(() => {}); return () => { un?.then?.(f => f()) } },
    // The shell asks before closing so the last change is written first.
    onCloseRequest: async cb => {
      const un = await win.onCloseRequested(async event => {
        event.preventDefault()
        try { await cb() } catch {}
        await win.destroy()
      })
      return un
    },
    win: {
      minimize: () => win.minimize(),
      toggleMaximize: () => win.toggleMaximize(),
      isMaximized: () => win.isMaximized(),
      close: () => win.close(),
      // Resize events replace polling: the shell tells the title bar when maximizing changes.
      onResized: async cb => {
        const un1 = await win.onResized(() => { win.isMaximized().then(cb).catch(() => {}) })
        const un2 = await win.onFocusChanged(({ payload: focused }) => { if (focused) win.isMaximized().then(cb).catch(() => {}) })
        return () => { un1(); un2() }
      },
      // The OS window title follows the page (and the running Pomodoro countdown).
      setTitle: title => win.setTitle(title).catch(() => {}),
    },
  }
}
