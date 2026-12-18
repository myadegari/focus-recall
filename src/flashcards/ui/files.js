// File dialogs for import/export. The desktop shell has native dialogs; in the
// browser preview a file input and a download link do the same job.
// On desktop the package stays base64 here: the worker decodes it on import and
// encodes it on export, so the UI thread never walks a big file.
import { bytesToBase64, base64ToBytes } from '../anki-format/media.js'

const FALLBACK_ACCEPT = '.apkg,.colpkg,.zip,.txt,.tsv,.csv'

const pickWithInput = accept => new Promise(resolve => {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = accept
  input.onchange = () => {
    const file = input.files?.[0]
    if (!file) return resolve(null)
    file.arrayBuffer().then(buf => resolve({ name: file.name, bytes: new Uint8Array(buf) }), () => resolve(null))
  }
  input.oncancel = () => resolve(null)
  input.click()
})

// Returns { name, bytes } or { name, base64 } (desktop), or null when cancelled.
export async function pickBytes(accept = FALLBACK_ACCEPT) {
  if (window.api?.openBytes) {
    const r = await window.api.openBytes()
    if (!r || !r.data) return null
    return { name: r.name || 'import', base64: r.data }
  }
  return pickWithInput(accept)
}

// Writes the bytes and resolves to the chosen path (or '' when cancelled).
// Accepts bytes or a base64 string (already encoded by the worker).
export async function saveBytes(name, data) {
  if (window.api?.saveBytes) {
    return window.api.saveBytes(name, typeof data === 'string' ? data : bytesToBase64(data))
  }
  const bytes = typeof data === 'string' ? base64ToBytes(data) : data
  const url = URL.createObjectURL(new Blob([bytes], { type: name.endsWith('.apkg') ? 'application/zip' : 'text/plain' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return name
}

export const decodeText = bytes => new TextDecoder('utf-8').decode(bytes)
export const encodeText = text => new TextEncoder().encode(text)
