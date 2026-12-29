import { useEffect, useState } from 'react'
import { useApp, today } from '../../store'
import { Card, Button } from '../../ui'
import { ieltsRepository } from '../repository'
import {
  exportContentBundle, importContentBundle, pickJsonText, saveTextFile,
} from '../importExport'

const backupDay = backup => {
  if (!backup?.createdAt) return backup?.stamp || ''
  const value = typeof backup.createdAt === 'number' ? new Date(backup.createdAt * 1000) : new Date(backup.createdAt)
  return Number.isNaN(value.getTime()) ? backup.stamp || '' : value.toISOString().slice(0, 10)
}

export default function DataPanel({ goto, onChanged }) {
  const { tr, nf, fd, notify, ask } = useApp()
  const [backups, setBackups] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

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
    </div>
  )
}
