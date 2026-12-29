import { describe, it, expect } from 'vitest'
import { normalizeEntity } from '../ielts/model.js'
import {
  applySyncData, buildSyncFile, collectSyncData, parseSyncFile, syncSummary, SYNC_FORMAT, SYNC_VERSION,
} from './sync.js'

const resource = normalizeEntity('resources', { id: 'r1', type: 'text', title: 'Book', content: 'Words' })

function fakeRepository(seed = []) {
  const rows = new Map(seed.map(item => [item.id, item]))
  return {
    rows,
    async list(kind) {
      return { ok: true, items: kind === 'resources' ? [...rows.values()].map(data => ({ data })) : [] }
    },
    async put(kind, id, value) {
      rows.set(id, value)
      return { ok: true, kind, id }
    },
  }
}

describe('folder sync snapshots', () => {
  it('builds and parses a snapshot with a summary', () => {
    const file = buildSyncFile({
      payload: { v: 4, tasks: [] },
      ielts: { resources: [resource] },
      createdAt: '2026-12-29T10:00:00.000Z',
    })
    expect(file).toMatchObject({ format: SYNC_FORMAT, version: SYNC_VERSION })
    const parsed = parseSyncFile(JSON.stringify(file))
    expect(parsed.ok).toBe(true)
    expect(parsed.summary).toMatchObject({ createdAt: '2026-12-29T10:00:00.000Z', entities: 1, counts: { resources: 1 } })
    expect(parsed.snapshot.payload).toMatchObject({ v: 4 })
  })

  it('rejects foreign or malformed snapshots', () => {
    expect(parseSyncFile('not json').ok).toBe(false)
    expect(parseSyncFile(JSON.stringify({ format: 'other', version: 1, payload: {} })).ok).toBe(false)
    expect(parseSyncFile(JSON.stringify({ format: SYNC_FORMAT, version: 99, payload: {} })).ok).toBe(false)
    expect(parseSyncFile(JSON.stringify({ format: SYNC_FORMAT, version: 1 })).ok).toBe(false)
  })

  it('collects every entity kind and applies the snapshot', async () => {
    const source = fakeRepository([resource])
    const ielts = await collectSyncData(source)
    expect(ielts.resources).toEqual([resource])
    expect(Object.keys(ielts).length).toBeGreaterThan(10)

    const target = fakeRepository()
    const imported = await applySyncData({ ielts: { resources: [resource] } }, target)
    expect(imported).toBe(1)
    expect(target.rows.get('r1')).toMatchObject({ title: 'Book' })
  })

  it('keeps local entities that are missing from the snapshot', () => {
    expect(syncSummary({ ielts: { resources: [] } }).entities).toBe(0)
  })

  it('surfaces invalid entities instead of writing them', async () => {
    const target = fakeRepository()
    await expect(applySyncData({ ielts: { resources: [{ id: 'bad', type: 'text', title: '' }] } }, target)).rejects.toThrow('resources')
  })

  it('does not rewrite a finished attempt during a pull', async () => {
    const attempt = { id: 'a1', testId: 't1', mode: 'mock', status: 'finished', band: 7 }
    const written = []
    const repository = {
      async get(kind, id) {
        return kind === 'attempts' && id === 'a1' ? { ok: true, data: attempt } : { ok: true, data: null }
      },
      async put(kind, id) {
        written.push([kind, id])
        return { ok: true }
      },
    }
    const imported = await applySyncData({ ielts: { attempts: [attempt] } }, repository)
    expect(imported).toBe(0)
    expect(written).toEqual([])
  })
})
