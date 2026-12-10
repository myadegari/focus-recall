import { useState } from 'react'
import { useApp, today } from '../../store'
import { Card, Badge, cn } from '../../ui'
import { CheckIcon } from '../../components/icons/check'
import { CircleIcon } from '../../components/icons/circle'
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from '../../components/ui/empty'
import { BookOpenIcon } from '../../components/icons/book-open'
const Row = ({ done, children }) => (<div className="flex items-start gap-2 py-0.5">
  <span className={cn('mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border-2 border-border', done && 'border-success bg-success')}>
    {done && <CheckIcon className="size-2 text-white" strokeWidth={3.5} />}</span>
  <span className={cn('min-w-0 flex-1 text-[0.8125rem] leading-snug', done && 'text-muted-foreground line-through')}>{children}</span></div>)
export default function HistPlan() {
  const { S, tr, nf, fd } = useApp(), [open, setOpen] = useState('')
  const d = today(), find = id => S.tasks.find(t => t.id == id)
  const routines = [...(S.routines.am || []), ...(S.routines.pm || [])].map(r => ({ ...r, id: String(r.id) }))
  const days = Object.keys(S.plan || {}).filter(k => k != d && k <= d).sort().reverse()
    .filter(k => { const p = S.plan[k]; return p && (p.frog || (p.mits || []).some(Boolean) || (p.acts || []).length || (p.skip || []).length || Object.values(p.ticks || {}).some(a => (a || []).length)) })
  if (!days.length) return (<Card className="p-4"><Empty className="p-2 md:p-4"><EmptyHeader><EmptyMedia variant="icon"><BookOpenIcon className="size-5" /></EmptyMedia><EmptyTitle className="text-sm font-normal text-muted-foreground">{tr('histEmpty')}</EmptyTitle></EmptyHeader></Empty></Card>)
  return (<div className="space-y-3">{days.map(k => { const p = S.plan[k] || {}, mits = (p.mits || []).map(find).filter(Boolean), ticks = p.ticks || {}
    const n = mits.filter(t => t.done).length, on = open == k
    return (<Card key={k} className="p-4 md:p-5">
      <div role="button" tabIndex={0} onClick={() => setOpen(on ? '' : k)} className="flex cursor-pointer flex-wrap items-center gap-2">
        <b className="text-sm">{fd(k)}</b>
        <span className="text-[0.75rem] tabular-nums text-muted-foreground">{nf(n)} / {nf(mits.length)} {tr('planTasksDone')}</span>
        <Badge className="ms-auto shrink-0 tabular-nums">{nf((p.ticks?.am || []).length + (p.ticks?.pm || []).length)} {tr('routines')}</Badge>
        <CircleIcon className={cn('size-3.5 shrink-0 text-muted-foreground transition-transform', on && 'rotate-90')} />
      </div>
      {on && <div className="mt-3 space-y-3 border-t border-border/60 pt-3">
        {!!p.frog && <div><p className="mb-1 text-[0.75rem] text-muted-foreground">{tr('planFrog')}</p><Row done={!!find(p.frog)?.done}>{find(p.frog)?.title || tr('none')}</Row></div>}
        {!!mits.length && <div><p className="mb-1 text-[0.75rem] text-muted-foreground">{tr('threeTasks')}</p>{mits.map(t => <Row key={t.id} done={!!t.done}>{t.title}</Row>)}</div>}
        {!!(p.acts || []).length && <div><p className="mb-1 text-[0.75rem] text-muted-foreground">{tr('actsTitle')}</p>{p.acts.map(x => <Row key={x.id} done={!!x.done}>{x.text}</Row>)}</div>}
        {!!(p.skip || []).length && <div><p className="mb-1 text-[0.75rem] text-muted-foreground">{tr('skipTitle')}</p>{p.skip.map(x => <Row key={x.id} done={!!x.done}>{x.text}</Row>)}</div>}
        {!!(ticks.am || []).length && <div><p className="mb-1 text-[0.75rem] text-muted-foreground">{tr('routineAm')}</p>{(ticks.am || []).map(id => <Row key={id} done>{routines.find(r => r.id == id)?.text || '—'}</Row>)}</div>}
        {!!(ticks.pm || []).length && <div><p className="mb-1 text-[0.75rem] text-muted-foreground">{tr('routinePm')}</p>{(ticks.pm || []).map(id => <Row key={id} done>{routines.find(r => r.id == id)?.text || '—'}</Row>)}</div>}
      </div>}
    </Card>) })}</div>)
}
