// One .apkg import or export job. The Web Worker calls these functions, and
// worker-client.js uses them directly when a Worker is not available.
// Progress events carry a 0-100 `pct` so the dialog can show one bar.
import { readApkg } from './read.js'
import { importApkg } from './import.js'
import { buildApkg } from './write.js'

// Each phase takes a slice of the 0-100 bar.
const RANGES = {
  import: { decode: [0, 5], read: [5, 10], notes: [10, 82], media: [82, 98], done: [100, 100] },
  export: { notes: [0, 48], cards: [48, 78], media: [78, 93], zip: [93, 96], encode: [96, 99], done: [100, 100] },
}

// Base64 chunks. Decode works in whole 4-character groups and encode in whole
// 3-byte groups so every part is valid on its own.
const B64_CHARS = 512 * 1024
const BIN_BYTES = 384 * 1024
const breathe = () => new Promise(resolve => setTimeout(resolve, 0))

// Base64 text -> bytes, in chunks, with progress. Runs in the worker so a big
// package is never decoded on the UI thread.
export async function decodeBase64(text, onProgress = null, chunkChars = B64_CHARS) {
  const raw = String(text || '')
  const src = /\s/.test(raw) ? raw.replace(/\s+/g, '') : raw
  const total = src.length
  const pad = src.endsWith('==') ? 2 : src.endsWith('=') ? 1 : 0
  const out = new Uint8Array(Math.max(0, (total * 3 >> 2) - pad))
  const step = Math.max(4, Math.floor(chunkChars / 4) * 4)
  if (!total) { onProgress?.({ done: 0, total: 0 }); return out }
  let at = 0
  for (let pos = 0; pos < total; pos += step) {
    const bin = atob(src.slice(pos, pos + step))
    for (let i = 0; i < bin.length; i++) out[at + i] = bin.charCodeAt(i)
    at += bin.length
    onProgress?.({ done: Math.min(total, pos + step), total })
    if (pos + step < total) await breathe()
  }
  return out
}

// Bytes -> base64 text, in chunks, with progress. Used on desktop before saving.
export async function encodeBase64(bytes, onProgress = null, chunkBytes = BIN_BYTES) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || [])
  const total = arr.length
  const step = Math.max(3, Math.floor(chunkBytes / 3) * 3)
  if (!total) { onProgress?.({ done: 0, total: 0 }); return '' }
  const parts = []
  for (let pos = 0; pos < total; pos += step) {
    const end = Math.min(total, pos + step)
    const part = arr.subarray(pos, end)
    let bin = ''
    for (let i = 0; i < part.length; i++) bin += String.fromCharCode(part[i])
    parts.push(btoa(bin))
    onProgress?.({ done: end, total })
    if (end < total) await breathe()
  }
  return parts.join('')
}

export function progressEvent(type, p) {
  const [a, b] = (RANGES[type] && RANGES[type][p.phase]) || [0, 100]
  const ratio = p.total > 0 ? Math.max(0, Math.min(1, p.done / p.total)) : 1
  return { phase: p.phase, done: p.done, total: p.total, pct: Math.round(a + (b - a) * ratio) }
}

// Send the first event of a phase, then at most one every 60ms, and always the
// last event of a phase. A big package makes thousands of rows, not thousands
// of messages.
function throttled(type, emit) {
  let last = 0
  let lastPhase = ''
  let lastFinal = ''
  return p => {
    const now = Date.now()
    const final = p.done >= p.total
    const key = `${p.phase}:${p.done}/${p.total}`
    if (final) {
      if (lastFinal === key) return
      lastFinal = key
      last = now
      lastPhase = p.phase
      emit(progressEvent(type, p))
      return
    }
    if (p.phase !== lastPhase || now - last >= 60) {
      last = now
      lastPhase = p.phase
      emit(progressEvent(type, p))
    }
  }
}

export async function runImportJob(payload, onProgress = null, deps = {}) {
  const emit = p => { try { onProgress?.(p) } catch {} }
  const report = throttled('import', emit)
  let bytes = payload.bytes
  // Desktop hands the file over as base64; decode it here, not on the UI thread.
  if (!bytes && payload.base64 != null) {
    emit(progressEvent('import', { phase: 'decode', done: 0, total: 1 }))
    bytes = await decodeBase64(payload.base64, p => report({ phase: 'decode', ...p }))
  }
  emit(progressEvent('import', { phase: 'read', done: 0, total: 1 }))
  const parsed = await readApkg(bytes, { wasmBinary: deps.wasmBinary })
  emit(progressEvent('import', { phase: 'read', done: 1, total: 1 }))
  const opts = { ...(payload.opts || {}) }
  if (opts.now != null) opts.now = new Date(opts.now)
  const res = importApkg(payload.fc, parsed, { ...opts, progress: report })
  return { fc: res.fc, report: res.report }
}

export async function runExportJob(payload, onProgress = null, deps = {}) {
  const emit = p => { try { onProgress?.(p) } catch {} }
  const report = throttled('export', emit)
  const opts = { ...(payload.opts || {}) }
  if (opts.now != null) opts.now = new Date(opts.now)
  const out = await buildApkg(payload.fc, { ...opts, wasmBinary: deps.wasmBinary, progress: report })
  let result = { bytes: out.bytes, stats: out.stats }
  // Desktop saves through base64; encode inside the worker with progress.
  if (payload.output === 'base64') {
    emit(progressEvent('export', { phase: 'encode', done: 0, total: 1 }))
    const base64 = await encodeBase64(out.bytes, p => report({ phase: 'encode', ...p }))
    result = { base64, stats: out.stats }
  }
  report({ phase: 'done', done: 1, total: 1 })
  return result
}

export function runApkgJobInline(type, payload, onProgress, deps) {
  return type === 'import' ? runImportJob(payload, onProgress, deps) : runExportJob(payload, onProgress, deps)
}

// Handle one worker message ({ id, type, payload }) and send replies through
// `post(message, transfer)`. Shared by the worker and the tests.
export async function handleApkgMessage(msg, post, deps = {}) {
  const { id, type, payload } = msg || {}
  const send = (m, transfer = []) => post({ id, ...m }, transfer)
  try {
    const onProgress = p => send({ type: 'progress', progress: p })
    if (type === 'import') {
      const result = await runImportJob(payload, onProgress, deps)
      send({ type: 'done', result })
    } else if (type === 'export') {
      const result = await runExportJob(payload, onProgress, deps)
      const b = result.bytes
      const canMove = b && b.byteOffset === 0 && b.byteLength === b.buffer.byteLength
      send({ type: 'done', result }, canMove ? [b.buffer] : [])
    } else {
      send({ type: 'error', message: `unknown job: ${type}` })
    }
  } catch (err) {
    send({ type: 'error', code: err?.code || '', message: err?.message || String(err) })
  }
}
