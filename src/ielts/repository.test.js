import { describe, it, expect, beforeEach, vi } from 'vitest'
import { ieltsRepository, base64ToBytes } from './repository.js'

beforeEach(() => localStorage.clear())

describe('IELTS repository (localStorage contract)', () => {
  it('crud, soft delete and restore entities', async () => {
    const value = { id: 't1', title: 'Reading test', sections: [] }
    expect(await ieltsRepository.put('tests', 't1', value)).toMatchObject({ ok: true })
    expect((await ieltsRepository.get('tests', 't1')).data).toEqual(value)
    expect((await ieltsRepository.list('tests')).items).toHaveLength(1)

    expect(await ieltsRepository.remove('tests', 't1')).toMatchObject({ ok: true, deleted: true })
    expect((await ieltsRepository.list('tests')).items).toHaveLength(0)
    expect((await ieltsRepository.list('tests', true)).items).toHaveLength(1)
    expect(await ieltsRepository.restore('tests', 't1')).toMatchObject({ ok: true, deleted: false })
    expect((await ieltsRepository.list('tests')).items).toHaveLength(1)
  })

  it('keeps finished attempts immutable', async () => {
    const started = { id: 'a1', testId: 't1', status: 'in_progress', answers: [] }
    const finished = { id: 'a1', testId: 't1', status: 'finished', answers: [] }
    expect(await ieltsRepository.put('attempts', 'a1', started)).toMatchObject({ ok: true })
    expect(await ieltsRepository.put('attempts', 'a1', finished)).toMatchObject({ ok: true })
    expect(await ieltsRepository.put('attempts', 'a1', finished)).toMatchObject({ ok: false })
  })

  it('imports, reads and deletes an asset', async () => {
    const bytes = new Uint8Array([0, 1, 2, 3, 250, 251, 252, 253, 254, 255])
    const saved = await ieltsRepository.assetImport({ id: 'clip1', name: 'clip.wav', mime: 'audio/wav', bytes })
    expect(saved).toMatchObject({ ok: true })
    expect(saved.asset.size).toBe(bytes.length)
    const read = await ieltsRepository.assetRead('clip1')
    expect(base64ToBytes(read.data)).toEqual(bytes)
    expect((await ieltsRepository.assetList()).items).toHaveLength(1)
    expect(await ieltsRepository.assetDelete('clip1')).toMatchObject({ ok: true })
    expect(await ieltsRepository.assetRead('clip1')).toMatchObject({ ok: false })
  })

  it('backs up and restores the IELTS store with assets', async () => {
    await ieltsRepository.put('tests', 't1', { id: 't1', title: 'Keep me' })
    await ieltsRepository.assetImport({ id: 'a1', name: 'sound.wav', mime: 'audio/wav', bytes: new Uint8Array([1, 2, 3]) })
    const backup = await ieltsRepository.backupAll('2026-12-28')
    expect(backup.ok).toBe(true)
    await ieltsRepository.remove('tests', 't1')
    await ieltsRepository.assetDelete('a1')
    expect((await ieltsRepository.list('tests')).items).toHaveLength(0)

    const restored = await ieltsRepository.restoreBackup(backup.path)
    expect(restored.ok).toBe(true)
    expect((await ieltsRepository.list('tests')).items).toHaveLength(1)
    expect(await ieltsRepository.assetRead('a1')).toMatchObject({ ok: true })
  })

  it('reports a storage write failure instead of throwing', async () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota') })
    try {
      const result = await ieltsRepository.put('tests', 't1', { id: 't1', title: 'Test' })
      expect(result).toMatchObject({ ok: false })
      expect(result.error).toContain('local storage')
    } finally {
      spy.mockRestore()
    }
  })
})
