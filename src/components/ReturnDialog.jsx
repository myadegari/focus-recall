import { useEffect, useState } from 'react'
import { useApp } from '../store'
import Modal from './Modal'
import { Button, Input } from '../ui'
import { RETURN_GAP } from '../lib/scheduler'

// «حالت بازگشت»: after a long break, tell the user how many reviews waited and
// ask over how many days to spread them. Nothing is reset or dropped.
export default function ReturnDialog() {
  const { returnInfo, setReturnSpread, dismissReturn, tr, nf } = useApp()
  const [days, setDays] = useState('3')
  useEffect(() => { if (returnInfo) setDays(String(Math.min(14, Math.max(1, Math.ceil(returnInfo.count / 5))))) }, [returnInfo])
  if (!returnInfo) return null
  const n = parseInt(String(days).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)), 10) || 0
  const ok = n >= 1 && n <= 60 && n <= Math.max(1, returnInfo.count)
  const body = tr('retBody').replace('{n}', nf(returnInfo.count)).replace('{d}', nf(returnInfo.gap))
  return (
    <Modal open onOpenChange={o => { if (!o) dismissReturn() }} title={tr('retTitle')} description={body}>
      <div className="mt-4 flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 text-[0.75rem] text-muted-foreground">
          {tr('retDays')}
          <Input inputMode="numeric" value={days} onChange={e => setDays(e.target.value)} aria-label={tr('retDays')}
            className="mt-1.5 h-10 w-24 text-[0.8125rem] tabular-nums" />
        </label>
        <span className="pb-2 text-[0.75rem] text-muted-foreground">{tr('day')}</span>
      </div>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={dismissReturn}>{tr('retLater')}</Button>
        <Button size="sm" disabled={!ok} onClick={() => setReturnSpread(n)}>{tr('retOk')}</Button>
      </div>
    </Modal>
  )
}
