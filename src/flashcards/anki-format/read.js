// Read an .apkg (zip of collection.anki2/anki21 + media) into a plain object.
// Uses sql.js (WASM) and fflate. Runs in the worker or directly in tests.
import initSqlJs from 'sql.js'
import { unzipSync, strFromU8 } from 'fflate'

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
  if (!sqlPromise) sqlPromise = initSqlJs({ locateFile: f => '/sql-wasm.wasm' })
  return sqlPromise
}

export function unzipApkg(bytes) {
  let files
  try { files = unzipSync(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)) }
  catch { throw new ApkgError('bad-zip', 'فایل بسته قابل باز کردن نیست.') }
  return files
}

export function pickCollection(files) {
  if (files['collection.anki21b']) throw new ApkgError('new-format', 'new')
  if (files['collection.anki21']) return 'collection.anki21'
  if (files['collection.anki2']) return 'collection.anki2'
  throw new ApkgError('no-collection', 'فایل collection.anki2 در بسته پیدا نشد.')
}

const nameOf = n => (n && typeof n == 'object' ? n.name : n)
const ordOf = (x, i) => (x && typeof x === 'object' && x.ord != null ? +x.ord : i)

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
  const mediaMap = files['media'] ? (() => { try { return JSON.parse(strFromU8(files['media'])) || {} } catch { return {} } })() : {}
  const mediaFiles = {}
  for (const [zipName, original] of Object.entries(mediaMap)) {
    const name = String(nameOf(original) || original || zipName)
    if (files[zipName]) mediaFiles[name] = files[zipName]
  }
  const SQL = await loadSql(wasmBinary)
  const db = new SQL.Database(files[dbName])
  try {
    const parsed = parseCollection(db)
    parsed.mediaFiles = mediaFiles
    parsed.mediaMap = mediaMap
    parsed.colVersion = dbName
    return parsed
  } finally { try { db.close() } catch {} }
}
