import { describe, it, expect } from 'vitest'
import { readingTest } from './fixtures/phase0.js'
import { parseTestJson, importTestsFromJson } from './importExport.js'

describe('Phase 4 test import', () => {
  it('parses a single test or a tests array', () => {
    expect(parseTestJson(JSON.stringify(readingTest))).toMatchObject({ ok: true })
    expect(parseTestJson(JSON.stringify({ tests: [readingTest] }))).toMatchObject({ ok: true, tests: [{ id: 'phase0-reading-test' }] })
  })

  it('rejects malformed or incomplete tests before writing anything', () => {
    expect(parseTestJson('{bad json')).toMatchObject({ ok: false })
    const invalid = parseTestJson(JSON.stringify({ ...readingTest, sections: [{ ...readingTest.sections[0], questions: [{ id: 'q', prompt: '' }] }] }))
    expect(invalid.ok).toBe(false)
    expect(invalid.errors.length).toBeGreaterThan(0)
  })

  it('writes all validated tests and reports a repository failure', async () => {
    const saved = []
    const repository = { put: async (kind, id, value) => { saved.push([kind, id, value]); return { ok: true } } }
    const result = await importTestsFromJson(JSON.stringify(readingTest), repository)
    expect(result).toMatchObject({ ok: true, imported: 1 })
    expect(saved).toHaveLength(1)
    expect(saved[0][0]).toBe('tests')

    const failing = await importTestsFromJson(JSON.stringify(readingTest), { put: async () => ({ ok: false, error: 'disk full' }) })
    expect(failing).toMatchObject({ ok: false, errors: ['disk full'] })
  })
})
