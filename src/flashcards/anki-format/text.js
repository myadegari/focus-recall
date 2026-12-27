// Plain text (tab or comma separated) import and export, one line per note.
// Follows Anki's text format: `#separator:`, `#html:`, `#notetype column:`,
// `#deck column:`, `#tags column:`, `#columns:` metadata lines, then rows with
// the note type, deck, fields and tags. Old files with a header row still work.
import { normalizeFc, fieldsOf, deckChildrenIds, deckName } from '../store/model.js'
import { createNote, ensureDeck, updateNote } from '../store/ops.js'

const SEPARATORS = { tab: '\t', comma: ',', semicolon: ';', space: ' ', pipe: '|', colon: ':' }
export const sepChar = sep => SEPARATORS[String(sep || '').toLowerCase()] || sep || '\t'
const sepName = sep => Object.keys(SEPARATORS).find(k => SEPARATORS[k] === sep) || sep

// A small CSV reader: quoted cells may hold separators, newlines and "" escapes.
function parseRows(src, sep, maxRows = 20000) {
  const rows = []
  let cell = '', row = [], quoted = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') quoted = false
      else cell += ch
      continue
    }
    if (ch === '"' && cell === '') quoted = true
    else if (ch === sep) { row.push(cell); cell = '' }
    else if (ch === '\n') {
      row.push(cell); cell = ''
      if (row.some(c => c.trim() !== '')) rows.push(row)
      row = []
      if (rows.length >= maxRows) break
    } else cell += ch
  }
  if (cell !== '' || row.length) { row.push(cell); if (row.some(c => c.trim() !== '')) rows.push(row) }
  return rows
}

// Read Anki's leading `#key:value` metadata lines, then the data rows.
export function parseText(text, { separator = 'tab', hasHeader = true, maxRows = 20000 } = {}) {
  const src = String(text || '').replace(/\r\n?/g, '\n')
  const lines = src.split('\n')
  const meta = {}
  let li = 0
  for (; li < lines.length; li++) {
    const line = lines[li]
    if (!line.startsWith('#')) break
    const m = /^#\s*([^:]+?)\s*:\s*(.*)$/.exec(line)
    if (!m) continue
    const key = m[1].trim().toLowerCase()
    const val = m[2]
    if (key === 'separator') meta.separator = val.trim()
    else if (key === 'html') meta.html = /^true$/i.test(val.trim())
    else if (key === 'notetype column') meta.notetypeColumn = parseInt(val, 10)
    else if (key === 'deck column') meta.deckColumn = parseInt(val, 10)
    else if (key === 'tags column') meta.tagsColumn = parseInt(val, 10)
    else if (key === 'guid column') meta.guidColumn = parseInt(val, 10)
    else if (key === 'columns') meta.columnsRaw = val
    else if (key === 'notetype') meta.notetype = val.trim()
    else if (key === 'deck') meta.deck = val.trim()
    else if (key === 'tags') meta.tags = val.trim()
  }
  const hasMeta = Object.keys(meta).length > 0
  const sep = sepChar(meta.separator || separator)
  if (meta.columnsRaw != null) {
    meta.columns = meta.columnsRaw.split(sep === ' ' ? /\s+/ : sep).map(s => s.trim()).filter(Boolean)
  }
  const rows = parseRows(lines.slice(li).join('\n'), sep, maxRows)
  if (!rows.length) return { header: null, rows: [], meta: hasMeta ? meta : null }
  if (hasMeta) return { header: null, rows, meta }
  if (!hasHeader) return { header: null, rows, meta: null }
  return { header: rows[0].map(h => h.trim()), rows: rows.slice(1), meta: null }
}

// Map each column to a field (by header name), tags or the deck name.
export function columnMap(header, fieldNames) {
  if (!header) return fieldNames.map((_, i) => ({ kind: 'field', index: i }))
  return header.map(h => {
    const lower = h.toLowerCase()
    if (lower === 'tags' || lower === 'tag') return { kind: 'tags' }
    if (lower === 'deck') return { kind: 'deck' }
    if (lower === 'guid') return { kind: 'guid' }
    if (lower === 'notetype' || lower === 'note type') return { kind: 'notetype' }
    const i = fieldNames.findIndex(n => n.toLowerCase() === lower)
    if (i >= 0) return { kind: 'field', index: i }
    return { kind: 'ignore' }
  })
}

const DEFAULT_CSS = '.card {\n    font-family: arial;\n    font-size: 20px;\n    line-height: 1.5;\n    text-align: center;\n    color: black;\n    background-color: white;\n}\n'

export function importText(fc0, text, opts = {}) {
  const {
    separator = 'tab', hasHeader = true, deckId = 1, noteTypeId = null, mode = 'ignore',
    now = new Date(), rng = Math.random, newId = null, sourceName = '',
  } = opts
  const fc = normalizeFc(structuredClone(fc0 || {}))
  const defaultNt = fc.noteTypes.find(t => t.id == noteTypeId) || fc.noteTypes[0]
  if (!defaultNt) throw new Error('no note type')
  const { header, rows, meta } = parseText(text, { separator, hasHeader })
  const report = { rows: rows.length, added: 0, updated: 0, skipped: 0, warnings: [], noteTypesCreated: 0, decksCreated: 0 }
  let nextDeckId = Math.max(0, ...fc.decks.map(d => +d.id || 0)) + 1
  let nextNtId = Math.max(1000000000, ...fc.noteTypes.map(t => +t.id || 0)) + 1
  const idGen = () => nextDeckId++
  const deckByName = name => {
    const clean = String(name || '').trim() || 'Default'
    const found = fc.decks.find(d => d.name === clean)
    if (found) return found
    report.decksCreated++
    return ensureDeck(fc, clean, { idGen })
  }
  const ntByName = name => {
    const clean = String(name || '').trim()
    if (!clean) return defaultNt
    const found = fc.noteTypes.find(t => String(t.name || '').toLowerCase() === clean.toLowerCase())
    if (found) return found
    // Anki creates a new note type when the name is unknown.
    const fieldNames = meta?.columns?.length ? meta.columns.slice() : null
    const count = fieldNames ? fieldNames.length : Math.max(1, fieldCols.length)
    const names = fieldNames || Array.from({ length: count }, (_, i) => `Field ${i + 1}`)
    const nt = {
      id: nextNtId++, name: clean, type: 'standard',
      fields: names.map((n, i) => ({ name: n, ord: i })),
      templates: [{
        name: 'Card 1', ord: 0, qfmt: `{{${names[0]}}}`,
        afmt: names[1] ? `{{FrontSide}}\n\n<hr id=answer>\n\n{{${names[1]}}}` : '{{FrontSide}}',
      }],
      css: DEFAULT_CSS, sortField: 0,
    }
    fc.noteTypes.push(nt)
    report.noteTypesCreated++
    return nt
  }

  // Column layout: 1-based metadata columns (notetype, deck, tags, guid) are
  // skipped; the other columns hold the fields in order.
  const metaCols = new Set([meta?.notetypeColumn, meta?.deckColumn, meta?.tagsColumn, meta?.guidColumn].filter(n => Number.isFinite(n) && n > 0))
  const width = Math.max(0, ...rows.map(r => r.length), header ? header.length : 0)
  const fieldCols = []
  for (let c = 1; c <= width; c++) if (!metaCols.has(c)) fieldCols.push(c)
  const cellOf = (row, col) => String(row[col - 1] ?? '').trim()
  const oldMap = meta ? null : columnMap(header, fieldsOf(defaultNt))
  const sigOf = (typeId, fields) => `${typeId}\x1f${(fields || []).join('\x1e')}`
  const byGuid = new Map(), bySig = new Map()
  for (const n of fc.notes || []) {
    if (n.guid) byGuid.set(n.guid, n)
    const sig = sigOf(n.noteTypeId, n.fields)
    if (!bySig.has(sig)) bySig.set(sig, n)
  }

  for (const row of rows) {
    let nt = defaultNt
    let deck = fc.decks.find(d => d.id == deckId) || fc.decks[0]
    let tags = []
    let guid = ''
    const fields = []
    let filled = false

    if (meta) {
      if (meta.notetypeColumn) nt = ntByName(cellOf(row, meta.notetypeColumn))
      else if (meta.notetype) nt = ntByName(meta.notetype)
      if (meta.deckColumn) deck = deckByName(cellOf(row, meta.deckColumn))
      else if (meta.deck) deck = deckByName(meta.deck)
      if (meta.guidColumn) guid = cellOf(row, meta.guidColumn)
      const tagText = [meta.tags || '', meta.tagsColumn ? cellOf(row, meta.tagsColumn) : ''].join(' ')
      tags = tagText.split(/[\s,]+/).filter(Boolean)
      const names = fieldsOf(nt)
      const out = names.map(() => '')
      fieldCols.forEach((col, k) => {
        const value = cellOf(row, col)
        if (!value) return
        const colName = meta.columns?.[k]
        const idx = colName ? names.findIndex(n => n.toLowerCase() === colName.toLowerCase()) : k
        if (idx >= 0 && idx < out.length) { out[idx] = value; filled = true }
      })
      fields.push(...out)
    } else {
      const names = fieldsOf(nt)
      const out = names.map(() => '')
      oldMap.forEach((col, i) => {
        const value = cellOf(row, i + 1)
        if (!value) return
        if (col.kind === 'field') { out[col.index] = value; filled = true }
        else if (col.kind === 'tags') tags = value.split(/[\s,]+/).filter(Boolean)
        else if (col.kind === 'deck') deck = deckByName(value)
        else if (col.kind === 'guid') guid = value
        else if (col.kind === 'notetype') nt = ntByName(value)
      })
      fields.push(...out)
    }

    // A note needs at least one field, otherwise Anki makes no card for it.
    if (!filled) { report.skipped++; continue }
    const sig = sigOf(nt.id, fields)
    const existing = guid ? byGuid.get(guid) : bySig.get(sig)
    if (existing && mode === 'ignore') { report.skipped++; continue }
    if (existing && mode === 'update') {
      updateNote(fc, existing.id, { noteTypeId: nt.id, deckId: deck.id, fields, tags }, { now })
      report.updated++
      bySig.set(sig, existing)
      continue
    }
    const note = createNote(fc, { noteTypeId: nt.id, deckId: deck.id, fields, tags }, {
      now, rng, newId: newId ? () => newId() : undefined,
    })
    if (note.guid) byGuid.set(note.guid, note)
    bySig.set(sig, note)
    report.added++
  }
  if (!report.added && report.rows) report.warnings.push({ code: 'noRows', detail: sourceName })
  return { fc, report }
}

// Anki's text export: metadata lines, then one line per note with the note
// type, deck, fields and tags. Mixed note types use the union of field names
// and a `#columns:` line so Anki maps them by name.
export function exportText(fc, opts = {}) {
  const { separator = 'tab', deckIds = null, includeTags = true, includeDeck = true, includeHeader = true, includeNotetype = true } = opts
  const sep = sepChar(separator)
  const ids = deckIds && deckIds.length ? new Set(deckIds.flatMap(id => deckChildrenIds(fc, id))) : null
  const cards = (fc.cards || []).filter(c => !ids || ids.has(c.deckId))
  const noteIds = new Set(cards.map(c => c.noteId))
  const notes = (fc.notes || []).filter(n => noteIds.has(n.id))
  const usedTypes = []
  for (const n of notes) {
    const nt = (fc.noteTypes || []).find(t => t.id == n.noteTypeId)
    if (nt && !usedTypes.some(t => t.id == nt.id)) usedTypes.push(nt)
  }
  const mixed = usedTypes.length > 1
  let columns
  if (mixed) {
    columns = []
    for (const nt of usedTypes) {
      for (const f of fieldsOf(nt)) if (!columns.some(c => c.toLowerCase() === f.toLowerCase())) columns.push(f)
    }
  } else columns = usedTypes[0] ? fieldsOf(usedTypes[0]) : []
  const colCount = (includeNotetype ? 1 : 0) + (includeDeck ? 1 : 0) + columns.length + (includeTags ? 1 : 0)
  const quote = v => {
    const s = String(v ?? '')
    return s.includes(sep) || s.includes('"') || /[\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const lines = []
  if (includeHeader) {
    lines.push(`#separator:${sepName(sep)}`)
    lines.push('#html:true')
    if (includeNotetype) lines.push('#notetype column:1')
    if (includeDeck) lines.push(`#deck column:${(includeNotetype ? 1 : 0) + 1}`)
    if (mixed) lines.push(`#columns:${columns.join(sep)}`)
    if (includeTags) lines.push(`#tags column:${colCount}`)
  }
  for (const note of notes) {
    const nt = (fc.noteTypes || []).find(t => t.id == note.noteTypeId)
    const names = nt ? fieldsOf(nt) : []
    const byName = new Map(names.map((n, i) => [n.toLowerCase(), String(note.fields?.[i] ?? '')]))
    const cells = []
    if (includeNotetype) cells.push(nt?.name || 'Basic')
    if (includeDeck) cells.push(deckName(fc, note.deckId || 1))
    columns.forEach((c, i) => cells.push(mixed ? (byName.get(c.toLowerCase()) ?? '') : String(note.fields?.[i] ?? '')))
    if (includeTags) cells.push((note.tags || []).join(' '))
    lines.push(cells.map(quote).join(sep))
  }
  return { text: lines.join('\n'), count: notes.length, mixedNoteTypes: mixed }
}
