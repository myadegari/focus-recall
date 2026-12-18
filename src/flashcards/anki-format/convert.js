// Convert a parsed Anki collection into the internal flashcard model.
// Pure: the store clones S.fc, calls this, and commits once (rollback = no commit).
import { normalizeFc, newGuid, nextFreeId, newFlashcardFields } from '../store/model.js'
import { localDateOf } from '../../lib/scheduler/index.js'

const FIELD_SEP = '\x1f'

function convertNoteType(m) {
  const flds = (m.flds || []).slice().sort((a, b) => (a.ord ?? 0) - (b.ord ?? 0))
  const tmpls = (m.tmpls || []).slice().sort((a, b) => (a.ord ?? 0) - (b.ord ?? 0))
  return {
    id: +m.id, name: m.name || 'Note type', type: +m.type === 1 ? 'cloze' : 'standard',
    fields: flds.map((f, i) => ({ name: f.name, ord: i, ankiExtra: f })),
    templates: tmpls.map((t, i) => ({
      name: t.name || `Card ${i + 1}`, ord: i, qfmt: t.qfmt || '', afmt: t.afmt || '', ankiExtra: t,
    })),
    css: m.css || '', sortField: +m.sortf || 0,
    ankiExtra: { ...m, flds: undefined, tmpls: undefined, css: undefined, name: undefined, sortf: undefined },
  }
}

function convertDeck(d, dconf) {
  const conf = dconf[d.conf] || dconf['1'] || {}
  return {
    id: +d.id, name: d.name || 'Default',
    cfg: { newPerDay: conf?.new?.perDay ?? null, revPerDay: conf?.rev?.perDay ?? null },
    ankiExtra: { ...d },
  }
}

export function convertNoteTypeMap(fc, models) {
  const map = new Map()
  for (const m of Object.values(models || {})) {
    const nt = convertNoteType(m)
    const ex = fc.noteTypes.find(t => t.id == nt.id)
    if (ex) { map.set(+m.id, ex); continue }
    fc.noteTypes.push(nt)
    map.set(+m.id, nt)
  }
  return map
}

export function convertDeckMap(fc, decks, dconf) {
  const map = new Map()
  // Default first, then the rest, so the deck list keeps Anki's order.
  for (const d of Object.values(decks || {})) {
    const cd = convertDeck(d, dconf)
    const ex = fc.decks.find(x => x.id == cd.id)
    if (ex) { map.set(cd.id, ex); continue }
    if (!fc.decks.length && cd.id == 1) { fc.decks.push(cd); map.set(cd.id, cd); continue }
    fc.decks.push(cd)
    map.set(cd.id, cd)
  }
  return map
}

export function convertExtra(col) {
  const { conf, dconf, tags, models, decks, ...rest } = col || {}
  return { conf, dconf, tags, col: rest }
}

export const splitTags = s => String(s || '').split(/\s+/).map(t => t.trim()).filter(Boolean)
export const ankiTagsString = tags => ' ' + (tags || []).join(' ') + ' '

// Placeholder for the main importer appended below.
export { convertNoteType, convertDeck, FIELD_SEP, localDateOf, normalizeFc, newGuid, nextFreeId, newFlashcardFields }
