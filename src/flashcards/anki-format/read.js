// Read an .apkg (zip of collection.anki2/anki21 + media) into a plain object.
// Uses sql.js (WASM) and fflate. Runs in the worker or directly in tests.
import initSqlJs from 'sql.js'
import { unzipSync, strFromU8 } from 'fflate'
import { decompress as zstdDecompress } from 'fzstd'

export class ApkgError extends Error {
  constructor(code, message) { super(message); this.code = code; this.name = 'ApkgError' }
}

let sqlPromise = null
let sqlKey = ''
export function loadSql(wasmBinary) {
  if (wasmBinary) {
    if (!sqlPromise || sqlKey !== 'bin') { sqlKey = 'bin'; sqlPromise = initSqlJs({ wasmBinary }) }
    return sqlPromise
  }
  if (!sqlPromise) sqlPromise = initSqlJs({ locateFile: () => '/sql-wasm.wasm' })
  return sqlPromise
}

export function unzipApkg(bytes) {
  let files
  try { files = unzipSync(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)) }
  catch { throw new ApkgError('bad-zip', 'فایل بسته قابل باز کردن نیست.') }
  return files
}

export function pickCollection(files) {
  if (files['collection.anki21b']) return 'collection.anki21b'
  if (files['collection.anki21']) return 'collection.anki21'
  if (files['collection.anki2']) return 'collection.anki2'
  throw new ApkgError('no-collection', 'فایل collection.anki2 در بسته پیدا نشد.')
}

// Minimal protobuf reading for Anki's package metadata and media list. Only
// length-delimited/varint fields are needed; no full schema or dependency.
function varint(buf, pos) {
  let value = 0, shift = 0
  while (pos < buf.length) {
    const byte = buf[pos++]
    value += (byte & 0x7f) * 2 ** shift
    if (!(byte & 0x80)) return [value, pos]
    shift += 7
    if (shift > 63) throw new ApkgError('bad-package', 'invalid protobuf')
  }
  throw new ApkgError('bad-package', 'truncated protobuf')
}
function fieldsOf(buf) {
  const out = []
  let pos = 0
  while (pos < buf.length) {
    const [tag, afterTag] = varint(buf, pos)
    pos = afterTag
    const number = Math.floor(tag / 8), wire = tag & 7
    if (wire === 0) { const [value, after] = varint(buf, pos); out.push({ number, wire, value }); pos = after }
    else if (wire === 1) { out.push({ number, wire, value: buf.slice(pos, pos + 8) }); pos += 8 }
    else if (wire === 2) {
      const [len, afterLen] = varint(buf, pos)
      out.push({ number, wire, value: buf.slice(afterLen, afterLen + len) }); pos = afterLen + len
    } else if (wire === 5) { out.push({ number, wire, value: buf.slice(pos, pos + 4) }); pos += 4 }
    else throw new ApkgError('bad-package', 'unsupported protobuf field')
  }
  return out
}
// PackageMetadata { version: enum (1) } — 1/2 are legacy, 3 is the zstd format.
function packageVersion(meta) {
  if (!meta) return 0
  for (const f of fieldsOf(meta)) if (f.number === 1 && f.wire === 0) return f.value
  return 0
}
// MediaEntries { repeated MediaEntry entries = 1 }; MediaEntry { name = 1, size = 2, sha1 = 3 }.
function mediaEntryNames(buf) {
  const names = []
  for (const entry of fieldsOf(buf)) {
    if (entry.number !== 1 || entry.wire !== 2) continue
    let name = ''
    for (const f of fieldsOf(entry.value)) if (f.number === 1 && f.wire === 2) {
      try { name = new TextDecoder().decode(f.value) } catch { name = '' }
    }
    names.push(name)
  }
  return names
}

const nameOf = n => (n && typeof n == 'object' ? n.name : n)

export function parseCollection(db) {
  const all = q => { const r = db.exec(q); return r.length ? r[0].values : [] }
  const cols = all("select * from pragma_table_info('col')").map(r => r[1])
  const colRow = all('select * from col limit 1')[0] || []
  const col = Object.fromEntries(cols.map((n, i) => [n, colRow[i]]))
  const parseJson = (s, fb) => { try { return s ? JSON.parse(s) : fb } catch { return fb } }
  const notesCols = all("select * from pragma_table_info('notes')").map(r => r[1])
  const cardsCols = all("select * from pragma_table_info('cards')").map(r => r[1])
  const revlogCols = all("select * from pragma_table_info('revlog')").map(r => r[1])
  const rows = (table, cols2) => all(`select * from ${table}`).map(vals => Object.fromEntries(cols2.map((n, i) => [n, vals[i]])))
  return {
    col: {
      id: col.id, crt: col.crt, mod: col.mod, scm: col.scm, ver: col.ver, dty: col.dty, usn: col.usn, ls: col.ls,
      conf: parseJson(col.conf, {}), models: parseJson(col.models, {}),
      decks: parseJson(col.decks, {}), dconf: parseJson(col.dconf, {}), tags: parseJson(col.tags, {}),
    },
    notes: rows('notes', notesCols),
    cards: rows('cards', cardsCols),
    revlog: rows('revlog', revlogCols).length ? rows('revlog', revlogCols) : [],
    media: {},
  }
}

// Full .apkg read: returns { col, notes, cards, revlog, mediaFiles, mediaMap }.
// `mediaFiles` maps the original file name to its bytes; `mediaMap` is what the
// package's media JSON said ({ zipName: originalName }).
export async function readApkg(bytes, { wasmBinary } = {}) {
  const files = unzipApkg(bytes)
  const dbName = pickCollection(files)
  const version = packageVersion(files['meta'])
  const latest = dbName === 'collection.anki21b' || version === 3
  const unz = data => { try { return latest ? zstdDecompress(data) : data } catch { throw new ApkgError('bad-package', 'cannot decompress package') } }
  const mediaMap = files['media'] ? (() => {
    try { return latest ? mediaEntryNames(unz(files['media'])) : (JSON.parse(strFromU8(files['media'])) || {}) } catch { return {} }
  })() : {}
  const mediaFiles = {}
  if (Array.isArray(mediaMap)) {
    for (let index = 0; index < mediaMap.length; index++) {
      const name = String(mediaMap[index] || '')
      if (name && files[String(index)]) mediaFiles[name] = unz(files[String(index)])
    }
  } else {
    for (const [zipName, original] of Object.entries(mediaMap)) {
      const name = String(nameOf(original) || original || zipName)
      if (files[zipName]) mediaFiles[name] = latest ? unz(files[zipName]) : files[zipName]
    }
  }
  const SQL = await loadSql(wasmBinary)
  const dbBytes = unz(files[dbName])
  const db = new SQL.Database(dbBytes)
  try {
    const parsed = parseCollection(db)
    parsed.mediaFiles = mediaFiles
    parsed.mediaMap = mediaMap
    parsed.colVersion = dbName
    return parsed
  } finally { try { db.close() } catch {} }
}
