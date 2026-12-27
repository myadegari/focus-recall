import { useState } from 'react'
import { useApp, today } from '../../store'
import { Section, Button, cn } from '../../ui'
import { CheckIcon } from '../../components/icons/check'
import { ChevronDownIcon } from '../../components/icons/chevron-down'
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from '../../components/ui/empty'
import { BookOpenIcon } from '../../components/icons/book-open'
const Line = ({ done, children }) => (<div className="flex items-start gap-2.5 py-1">
  <span className={cn('mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border-2 border-border', done && 'border-success bg-success')}>
    {done && <CheckIcon className="size-2 text-white" strokeWidth={3.5} />}</span>
  <span className={cn('min-w-0 flex-1 text-[0.8125rem] leading-snug', done && 'text-muted-foreground line-through')}>{children}</span></div>)
const Group = ({ title, children }) => (<div>
  <p className="eyebrow mb-1.5">{title}</p>
  <div>{children}</div></div>)
export default function HistPlan() {
  const { S, tr, nf, fd } = useApp(), [open, setOpen] = useState('')
  const d = today(), find = id => S.tasks.find(t => t.id == id)
  // A task completed today does not make yesterday's plan look completed. Only
  // the day recorded in doneAt counts for that day.
  const doneOn = (t, day) => !!t?.done && (!t.doneAt || t.doneAt == day)
  const routines = [...(S.routines.am || []), ...(S.routines.pm || [])].map(r => ({ ...r, id: String(r.id) }))
  const days = Object.keys(S.plan || {}).filter(k => k != d && k <= d).sort().reverse()
    .filter(k => { const p = S.plan[k]; return p && (p.frog || (p.mits || []).some(Boolean) || (p.acts || []).length || (p.skip || []).length || Object.values(p.ticks || {}).some(a => (a || []).length)) })
  if (!days.length) return (<Section title={tr('histPlan')} hint={tr('histPlanSub')}><Empty className="p-2 md:p-4"><EmptyHeader><EmptyMedia variant="icon"><BookOpenIcon className="size-5" /></EmptyMedia><EmptyTitle className="text-sm font-normal text-muted-foreground">{tr('histEmpty')}</EmptyTitle></EmptyHeader></Empty></Section>)
  return (<div className="space-y-4">{days.map(k => { const p = S.plan[k] || {}, mits = (p.mits || []).map(find).filter(Boolean), ticks = p.ticks || {}
    const snap = p.snap || null
    const snapFrog = snap ? snap.frog : null
    const snapMits = snap ? (snap.mits || []) : null
    const rows = snap ? snapMits : mits.map(t => ({ id: t.id, title: t.title, done: doneOn(t, k) }))
    const frogRow = snap ? snapFrog : (p.frog ? { id: p.frog, title: find(p.frog)?.title || '', done: doneOn(find(p.frog), k) } : null)
    const n = rows.filter(t => t.done).length + (frogRow?.done ? 1 : 0)
    const total = rows.length + (frogRow ? 1 : 0)
    const on = open == k
    return (<Section key={k} title={fd(k)} bodyClassName="p-3">
      <Button type="button" variant="ghost" onClick={() => setOpen(on ? '' : k)} aria-expanded={on}
        className="h-8 w-full justify-between px-2 text-[0.8125rem] font-medium text-muted-foreground hover:text-foreground">
        <span className="tabular-nums">{nf(n)} / {nf(total)} {tr('planTasksDone')}</span>
        <ChevronDownIcon className={cn('size-3.5 transition-transform', on && 'rotate-180')} />
      </Button>
      {on && <div className="mt-2 space-y-3.5 border-t border-border/60 pt-3">
        {!!frogRow && <Group title={tr('planFrog')}><Line done={!!frogRow.done}>{frogRow.title || tr('none')}</Line></Group>}
        {!!rows.length && <Group title={tr('threeTasks')}>{rows.map(t => <Line key={t.id} done={!!t.done}>{t.title}</Line>)}</Group>}
        {!!(p.acts || []).length && <Group title={tr('actsTitle')}>{p.acts.map(x => <Line key={x.id} done={!!x.done}>{x.text}</Line>)}</Group>}
        {!!(p.skip || []).length && <Group title={tr('skipTitle')}>{p.skip.map(x => <Line key={x.id} done={!!x.done}>{x.text}</Line>)}</Group>}
        {!!(ticks.am || []).length && <Group title={tr('routineAm')}>{(ticks.am || []).map(id => <Line key={id} done>{routines.find(r => r.id == id)?.text || '—'}</Line>)}</Group>}
        {!!(ticks.pm || []).length && <Group title={tr('routinePm')}>{(ticks.pm || []).map(id => <Line key={id} done>{routines.find(r => r.id == id)?.text || '—'}</Line>)}</Group>}
      </div>}
    </Section>) })}</div>)
}
