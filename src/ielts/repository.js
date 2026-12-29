// The one data access contract for IELTS content. The UI and importers never
// call invoke()/localStorage directly: they use this repository. In the desktop
// app it forwards to the Rust SQLite tables; in the browser preview and tests it
// keeps the same shapes in localStorage.
const LOCAL_KEY = 'focus-recall-ielts'

const isTauri = () => typeof window != 'undefined' && !!window.api?.ielts
const empty = () => ({ entities: {}, assets: {}, backups: {} })

function readLocal() {
  try {
    const raw = typeof localStorage == 'undefined' ? null : localStorage.getItem(LOCAL_KEY)
    if (!raw) return empty()
    const parsed = JSON.parse(raw)
    return {
      entities: parsed && typeof parsed.entities == 'object' ? parsed.entities : {},
      assets: parsed && typeof parsed.assets == 'object' ? parsed.assets : {},
      backups: parsed && typeof parsed.backups == 'object' ? parsed.backups : {},
    }
  } catch {
    return empty()
  }
}

function writeLocal(state) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

const STORAGE_ERROR = 'could not save: local storage is full or unavailable'

export function bytesToBase64(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return typeof btoa == 'function' ? btoa(binary) : Buffer.from(binary, 'binary').toString('base64')
}

export function base64ToBytes(text) {
  const binary = typeof atob == 'function' ? atob(text) : Buffer.from(text, 'base64').toString('binary')
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

const now = () => new Date().toISOString()
const assetFile = (id, name) => `${id}.${String(name).split('.').pop() || 'bin'}`
const ASSET_EXTENSIONS = new Set([
  'mp3', 'wav', 'm4a', 'ogg', 'opus', 'webm', 'flac', 'jpg', 'jpeg', 'png', 'webp',
  'gif', 'pdf', 'epub', 'txt', 'json', 'csv', 'zip', 'apkg',
])
const MAX_ASSET_BYTES = 200 * 1024 * 1024

function localPut(kind, id, value) {
  const state = readLocal()
  const bucket = state.entities[kind] || {}
  if (kind === 'attempts' && bucket[id]?.data?.status === 'finished') {
    return { ok: false, error: 'finished attempts are immutable; create a new attempt' }
  }
  const stamp = now()
  bucket[id] = {
    data: value,
    deleted: false,
    createdAt: bucket[id]?.createdAt || stamp,
    updatedAt: stamp,
  }
  state.entities[kind] = bucket
  if (!writeLocal(state)) return { ok: false, error: STORAGE_ERROR }
  return { ok: true, id, kind }
}

const localApi = {
  async put(kind, id, value) { return localPut(kind, id, value) },
  async get(kind, id) {
    const state = readLocal()
    const row = state.entities[kind]?.[id]
    return { ok: true, id, kind, data: row?.data ?? null, deleted: !!row?.deleted, createdAt: row?.createdAt || '', updatedAt: row?.updatedAt || '' }
  },
  async list(kind, includeDeleted = false) {
    const bucket = readLocal().entities[kind] || {}
    const items = Object.entries(bucket)
      .filter(([, row]) => includeDeleted || !row.deleted)
      .map(([id, row]) => ({ id, data: row.data, deleted: !!row.deleted, createdAt: row.createdAt || '', updatedAt: row.updatedAt || '' }))
    return { ok: true, kind, items }
  },
  async remove(kind, id) {
    const state = readLocal()
    const row = state.entities[kind]?.[id]
    if (!row) return { ok: false, error: 'entity not found' }
    row.deleted = true
    row.updatedAt = now()
    if (!writeLocal(state)) return { ok: false, error: STORAGE_ERROR }
    return { ok: true, id, kind, deleted: true }
  },
  async restore(kind, id) {
    const state = readLocal()
    const row = state.entities[kind]?.[id]
    if (!row) return { ok: false, error: 'entity not found' }
    row.deleted = false
    row.updatedAt = now()
    if (!writeLocal(state)) return { ok: false, error: STORAGE_ERROR }
    return { ok: true, id, kind, deleted: false }
  },
  async assetImport({ id, name, mime, bytes, meta }) {
    const size = (bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)).length
    const extension = String(name).split('.').pop().toLowerCase()
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(String(id))) return { ok: false, error: 'invalid asset id' }
    if (!ASSET_EXTENSIONS.has(extension)) return { ok: false, error: 'unsupported asset type' }
    if (size > MAX_ASSET_BYTES) return { ok: false, error: 'asset is larger than the 200 MB limit' }
    const state = readLocal()
    const data = bytesToBase64(bytes)
    const stamp = now()
    const previous = state.assets[id]
    const asset = {
      id,
      name,
      mime,
      size,
      file: assetFile(id, name),
      createdAt: previous?.asset?.createdAt || stamp,
      updatedAt: stamp,
    }
    state.assets[id] = { asset, data, meta: meta && typeof meta == 'object' ? meta : {} }
    if (!writeLocal(state)) return { ok: false, error: STORAGE_ERROR }
    return { ok: true, asset }
  },
  async assetRead(id) {
    const item = readLocal().assets[id]
    if (!item) return { ok: false, error: 'asset not found' }
    return { ok: true, asset: item.asset, data: item.data }
  },
  async assetDelete(id) {
    const state = readLocal()
    if (!state.assets[id]) return { ok: false, error: 'asset not found' }
    delete state.assets[id]
    if (!writeLocal(state)) return { ok: false, error: STORAGE_ERROR }
    return { ok: true, id, deleted: true }
  },
  async assetList() {
    return { ok: true, items: Object.values(readLocal().assets).map(item => item.asset) }
  },
  async backupAll(day) {
    const state = readLocal()
    const stamp = day || `local-${Date.now()}`
    let name = stamp
    for (let n = 2; state.backups[name]; n++) name = `${stamp}-${n}`
    const snapshot = {
      stamp: name,
      createdAt: now(),
      entities: JSON.parse(JSON.stringify(state.entities)),
      assets: JSON.parse(JSON.stringify(state.assets)),
    }
    state.backups[name] = snapshot
    if (!writeLocal(state)) return { ok: false, error: STORAGE_ERROR }
    return { ok: true, path: `local:${name}`, stamp: name, assets: Object.keys(snapshot.assets).length }
  },
  async listBackups() {
    const backups = readLocal().backups
    const items = Object.values(backups).map(item => ({
      path: `local:${item.stamp}`, stamp: item.stamp, createdAt: item.createdAt,
      schema: 2, assets: Object.keys(item.assets || {}).length,
    })).sort((a, b) => String(b.stamp).localeCompare(String(a.stamp)))
    return { ok: true, items }
  },
  async restoreBackup(path) {
    const state = readLocal()
    const key = String(path).replace(/^local:/, '')
    const snapshot = state.backups[key]
    if (!snapshot) return { ok: false, error: 'backup not found' }
    state.entities = JSON.parse(JSON.stringify(snapshot.entities || {}))
    state.assets = JSON.parse(JSON.stringify(snapshot.assets || {}))
    if (!writeLocal(state)) return { ok: false, error: STORAGE_ERROR }
    return { ok: true, restored: snapshot.stamp }
  },
}

function api() {
  if (isTauri()) return window.api.ielts
  return localApi
}

export const ieltsRepository = {
  mode: isTauri() ? 'desktop' : 'local',
  put: (kind, id, value) => api().put(kind, id, value),
  get: (kind, id) => api().get(kind, id),
  list: (kind, includeDeleted = false) => api().list(kind, includeDeleted),
  remove: (kind, id) => api().remove(kind, id),
  restore: (kind, id) => api().restore(kind, id),
  assetImport: payload => api().assetImport(payload),
  assetRead: id => api().assetRead(id),
  assetDelete: id => api().assetDelete(id),
  assetList: () => api().assetList(),
  backupAll: day => api().backupAll(day),
  listBackups: () => api().listBackups(),
  restoreBackup: path => api().restoreBackup(path),
}
