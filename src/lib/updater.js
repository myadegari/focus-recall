// Finds and installs a release from GitHub. Works only inside the desktop app:
// the browser preview has no updater plugin, so every call returns early there.
import { check } from '@tauri-apps/plugin-updater'
import { relaunch } from '@tauri-apps/plugin-process'
import pkg from '../../package.json'

export const APP_VERSION = pkg.version
export const canUpdate = typeof window != 'undefined' && !!window.__TAURI_INTERNALS__

// Returns { update } when a newer version exists, else { update: null, error }.
export async function findUpdate() {
  if (!canUpdate) return { update: null, error: 'unsupported' }
  try { return { update: await check(), error: '' } }
  catch (e) { return { update: null, error: String(e?.message || e) } }
}

// Downloads with the plugin's signature check, installs, then restarts.
// On Windows the app closes during install, so the relaunch line rarely runs.
export async function installUpdate(update, onProgress = () => {}) {
  let done = 0, total = 0
  await update.downloadAndInstall(event => {
    if (event.event == 'Started') { total = event.data.contentLength || 0; onProgress(0) }
    else if (event.event == 'Progress') {
      done += event.data.chunkLength
      onProgress(total ? Math.min(99, Math.round(done / total * 100)) : 0)
    } else if (event.event == 'Finished') onProgress(100)
  })
  await relaunch()
}
