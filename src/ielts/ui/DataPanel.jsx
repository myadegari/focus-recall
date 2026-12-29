import { useEffect, useState } from 'react'
import { useApp, today, VERSION } from '../../store'
import { Card, Button, Input } from '../../ui'
import { ieltsRepository } from '../repository'
import {
  exportContentBundle, importContentBundle, pickJsonText, saveTextFile,
} from '../importExport'
import {
  applySyncData, buildSyncFile, collectSyncData, parseSyncFile, syncSummary,
} from '../../lib/sync'

const backupDay = backup => {
  if (!backup?.createdAt) return backup?.stamp || ''
  const value = typeof backup.createdAt === 'number' ? new Date(backup.createdAt * 1000) : new Date(backup.createdAt)
  return Number.isNaN(value.getTime()) ? backup.stamp || '' : value.toISOString().slice(0, 10)
}

export default function DataPanel({ goto, onChanged }) {
  const { S, up, tr, nf, fd, notify, ask, applyImport } = useApp()
  const [backups, setBackups] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [syncNote, setSyncNote] = useState('')
  const syncFolder = S.cfg.syncFolder || ''
  const syncBridge = typeof window != 'undefined' ? window.api?.sync : null

  const loadBackups = async () => {
    setLoading(true)
    try {
      const result = await ieltsRepository.listBackups()
      if (!result?.ok) setError(result?.error || 'Could not list backups')
      else setBackups(result.items || [])
    } catch (e) { setError(e?.message || 'Could not list backups') }
    finally { setLoading(false) }
  }
  useEffect(() => { loadBackups() }, [])

  const createBackup = async () => {
    if (busy) return
    setBusy(true); setError('')
    try {
      const result = await ieltsRepository.backupAll(today())
      if (!result?.ok) { setError(result?.error || 'Could not create a backup'); return }
      notify(tr('backupCreated'), '')
      await loadBackups()
    } catch (e) { setError(e?.message || 'Could not create a backup') }
    finally { setBusy(false) }
  }

  const restore = async backup => {
    const okay = await ask({ title: tr('backupRestoreConfirm'), body: tr('backupRestoreBody'), ok: tr('restoreThisBackup') })
    if (!okay) return
    setBusy(true); setError('')
    try {
      const result = await ieltsRepository.restoreBackup(backup.path)
      if (!result?.ok) { setError(result?.error || 'Could not restore the backup'); return }
      notify(tr('bakDone'), '')
      if (typeof window != 'undefined' && typeof window.location?.reload == 'function') {
        setTimeout(() => window.location.reload(), 300)
      }
    } catch (e) { setError(e?.message || 'Could not restore the backup') }
    finally { setBusy(false) }
  }

  const exportContent = async () => {
    if (busy) return
    setBusy(true); setError('')
    try {
      const bundle = await exportContentBundle()
      await saveTextFile(`focus-recall-ielts-content-${today()}.json`, JSON.stringify(bundle, null, 2))
      notify(tr('contentExported'), '')
    } catch (e) { setError(e?.message || 'Could not export content') }
    finally { setBusy(false) }
  }

  const importContent = async () => {
    if (busy) return
    setBusy(true); setError('')
    try {
      const text = await pickJsonText()
      if (!text) return
      const result = await importContentBundle(text)
      if (!result?.ok) { setError(result?.errors?.join('; ') || tr('contentImportFailed')); return }
      notify(tr('contentImported'), String(result.imported))
      onChanged?.()
    } catch (e) { setError(e?.message || tr('contentImportFailed')) }
    finally { setBusy(false) }
  }

  const pickSyncFolder = async () => {
    const picked = await syncBridge?.pickFolder?.()
    if (picked) { up(s => { s.cfg.syncFolder = picked }); setSyncNote('') }
  }

  const pushSnapshot = async () => {
    if (busy) return
    if (!syncFolder) { setError(tr('syncFolderMissing')); return }
    if (!syncBridge) { setError(tr('syncDeviceOnly')); return }
    setBusy(true); setError(''); setSyncNote('')
    try {
      const existing = await syncBridge.read(syncFolder)
      if (!existing?.ok) { setError(existing?.error || tr('syncReadFailed')); return }
      if (existing.exists) {
        const previous = parseSyncFile(existing.text)
        const when = previous.ok ? previous.summary.createdAt : ''
        const okay = await ask({
          title: tr('syncConflict'),
          body: when ? `${tr('syncCreatedAt')}: ${fd(when.slice(0, 10))}` : '',
          ok: tr('syncPush'),
        })
        if (!okay) return
      }
      const ielts = await collectSyncData()
      const payload = { ...S, v: Math.max(VERSION, Number.isFinite(+S.v) ? Math.floor(+S.v) : 0) }
      const snapshot = buildSyncFile({ payload, ielts })
      const text = JSON.stringify(snapshot)
      const result = await syncBridge.write(syncFolder, text)
      if (!result?.ok) { setError(result?.error || tr('syncReadFailed')); return }
      const summary = syncSummary(snapshot)
      setSyncNote(`${tr('syncPushDone')} · ${fd(snapshot.createdAt.slice(0, 10))} · ${nf(summary.entities)}`)
      notify(tr('syncPushDone'), '')
    } catch (e) { setError(e?.message || tr('syncReadFailed')) }
    finally { setBusy(false) }
  }

  const pullSnapshot = async () => {
    if (busy) return
    if (!syncFolder) { setError(tr('syncFolderMissing')); return }
    if (!syncBridge) { setError(tr('syncDeviceOnly')); return }
    setBusy(true); setError(''); setSyncNote('')
    try {
      const result = await syncBridge.read(syncFolder)
      if (!result?.ok) { setError(result?.error || tr('syncReadFailed')); return }
      if (!result.exists) { setError(tr('syncNoSnapshot')); return }
      const parsed = parseSyncFile(result.text)
      if (!parsed.ok) { setError(tr('syncInvalid')); return }
      const { summary, snapshot } = parsed
      const okay = await ask({
        title: tr('syncPullConfirm'),
        body: `${tr('syncPullBody')}\n\n${tr('syncCreatedAt')}: ${fd(String(summary.createdAt).slice(0, 10))} · ${tr('syncSummary')}: ${nf(summary.entities)}`,
        ok: tr('syncPull'),
      })
      if (!okay) return
      const safety = await ieltsRepository.backupAll(today())
      if (!safety?.ok) { setError(safety?.error || 'Could not create a safety backup'); return }
      // Keep this device's sync folder; it is a local path, not portable data.
      const payload = { ...snapshot.payload, cfg: { ...(snapshot.payload.cfg || {}), syncFolder } }
      if (!await applyImport(payload, { askFirst: false })) return
      const imported = await applySyncData(snapshot)
      notify(tr('syncPullDone'), String(imported))
      setSyncNote(`${tr('syncPullDone')} · ${nf(imported)}`)
      onChanged?.()
      if (typeof window != 'undefined' && typeof window.location?.reload == 'function') {
        setTimeout(() => window.location.reload(), 500)
      }
    } catch (e) { setError(e?.message || tr('syncReadFailed')) }
    finally { setBusy(false) }
  }

  return (
    <div className="mt-8 space-y-4">
      <div>
        <h2 className="text-[1.125rem] font-semibold tracking-[-.02em]">{tr('dataPanel')}</h2>
        <p className="mt-1 text-[0.8125rem] leading-relaxed text-muted-foreground">{tr('dataPanelSub')}</p>
      </div>
      {error && <Card className="p-4"><p role="alert" className="text-[0.8125rem] text-destructive">{error}</p></Card>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="eyebrow">{tr('grpBackup')}</p>
              <p className="mt-2 text-[0.75rem] leading-relaxed text-muted-foreground">{tr('bakWillReplace')}</p>
            </div>
            <Button size="sm" disabled={busy} onClick={createBackup}>{tr('createBackup')}</Button>
          </div>
          {loading ? <p className="mt-3 text-[0.8125rem] text-muted-foreground">{tr('loading')}</p> : backups.length === 0 ? <p className="mt-3 text-[0.8125rem] text-muted-foreground">{tr('noBackups')}</p> : (
            <div className="mt-3 divide-y divide-border/60">
              {backups.map(backup => (
                <div key={backup.path} className="flex flex-wrap items-center gap-2 py-3 text-[0.8125rem]">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{backup.stamp}</p>
                    <p className="mt-0.5 text-[0.75rem] text-muted-foreground">{fd(backupDay(backup))} · {nf(backup.assets || 0)} {tr('backupAssets')}</p>
                  </div>
                  <Button size="xs" variant="outline" disabled={busy} onClick={() => restore(backup)}>{tr('restoreThisBackup')}</Button>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <p className="eyebrow">{tr('exportContent')}</p>
          <p className="mt-2 text-[0.75rem] leading-relaxed text-muted-foreground">{tr('dataPanelSub')}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={exportContent}>{tr('exportContent')}</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={importContent}>{tr('importContent')}</Button>
          </div>
          <div className="mt-5 border-t border-border/60 pt-4">
            <p className="eyebrow">{tr('ankiMigration')}</p>
            <p className="mt-2 text-[0.75rem] leading-relaxed text-muted-foreground">{tr('ankiMigrationSub')}</p>
            <Button size="sm" variant="outline" className="mt-3" onClick={() => goto?.('review')}>{tr('openAnki')}</Button>
          </div>
        </Card>
      </div>
      <Card className="p-5">
        <p className="eyebrow">{tr('syncFolder')}</p>
        <p className="mt-2 text-[0.75rem] leading-relaxed text-muted-foreground">{tr('syncFolderSub')}</p>
        {!syncBridge && <p className="mt-2 text-[0.75rem] text-destructive">{tr('syncDeviceOnly')}</p>}
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Input value={syncFolder} readOnly aria-label={tr('syncFolder')} placeholder="OneDrive\\focus-recall"
            className="h-9 min-w-56 flex-1 text-[0.75rem]" />
          <Button size="sm" variant="outline" disabled={busy || !syncBridge} onClick={pickSyncFolder}>{tr('syncPickFolder')}</Button>
          <Button size="sm" variant="outline" disabled={busy || !syncFolder || !syncBridge} onClick={pushSnapshot}>{tr('syncPush')}</Button>
          <Button size="sm" variant="outline" disabled={busy || !syncFolder || !syncBridge} onClick={pullSnapshot}>{tr('syncPull')}</Button>
        </div>
        {syncNote && <p className="mt-2 text-[0.75rem] text-muted-foreground">{syncNote}</p>}
      </Card>
    </div>
  )
}
