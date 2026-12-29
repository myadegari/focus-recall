// Adapters for initial test-content import/export. They validate a whole JSON
// document before writing anything, so a malformed file cannot leave a test
// bank half-imported.
import { normalizeEntity, validateEntity } from './model'
import { ieltsRepository } from './repository'

export function parseTestJson(text) {
  let parsed
  try { parsed = JSON.parse(String(text || '')) } catch (e) {
    return { ok: false, tests: [], errors: [`invalid JSON: ${e.message}`] }
  }
  const raw = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.tests) ? parsed.tests : [parsed]
  const tests = []
  const errors = []
  raw.forEach((value, index) => {
    const normalized = normalizeEntity('tests', value)
    const check = validateEntity('tests', normalized)
    if (check.ok) tests.push(normalized)
    else errors.push(`test ${index + 1}: ${check.errors.join('; ')}`)
  })
  return { ok: errors.length === 0 && tests.length > 0, tests, errors }
}

export async function importTestsFromJson(text, repository = ieltsRepository) {
  const parsed = parseTestJson(text)
  if (!parsed.ok) return { ok: false, imported: 0, errors: parsed.errors }
  for (const test of parsed.tests) {
    const result = await repository.put('tests', test.id, test)
    if (!result?.ok) return { ok: false, imported: 0, errors: [result?.error || 'Could not save the test'] }
  }
  return { ok: true, imported: parsed.tests.length, errors: [] }
}

export async function pickJsonText() {
  if (typeof window != 'undefined' && window.api?.openJson) {
    try { return await window.api.openJson() } catch { return '' }
  }
  if (typeof document == 'undefined') return ''
  return new Promise(resolve => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,application/json'
    input.onchange = () => {
      const file = input.files?.[0]
      if (!file) return resolve('')
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result || ''))
      reader.onerror = () => resolve('')
      reader.readAsText(file)
    }
    input.click()
  })
}

export const CONTENT_BUNDLE_KINDS = [
  'resources', 'tests', 'writingPrompts', 'speakingPrompts', 'recallPrompts', 'annotations',
]

export async function exportContentBundle(repository = ieltsRepository) {
  const bundle = {
    format: 'focus-recall-ielts-content',
    version: 1,
    exportedAt: new Date().toISOString(),
  }
  for (const kind of CONTENT_BUNDLE_KINDS) {
    const result = await repository.list(kind)
    if (!result?.ok) throw new Error(result?.error || `Could not read ${kind}`)
    bundle[kind] = (result.items || []).map(row => row.data).filter(Boolean)
  }
  return bundle
}

export function parseContentBundle(text) {
  let parsed
  try { parsed = JSON.parse(String(text || '')) } catch (e) {
    return { ok: false, kinds: {}, errors: [`invalid JSON: ${e.message}`] }
  }
  if (!parsed || parsed.format !== 'focus-recall-ielts-content' || parsed.version !== 1) {
    return { ok: false, kinds: {}, errors: ['unsupported content bundle'] }
  }
  const kinds = {}
  const errors = []
  for (const kind of CONTENT_BUNDLE_KINDS) {
    const rows = Array.isArray(parsed[kind]) ? parsed[kind] : []
    const cleaned = []
    rows.forEach((value, index) => {
      const normalized = normalizeEntity(kind, value)
      const check = validateEntity(kind, normalized)
      if (check.ok) cleaned.push(normalized)
      else errors.push(`${kind}[${index}]: ${check.errors.join('; ')}`)
    })
    kinds[kind] = cleaned
  }
  return { ok: errors.length === 0, kinds, errors }
}

export async function importContentBundle(text, repository = ieltsRepository) {
  const parsed = parseContentBundle(text)
  if (!parsed.ok) return { ok: false, imported: 0, errors: parsed.errors }
  let imported = 0
  for (const kind of CONTENT_BUNDLE_KINDS) {
    for (const value of parsed.kinds[kind]) {
      const result = await repository.put(kind, value.id, value)
      if (!result?.ok) return { ok: false, imported, errors: [result?.error || `Could not save ${kind}`] }
      imported += 1
    }
  }
  return { ok: true, imported, errors: [] }
}

export async function saveTextFile(name, text) {
  if (typeof window != 'undefined' && window.api?.saveJson) {
    return window.api.saveJson(name, text)
  }
  if (typeof document == 'undefined') return ''
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return name
}
