// Off-thread .apkg jobs: progress events, the worker message protocol and the
// worker client that starts one Worker per job.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { readApkg } from './anki-format/read.js'
import { importApkg } from './anki-format/import.js'
import { normalizeFc } from './store/model.js'
import { handleApkgMessage, progressEvent, decodeBase64, encodeBase64 } from './anki-format/jobs.js'
import { runApkgJob } from './anki-format/worker-client.js'
import { bytesToBase64, base64ToBytes } from './anki-format/media.js'
import { makeSampleApkg } from './test-fixture.js'

const wasmBinary = readFileSync(resolve('node_modules/sql.js/dist/sql-wasm.wasm'))
const NOW = new Date('2026-12-18T10:00:00').getTime()
const { bytes: sample } = await makeSampleApkg(wasmBinary, new Date(NOW))
const isSorted = arr => arr.every((v, i) => i === 0 || v >= arr[i - 1])

describe('apkg worker jobs', () => {
  it('maps each phase to a part of the 0-100 bar', () => {
    expect(progressEvent('import', { phase: 'decode', done: 0, total: 1 }).pct).toBe(0)
    expect(progressEvent('import', { phase: 'decode', done: 1, total: 1 }).pct).toBe(5)
    expect(progressEvent('import', { phase: 'read', done: 0, total: 1 }).pct).toBe(5)
    expect(progressEvent('import', { phase: 'read', done: 1, total: 1 }).pct).toBe(10)
    expect(progressEvent('import', { phase: 'notes', done: 58, total: 116 }).pct).toBe(46)
    expect(progressEvent('export', { phase: 'zip', done: 0, total: 1 }).pct).toBe(93)
    expect(progressEvent('export', { phase: 'zip', done: 1, total: 1 }).pct).toBe(96)
    expect(progressEvent('export', { phase: 'encode', done: 0, total: 1 }).pct).toBe(96)
    expect(progressEvent('export', { phase: 'encode', done: 1, total: 1 }).pct).toBe(99)
    expect(progressEvent('export', { phase: 'done', done: 1, total: 1 }).pct).toBe(100)
  })

  it('decodes and encodes base64 in chunks with progress', async () => {
    const bytes = new Uint8Array(1000)
    for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 37) & 255
    const b64 = bytesToBase64(bytes)
    const dec = []
    const back = await decodeBase64(b64, p => dec.push(p), 64)
    expect(back).toEqual(bytes)
    expect(dec.length).toBeGreaterThan(1)
    expect(dec[dec.length - 1]).toEqual({ done: b64.length, total: b64.length })
    expect(isSorted(dec.map(p => p.done))).toBe(true)
    const enc = []
    const text = await encodeBase64(bytes, p => enc.push(p), 75)
    expect(text).toBe(b64)
    expect(enc.length).toBeGreaterThan(1)
    expect(enc[enc.length - 1]).toEqual({ done: 1000, total: 1000 })
    expect(isSorted(enc.map(p => p.done))).toBe(true)
  })

  it('runs an export job and sends progress up to 100%', async () => {
    const parsed = await readApkg(sample, { wasmBinary })
    const { fc } = importApkg(normalizeFc({}), parsed, { now: new Date(NOW) })
    const messages = []
    let transferred = []
    await handleApkgMessage(
      { id: 7, type: 'export', payload: { fc, opts: { includeScheduling: true, includeMedia: true, deckIds: null, now: NOW } } },
      (m, tr) => { messages.push(m); if (tr) transferred = tr },
      { wasmBinary },
    )
    const progress = messages.filter(m => m.type === 'progress').map(m => m.progress)
    expect(progress[0].phase).toBe('notes')
    expect(progress[progress.length - 1]).toMatchObject({ phase: 'done', pct: 100 })
    expect(isSorted(progress.map(p => p.pct))).toBe(true)
    expect(progress.some(p => p.phase === 'zip')).toBe(true)
    const done = messages.find(m => m.type === 'done')
    expect(done.id).toBe(7)
    expect(done.result.stats).toMatchObject({ notes: 3, cards: 4, decks: 2 })
    expect(done.result.bytes).toBeInstanceOf(Uint8Array)
    expect(transferred).toHaveLength(1)
    const back = await readApkg(done.result.bytes, { wasmBinary })
    expect(back.notes).toHaveLength(3)
  })

  it('runs an import job with read and note progress and returns the new state', async () => {
    const messages = []
    await handleApkgMessage(
      { id: 9, type: 'import', payload: { bytes: sample, fc: normalizeFc({}), opts: { mode: 'ignore', preserveScheduling: true, now: NOW, appCfg: {} } } },
      m => messages.push(m),
      { wasmBinary },
    )
    const progress = messages.filter(m => m.type === 'progress').map(m => m.progress)
    expect(progress[0]).toMatchObject({ phase: 'read', pct: 5 })
    expect(progress.some(p => p.phase === 'notes' && p.total === 3)).toBe(true)
    expect(progress[progress.length - 1]).toMatchObject({ phase: 'done', pct: 100 })
    expect(isSorted(progress.map(p => p.pct))).toBe(true)
    const done = messages.find(m => m.type === 'done')
    expect(done.result.report.notesAdded).toBe(3)
    expect(done.result.fc.notes).toHaveLength(3)
    expect(done.result.fc.cards).toHaveLength(4)
  })

  it('imports a desktop package given as base64 inside the job and shows decode progress', async () => {
    const messages = []
    await handleApkgMessage(
      { id: 11, type: 'import', payload: { base64: bytesToBase64(sample), fc: normalizeFc({}), opts: { mode: 'ignore', preserveScheduling: true, now: NOW, appCfg: {} } } },
      m => messages.push(m),
      { wasmBinary },
    )
    const progress = messages.filter(m => m.type === 'progress').map(m => m.progress)
    expect(progress[0]).toMatchObject({ phase: 'decode', pct: 0 })
    expect(progress.some(p => p.phase === 'decode')).toBe(true)
    expect(progress[progress.length - 1]).toMatchObject({ phase: 'done', pct: 100 })
    expect(isSorted(progress.map(p => p.pct))).toBe(true)
    const done = messages.find(m => m.type === 'done')
    expect(done.result.report.notesAdded).toBe(3)
    expect(done.result.fc.cards).toHaveLength(4)
  })

  it('exports base64 for the desktop save dialog and reports the encode phase', async () => {
    const parsed = await readApkg(sample, { wasmBinary })
    const { fc } = importApkg(normalizeFc({}), parsed, { now: new Date(NOW) })
    const messages = []
    let transferred = []
    await handleApkgMessage(
      { id: 12, type: 'export', payload: { fc, output: 'base64', opts: { includeScheduling: true, includeMedia: true, deckIds: null, now: NOW } } },
      (m, tr) => { messages.push(m); if (tr) transferred = transferred.concat(tr) },
      { wasmBinary },
    )
    const progress = messages.filter(m => m.type === 'progress').map(m => m.progress)
    expect(progress.some(p => p.phase === 'encode')).toBe(true)
    expect(progress[progress.length - 1]).toMatchObject({ phase: 'done', pct: 100 })
    expect(isSorted(progress.map(p => p.pct))).toBe(true)
    const done = messages.find(m => m.type === 'done')
    expect(done.result.bytes).toBeUndefined()
    expect(typeof done.result.base64).toBe('string')
    expect(transferred).toHaveLength(0)
    const back = await readApkg(base64ToBytes(done.result.base64), { wasmBinary })
    expect(back.notes).toHaveLength(3)
  })

  it('sends the error code back when the package is bad', async () => {
    const messages = []
    await handleApkgMessage(
      { id: 3, type: 'import', payload: { bytes: new Uint8Array([1, 2, 3]), fc: normalizeFc({}), opts: {} } },
      m => messages.push(m),
      { wasmBinary },
    )
    expect(messages.find(m => m.type === 'error')).toMatchObject({ id: 3, code: 'bad-zip' })
  })
})

describe('apkg worker client', () => {
  it('starts a module Worker, forwards progress and terminates it after done', async () => {
    const prev = globalThis.Worker
    const calls = []
    let last = null
    class FakeWorker {
      constructor(url, opts) { last = this; calls.push({ url: String(url), opts }) }
      postMessage(msg, transfer) { this.msg = msg; this.transfer = transfer }
      terminate() { this.terminated = true }
    }
    globalThis.Worker = FakeWorker
    try {
      const seen = []
      const promise = runApkgJob('export', { fc: { notes: [] }, opts: {} }, p => seen.push(p))
      const w = last
      expect(calls[0].opts).toEqual({ type: 'module' })
      expect(String(calls[0].url)).toContain('worker.js')
      w.onmessage({ data: { id: w.msg.id, type: 'progress', progress: { phase: 'notes', done: 1, total: 2, pct: 25 } } })
      w.onmessage({ data: { id: w.msg.id, type: 'done', result: { bytes: new Uint8Array([1]), stats: { notes: 1 } } } })
      const res = await promise
      expect(res.stats).toEqual({ notes: 1 })
      expect(seen).toEqual([{ phase: 'notes', done: 1, total: 2, pct: 25 }])
      expect(w.terminated).toBe(true)
      // Import bytes are moved to the worker, not copied.
      const promise2 = runApkgJob('import', { bytes: new Uint8Array([1, 2, 3]), fc: {}, opts: {} }, null)
      expect(last.transfer).toHaveLength(1)
      last.onmessage({ data: { id: last.msg.id, type: 'error', code: 'bad-zip', message: 'bad' } })
      await expect(promise2).rejects.toMatchObject({ code: 'bad-zip' })
    } finally {
      globalThis.Worker = prev
    }
  })
})
