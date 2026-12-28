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
