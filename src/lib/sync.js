// Folder-based sync snapshots. A snapshot is one JSON file with the whole app
// payload plus every IELTS entity. It is written by hand to a folder the user
// chooses (usually a folder their cloud drive already syncs).
import { ENTITY_KINDS, normalizeEntity, validateEntity } from '../ielts/model'
import { ieltsRepository } from '../ielts/repository'

export const SYNC_FORMAT = 'focus-recall-sync'
export const SYNC_VERSION = 1

export function buildSyncFile({ payload, ielts, createdAt = new Date().toISOString() }) {
  return {
    format: SYNC_FORMAT,
    version: SYNC_VERSION,
    createdAt,
    payload,
    ielts: ielts && typeof ielts == 'object' ? ielts : {},
  }
}

export function parseSyncFile(text) {
  let parsed
  try { parsed = JSON.parse(String(text || '')) } catch (error) {
    return { ok: false, error: `invalid JSON: ${error.message}` }
  }
  if (!parsed || parsed.format !== SYNC_FORMAT) {
    return { ok: false, error: 'not a Focus Recall sync snapshot' }
  }
  if (parsed.version !== SYNC_VERSION) {
    return { ok: false, error: 'this snapshot was created by another version' }
  }
  if (!parsed.payload || typeof parsed.payload != 'object') {
    return { ok: false, error: 'the snapshot has no app data' }
  }
  const ielts = parsed.ielts && typeof parsed.ielts == 'object' ? parsed.ielts : {}
  return { ok: true, snapshot: { ...parsed, ielts }, summary: syncSummary({ ...parsed, ielts }) }
}

export function syncSummary(snapshot) {
  const counts = {}
  let entities = 0
  for (const kind of ENTITY_KINDS) {
    const rows = Array.isArray(snapshot?.ielts?.[kind]) ? snapshot.ielts[kind] : []
    if (rows.length) {
      counts[kind] = rows.length
      entities += rows.length
    }
  }
  return { createdAt: snapshot?.createdAt || '', entities, counts }
}

export async function collectSyncData(repository = ieltsRepository) {
  const ielts = {}
  for (const kind of ENTITY_KINDS) {
    const result = await repository.list(kind)
    if (!result?.ok) throw new Error(result?.error || `Could not read ${kind}`)
    ielts[kind] = (result.items || []).map(row => row.data).filter(Boolean)
  }
  return ielts
}

// Upsert every entity from the snapshot. Local entities that are not in the
// snapshot are kept, so a pull never deletes work from this device. Entities
// with the same id take the snapshot's version.
export async function applySyncData(snapshot, repository = ieltsRepository) {
  let imported = 0
  for (const kind of ENTITY_KINDS) {
    const rows = snapshot?.ielts?.[kind]
    if (!Array.isArray(rows)) continue
    for (const value of rows) {
      if (!value || typeof value != 'object') continue
      const normalized = normalizeEntity(kind, value)
      const check = validateEntity(kind, normalized)
      if (!check.ok) throw new Error(`${kind}: ${check.errors.join('; ')}`)
      // Finished practice attempts are immutable on the client and in Rust.
      // A later sync pull may contain the same attempt again; leave the local
      // finished copy in place rather than failing the whole pull.
      if (kind === 'attempts' && typeof repository.get == 'function') {
        const existing = await repository.get(kind, normalized.id)
        if (existing?.data?.status === 'finished') continue
      }
      const result = await repository.put(kind, normalized.id, normalized)
      if (!result?.ok) throw new Error(result?.error || `Could not save ${kind}`)
      imported += 1
    }
  }
  return imported
}
