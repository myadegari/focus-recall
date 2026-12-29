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
    // Binary files (Anki packages, text decks) as base64; null when the dialog is cancelled.
    openBytes: () => invoke('open_bytes'),
    saveBytes: (name, data) => invoke('save_bytes', { name, data }),
    // The state lives in one SQLite file; load and save never throw, they answer {ok, error}.
    // The close handshake below awaits the final write before the window goes away.
    db: {
      load: () => invoke('db_load'),
      save: (json, day = '') => invoke('db_save', { json, day }),
      backup: () => invoke('db_backup').then(r => (r && r.ok) ? r : null).catch(() => null),
      backupInfo: () => invoke('db_backup_info').catch(() => ({ ok: false })),
      // A mandatory snapshot before Import replaces the whole state.
      snapshot: day => invoke('db_snapshot', { day }).catch(() => ({ ok: false })),
    },
    // Phase 2: IELTS content lives in its own tables, not in the small JSON
    // payload. Asset bytes cross IPC as base64 so no extra protocol is needed.
    ielts: {
      put: (kind, id, value) => invoke('ielts_put', { kind, id, value }),
      get: (kind, id) => invoke('ielts_get', { kind, id }),
      list: (kind, includeDeleted = false) => invoke('ielts_list', { kind, includeDeleted }),
      remove: (kind, id) => invoke('ielts_delete', { kind, id }),
      restore: (kind, id) => invoke('ielts_restore', { kind, id }),
      assetImport: payload => invoke('ielts_asset_import', payload),
      assetRead: id => invoke('ielts_asset_read', { id }),
      assetDelete: id => invoke('ielts_asset_delete', { id }),
      assetList: () => invoke('ielts_asset_list'),
      backupAll: day => invoke('ielts_backup_all', { day: day || null }),
      listBackups: () => invoke('ielts_list_backups'),
      restoreBackup: path => invoke('ielts_restore_backup', { path }),
    },
    // Optional local speech engines. The engines are separate programs and the
    // user supplies their binaries and model files; these calls only relay data.
    speech: {
      check: paths => invoke('speech_check', { paths }).catch(() => ({ ok: false })),
      pick: kind => invoke('speech_pick', { kind }).catch(() => ''),
      importGz: path => invoke('speech_import_gz', { path }),
      runTts: payload => invoke('speech_run_tts', payload),
      runAsr: payload => invoke('speech_run_asr', payload),
    },
    // Folder-based sync: one snapshot file in a user-chosen folder.
    sync: {
      pickFolder: () => invoke('sync_pick_folder').catch(() => ''),
      write: (folder, text) => invoke('sync_write', { folder, text }),
      read: folder => invoke('sync_read', { folder }),
    },
    // The countdown, once a second: Rust keeps the taskbar progress line in step, so it is
    // right even while the window is minimised.
    focusBar: s => { invoke('focus_bar', s).catch(() => {}) },
    setAutostart: on => invoke('set_autostart', { on: !!on }).catch(() => ({ ok: false })),
    autostartInfo: () => invoke('autostart_info').catch(() => ({ ok: false, on: false })),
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
        let ok = true
        try { ok = await cb() } catch {}
        // Destroying the window is the last line of defence: if the final write
        // failed, keep the window open so the user can retry or export the data.
        if (ok !== false) await win.destroy()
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
    openExternal: url => invoke('open_external', { url }).catch(() => {}),
  }
}
