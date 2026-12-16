// Asks before an update starts, then shows download progress.
// The install runs only after the user presses the button.
import { useState } from 'react'
import { useApp } from '../store'
import Modal from './Modal'
import { Button, Bar } from '../ui'
import { installUpdate } from '../lib/updater'

export default function UpdateDialog({ update, open, onOpenChange, onLater }) {
  const { tr } = useApp()
  const [busy, setBusy] = useState(false), [pct, setPct] = useState(0), [failed, setFailed] = useState(false)
  if (!update) return null
  const close = () => { if (!busy) onOpenChange?.(false) }
  const start = async () => {
    setBusy(true); setFailed(false); setPct(0)
    try { await installUpdate(update, setPct) }
    catch { setFailed(true); setBusy(false) }
  }
  return (
    <Modal open={open} onOpenChange={close} title={tr('updTitle')} description={tr('updBody')}>
      <div className="mt-4 space-y-3">
        <p className="text-sm" dir="ltr">
          <span className="text-muted-foreground">{update.currentVersion}</span>
          <span className="mx-2 text-muted-foreground">→</span>
          <span className="font-medium">{update.version}</span>
        </p>
        {!!update.body && <p className="max-h-32 overflow-y-auto whitespace-pre-wrap rounded-lg bg-muted/50 p-3 text-[0.75rem] leading-relaxed text-muted-foreground">{update.body}</p>}
        {busy && (
          <div className="space-y-1.5">
            <Bar value={pct} />
            <p className="text-[0.75rem] text-muted-foreground">{tr('updDownloading')} {pct}%</p>
          </div>
        )}
        {failed && <p className="text-[0.8125rem] text-destructive">{tr('updFail')}</p>}
        {!busy && <p className="text-[0.75rem] text-muted-foreground">{tr('updRestart')}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" disabled={busy} onClick={() => { onLater?.(update); onOpenChange?.(false) }}>{tr('updLater')}</Button>
          <Button disabled={busy} onClick={start}>{busy ? tr('updDownloading') : tr('updNow')}</Button>
        </div>
      </div>
    </Modal>
  )
}
