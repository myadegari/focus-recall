import { useState } from 'react'
import { useApp, today, uid } from '../store'
import Modal from './Modal'
import { Button, cn, Checkbox, Label } from '../ui'

export default function StartDay({ open, onClose, goto }) {
  const { S, up, tr, ttl, setTask } = useApp()
  const [frog, setFrog] = useState('')
  const [mits, setMits] = useState(['', '', ''])
  const d = today(), p = S.plan[d] || {}
  const openTasks = S.tasks.filter(t => !t.done)
  const pick = (arr, i, id) => { const next = [...arr]; next[i] = id; return next }
  const toggleMit = id => setMits(m => m.includes(id) ? m.filter(x => x != id) : (m.filter(Boolean).length < 3 ? [...m.filter(Boolean), id, '', ''].slice(0, 3) : m))
  const begin = () => {
    const chosen = mits.filter(Boolean).slice(0, 3)
    up(s => { s.plan[d] = { ...(s.plan[d] || {}), frog: frog || s.plan[d]?.frog || '', mits: chosen } })
    const first = frog || chosen[0]
    if (first) setTask(first)
    onClose?.()
    if (first) goto?.('focus')
  }
  return (
    <Modal open={open} onOpenChange={v => { if (!v) onClose?.() }} title={tr('sdTitle')} description={tr('sdPick')}>
      <div className="mt-5 space-y-4">
        <div>
          <p className="mb-2 text-[0.75rem] font-semibold text-muted-foreground">{tr('frog')}</p>
          <div className="space-y-1.5">
            {openTasks.slice(0, 8).map(t => (
              <Button key={t.id} type="button" variant="outline" aria-pressed={frog == t.id} onClick={() => setFrog(frog == t.id ? '' : t.id)}
                className={cn('flex h-auto w-full items-center justify-start gap-2 rounded-xl px-3 py-2 text-start text-[0.8125rem] font-normal',
                  frog == t.id && 'border-primary/60 bg-primary/10 text-foreground')}>
                <span className="min-w-0 flex-1 truncate">{ttl(t)}</span>
              </Button>
            ))}
            {!openTasks.length && <p className="text-[0.8125rem] text-muted-foreground">{tr('noTasksToday')}</p>}
          </div>
        </div>
        <div>
          <p className="mb-2 text-[0.75rem] font-semibold text-muted-foreground">{tr('threeTasks')}</p>
          <div className="space-y-1.5">
            {openTasks.filter(t => t.id != frog).slice(0, 8).map(t => (
              <Label key={t.id} htmlFor={'sd-' + t.id} className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border/70 px-3 py-2 text-[0.8125rem] text-foreground">
                <Checkbox id={'sd-' + t.id} checked={mits.includes(t.id)} onCheckedChange={() => toggleMit(t.id)} />
                <span className="min-w-0 flex-1 truncate">{ttl(t)}</span>
              </Label>
            ))}
          </div>
        </div>
        <div className="flex gap-2 pt-1">
          <Button className="flex-1" onClick={begin}>{tr('sdStart')}</Button>
          <Button variant="outline" className="flex-1" onClick={onClose}>{tr('sdSkip')}</Button>
        </div>
      </div>
    </Modal>
  )
}
