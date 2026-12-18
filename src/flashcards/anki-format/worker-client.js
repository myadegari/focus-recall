// Start one Web Worker for an .apkg job and resolve with its result.
// Falls back to running the job on the main thread if Worker is missing.
import { runImportJob, runExportJob } from './jobs.js'

let seq = 0

const runInline = (type, payload, onProgress) => (
  type === 'import' ? runImportJob(payload, onProgress) : runExportJob(payload, onProgress)
)

// type: 'import' | 'export'. onProgress gets { phase, done, total, pct }.
export function runApkgJob(type, payload, onProgress) {
  if (typeof Worker === 'undefined') return runInline(type, payload, onProgress)
  let worker
  try {
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
  } catch {
    return runInline(type, payload, onProgress)
  }
  return new Promise((resolve, reject) => {
    const id = ++seq
    let finished = false
    const finish = (fn, value) => {
      if (finished) return
      finished = true
      try { worker.terminate() } catch {}
      fn(value)
    }
    worker.onmessage = e => {
      const m = e.data || {}
      if (m.id !== id) return
      if (m.type === 'progress') onProgress?.(m.progress)
      else if (m.type === 'done') finish(resolve, m.result)
      else if (m.type === 'error') {
        const err = new Error(m.message || 'job failed')
        err.code = m.code || ''
        finish(reject, err)
      }
    }
    worker.onerror = e => finish(reject, new Error(e?.message || 'Worker error'))
    const transfer = []
    const bytes = payload?.bytes
    if (type === 'import' && bytes?.buffer && bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength) {
      transfer.push(bytes.buffer)
    }
    worker.postMessage({ id, type, payload }, transfer)
  })
}
