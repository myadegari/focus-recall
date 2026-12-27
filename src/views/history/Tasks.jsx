import { useEffect } from 'react'
import { useApp, QC, prioKey } from '../../store'
import { Section, Row, Badge, Dot, Button } from '../../ui'
import { TrashIcon } from '../../components/icons/trash'
import { CheckIcon } from '../../components/icons/check'
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from '../../components/ui/empty'
export default function HistTasks({ focus, clearFocus }) {
  const { S, up, tr, nf, fd, ask } = useApp()
  useEffect(() => { if (!focus || focus.kind !== 'done' || !focus.id) return
    document.getElementById('task-row-' + focus.id)?.scrollIntoView?.({ block: 'center' })
    clearFocus?.() }, [focus])
  const done = S.tasks.filter(t => t.done).sort((a, b) => ((a.doneAt || '') < (b.doneAt || '') ? 1 : -1))
  const days = [...new Set(done.map(t => t.doneAt || ''))]
  const restore = id => up(s => { const x = s.tasks.find(y => y.id == id)
    if (x) { x.done = false; x.doneAt = ''; x.status = 'todo' } })
  const del = async id => { const t = S.tasks.find(y => y.id == id)
    if (!await ask({ title: tr('delete'), body: tr('delTaskSub').replace('{name}', t?.title || ''), ok: tr('delete') })) return
    up(s => { s.tasks = s.tasks.filter(y => y.id != id) }) }
  if (!done.length) return (<Section title={tr('histTasks')} hint={tr('histTasksSub')}><Empty className="p-2 md:p-4"><EmptyHeader><EmptyMedia variant="icon"><CheckIcon className="size-5" /></EmptyMedia><EmptyTitle className="text-sm font-normal text-muted-foreground">{tr('histEmpty')}</EmptyTitle></EmptyHeader></Empty></Section>)
  return (<div className="space-y-4">{days.map(d => { const list = done.filter(t => (t.doneAt || '') == d)
    return (<Section key={d || 'none'} title={d ? fd(d) : tr('none')} action={<Badge>{nf(list.length)}</Badge>} bodyClassName="p-3">
      <div className="space-y-0.5">{list.map(t => (<Row key={t.id} id={'task-row-' + t.id} className="gap-2.5">
        <Dot color={QC[t.q] || QC.drop} />
        <span className="min-w-0 flex-1 truncate text-[0.8125rem] text-muted-foreground">{t.title}</span>
        <span className="shrink-0 text-[0.75rem] text-muted-foreground">{tr(prioKey(t.q))}</span>
        <Button size="sm" variant="ghost" onClick={() => restore(t.id)} className="h-7 shrink-0 px-2 text-[0.75rem]">{tr('restore')}</Button>
        <Button variant="ghost" size="icon-xs" onClick={() => del(t.id)} aria-label={tr('delNamed').replace('{name}', t.title || '')} className="shrink-0 text-muted-foreground opacity-0 focus-visible:opacity-100 hover:bg-destructive/10 hover:text-destructive group-hover/row:opacity-100"><TrashIcon className="size-3.5" /></Button>
      </Row>))}</div>
    </Section>) })}</div>)
}
