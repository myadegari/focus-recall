import { useApp, QC } from '../../store'
import { Button, Card, Badge } from '../../ui'
import { TrashIcon } from '../../components/icons/trash'
import { CheckIcon } from '../../components/icons/check'
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from '../../components/ui/empty'
export default function HistTasks() {
  const { S, up, tr, nf, fd } = useApp()
  const done = S.tasks.filter(t => t.done).sort((a, b) => ((a.doneAt || '') < (b.doneAt || '') ? 1 : -1))
  const days = [...new Set(done.map(t => t.doneAt || ''))]
  const restore = id => up(s => { const x = s.tasks.find(y => y.id == id); if (x) { x.done = false; x.doneAt = '' } })
  const del = id => up(s => { s.tasks = s.tasks.filter(y => y.id != id) })
  if (!done.length) return (<Card className="p-4"><Empty className="p-2 md:p-4"><EmptyHeader><EmptyMedia variant="icon"><CheckIcon className="size-5" /></EmptyMedia><EmptyTitle className="text-sm font-normal text-muted-foreground">{tr('histEmpty')}</EmptyTitle></EmptyHeader></Empty></Card>)
  return (<div className="space-y-4">{days.map(d => { const list = done.filter(t => (t.doneAt || '') == d)
    return (<Card key={d || 'none'} className="p-5 md:p-6">
      <div className="mb-3 flex items-center justify-between gap-2"><b className="text-sm">{d ? fd(d) : tr('none')}</b><Badge className="tabular-nums">{nf(list.length)}</Badge></div>
      <div className="space-y-1">{list.map(t => (<div key={t.id} className="group/row flex items-center gap-2.5 rounded-xl px-1.5 py-1.5 transition-colors hover:bg-accent/50">
        <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: QC[t.q] || 'var(--muted-foreground)' }} />
        <span className="min-w-0 flex-1 truncate text-[13px] text-muted-foreground">{t.title}</span>
        <span className="shrink-0 text-[12px] text-muted-foreground">{tr(t.q || 'todo')}</span>
        <Button size="sm" variant="ghost" onClick={() => restore(t.id)} className="h-7 shrink-0 px-2 text-[12px]">{tr('restore')}</Button>
        <button onClick={() => del(t.id)} aria-label={tr('delete')} className="cursor-pointer rounded-full p-1 text-muted-foreground opacity-0 transition-colors hover:bg-destructive/10 hover:text-destructive group-hover/row:opacity-100"><TrashIcon className="size-3.5" /></button>
      </div>))}</div>
    </Card>) })}</div>)
}
