// Note, deck and note-type edits on a cloned flashcard state.
import {
  normalizeFc, newGuid, fieldsOf, fieldsObject, noteTypeOf, syncNoteCards,
  deckName,
} from './model.js'

export function ensureDeck(fc, name, opts = {}) {
  const clean = String(name || 'Default').split('::').map(s => s.trim()).filter(Boolean).join('::') || 'Default'
  const existing = fc.decks.find(d => d.name === clean)
  if (existing) return existing
  const parts = clean.split('::')
  for (let i = 1; i <= parts.length; i++) {
    const p = parts.slice(0, i).join('::')
    if (!fc.decks.some(d => d.name === p)) {
      const id = opts.idGen ? opts.idGen() : Date.now() + fc.decks.length + 1
      fc.decks.push({ id, name: p, cfg: { newPerDay: null, revPerDay: null }, ankiExtra: null, groupId: null })
    }
  }
  return fc.decks.find(d => d.name === clean)
}

export function createDeck(fc, name, opts = {}) {
  const next = opts.clone === false ? fc : structuredClone(fc)
  const d = ensureDeck(next, name, opts)
  return d
}

export function deleteDeck(fc, deckId) {
  if (!deckId) return
  const id = String(deckId)
  fc.cards = fc.cards.filter(c => String(c.deckId) !== id)
  fc.decks = fc.decks.filter(d => String(d.id) !== id)
  const used = new Set(fc.cards.map(c => c.noteId))
  fc.notes = fc.notes.filter(n => used.has(n.id))
  // Today's counts of a deleted deck must not stick to a deck that later reuses the id.
  if (fc.dayLog?.byDeck) for (const k of Object.keys(fc.dayLog.byDeck)) if (String(k) === id) delete fc.dayLog.byDeck[k]
  // The app always needs one deck to add notes to.
  if (!fc.decks.length) fc.decks.push({ id: 1, name: 'Default', cfg: { newPerDay: null, revPerDay: null }, ankiExtra: null, groupId: null })
}

function nextGroupId(fc) {
  let id = Date.now()
  while ((fc.deckGroups || []).some(g => String(g.id) === String(id))) id += 1
  return id
}

// A named group in the deck list. Decks point to their group, so one deck is
// never in two groups.
export function createGroup(fc, name, opts = {}) {
  if (!Array.isArray(fc.deckGroups)) fc.deckGroups = []
  const clean = String(name ?? '').trim() || 'Group'
  const id = opts.idGen ? opts.idGen() : nextGroupId(fc)
  const group = { id, name: clean, collapsed: false }
  fc.deckGroups.push(group)
  return group
}

export function updateGroup(fc, groupId, patch = {}) {
  const group = (fc.deckGroups || []).find(g => String(g.id) === String(groupId))
  if (!group) return null
  if (patch.name != null) {
    const clean = String(patch.name).trim()
    if (clean) group.name = clean
  }
  if ('collapsed' in patch) group.collapsed = !!patch.collapsed
  if (Array.isArray(patch.deckIds)) {
    const wanted = new Set(patch.deckIds.map(String))
    for (const d of fc.decks) {
      const key = String(d.id)
      if (wanted.has(key)) d.groupId = group.id
      else if (String(d.groupId) === String(group.id)) d.groupId = null
    }
  }
  return group
}

export function deleteGroup(fc, groupId) {
  const groups = fc.deckGroups || []
  const group = groups.find(g => String(g.id) === String(groupId))
  if (!group) return
  fc.deckGroups = groups.filter(g => String(g.id) !== String(groupId))
  for (const d of fc.decks) if (String(d.groupId) === String(groupId)) d.groupId = null
}

export function setDeckCaps(fc, deckId, caps) {
  const d = fc.decks.find(x => x.id == deckId)
  if (!d) return
  const cap = v => (v === '' || v == null || !Number.isFinite(+v) || +v < 0 ? null : Math.min(9999, Math.round(+v)))
  d.cfg = { ...d.cfg, newPerDay: cap(caps.newPerDay), revPerDay: cap(caps.revPerDay) }
}

// A deck that still exists, else the first deck of the state.
const deckIdOf = (fc, deckId) => fc.decks.find(d => d.id == deckId)?.id ?? fc.decks[0]?.id ?? 1

export function createNote(fc, { noteTypeId, deckId = 1, fields = [], tags = [] }, opts = {}) {
  const nt = fc.noteTypes.find(t => t.id == noteTypeId) || fc.noteTypes[0]
  const names = fieldsOf(nt)
  const arr = names.map((n, i) => String(Array.isArray(fields) ? (fields[i] ?? '') : (fields?.[n] ?? '')))
  const note = {
    id: opts.newId ? opts.newId() : Date.now() + fc.notes.length + 1,
    guid: opts.guid || newGuid(opts.rng),
    noteTypeId: nt.id, deckId: deckIdOf(fc, deckId),
    fields: arr, tags: (Array.isArray(tags) ? tags : String(tags || '').split(/\s+/)).map(t => t.trim()).filter(Boolean),
    mod: Math.floor((opts.now ? new Date(opts.now).getTime() : Date.now()) / 1000),
  }
  fc.notes.push(note)
  syncNoteCards(fc, note, opts)
  return note
}

export function updateNote(fc, noteId, { noteTypeId, deckId, fields, tags }, opts = {}) {
  const note = fc.notes.find(n => n.id == noteId)
  if (!note) return null
  const oldNt = noteTypeOf(fc, note)
  const nt = fc.noteTypes.find(t => t.id == (noteTypeId ?? note.noteTypeId)) || oldNt
  if (nt && oldNt && nt.id !== oldNt.id) {
    const old = fieldsObject(oldNt, note)
    const names = fieldsOf(nt)
    note.fields = names.map(n => old[n] ?? '')
    note.noteTypeId = nt.id
    fc.cards = fc.cards.filter(c => c.noteId != note.id)
  } else if (Array.isArray(fields)) {
    const names = fieldsOf(nt)
    note.fields = names.map((n, i) => String(fields[i] ?? ''))
  }
  if (deckId != null) {
    note.deckId = deckIdOf(fc, deckId)
    for (const c of fc.cards) if (c.noteId == note.id) c.deckId = note.deckId
  }
  if (tags != null) note.tags = (Array.isArray(tags) ? tags : String(tags).split(/\s+/)).map(t => t.trim()).filter(Boolean)
  note.mod = Math.floor((opts.now ? new Date(opts.now).getTime() : Date.now()) / 1000)
  syncNoteCards(fc, note, opts)
  return note
}

export function deleteNote(fc, noteId) {
  fc.notes = fc.notes.filter(n => n.id != noteId)
  fc.cards = fc.cards.filter(c => c.noteId != noteId)
}

export function deckFullName(fc, id) { return deckName(fc, id) }

export function addNoteType(fc, nt, opts = {}) {
  const next = opts.clone === false ? fc : fc
  next.noteTypes.push(nt)
  return nt
}

export function normalizeState(fc) { return normalizeFc(fc) }
