// Small synthetic collection used as the .apkg test fixture.
import { normalizeFc } from './store/model.js'
import { createNote } from './store/ops.js'
import { buildApkg } from './anki-format/write.js'

export const SAMPLE_NOW = new Date('2026-12-18T10:00:00')

export function makeSampleFc(now = SAMPLE_NOW) {
  const fc = normalizeFc({})
  fc.decks.push({ id: 2, name: 'Sample Verbs', cfg: { newPerDay: null, revPerDay: null }, ankiExtra: null })
  fc.noteTypes.push({
    id: 1000000101, name: 'Sample Type', type: 'standard',
    fields: [{ name: 'Front', ord: 0 }, { name: 'Back', ord: 1 }, { name: 'Extra', ord: 2 }],
    templates: [
      { name: 'Card 1', ord: 0, qfmt: '{{Front}}', afmt: '{{FrontSide}}\n\n<hr id=answer>\n\n{{Back}}' },
      { name: 'Card 2', ord: 1, qfmt: '{{#Extra}}{{Extra}}{{/Extra}}', afmt: '{{Front}}' },
    ],
    css: '.card { color: red; }\n', sortField: 0,
  })
  const nt = fc.noteTypes.find(t => t.name === 'Sample Type')
  let id = 5000
  const opts = { now, newId: () => ++id }
  createNote(fc, { noteTypeId: nt.id, deckId: 2, fields: ['go', 'went', 'gone'], tags: ['verb'] }, opts)
  createNote(fc, { noteTypeId: nt.id, deckId: 2, fields: ['see', 'saw', ''], tags: [] }, opts)
  createNote(fc, { noteTypeId: nt.id, deckId: 1, fields: ['hello', 'world', ''], tags: [] }, opts)
  return fc
}

let cached = null
export async function makeSampleApkg(wasmBinary, now = SAMPLE_NOW) {
  if (cached && cached.wasm === wasmBinary) return cached
  const fc = makeSampleFc(now)
  const { bytes } = await buildApkg(fc, { wasmBinary, now, includeScheduling: true, includeMedia: true })
  cached = { wasm: wasmBinary, bytes, fc }
  return cached
}
