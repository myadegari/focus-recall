import { useState } from 'react'
import { CheckIcon } from './icons/check'
import { TargetIcon } from './icons/target'
import { useApp, uid } from '../store'
import { VERDICTS, periodLabel } from '../lib/periods'
import { Button, Card, Badge, cn } from '../ui'
// The previous period's goals, its verdict and its unfinished work — shown on Goals and in History.
export default function PeriodReview({ k, target, className }) {
  const { S, up, tr, nf, fa } = useApp(), [open_, setOpen] = useState(false)
  const g = S.goals[k] || {}, items = g.items || [], done = items.filter(i => i.done).length
  const rest = items.filter(i => !i.done)
  const save = patch => up(s => { s.goals[k] = { ...(s.goals[k] || {}), ...patch } })
  const verdict = v => save({ verdict: g.verdict == v ? '' : v, reviewedAt: g.verdict == v ? '' : new Date().toISOString().slice(0, 10) })
  // Nothing is copied twice: a goal already named in the current period is left alone.
  const carry = () => { if (!rest.length) return
    up(s => { const cur = s.goals[target] = s.goals[target] || {}, have = cur.items || []
      cur.items = [...have, ...rest.filter(i => !have.some(x => x.text == i.text)).map(i => ({ id: uid(), text: i.text, done: false }))] }) }
  return (<Card className={cn('p-5 md:p-6', className)}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <h2 className="text-[0.9375rem] font-semibold tracking-[-.01em]">{tr('prevPeriod')}</h2>
        <p className="mt-0.5 text-xs font-semibold text-primary/90">{periodLabel(k, fa)}</p>
      </div>
      <Badge className="mt-0.5 tabular-nums">{nf(done)} / {nf(items.length)}</Badge>
    </div>
    {!!items.length && <div className="mt-3 h-1 overflow-hidden rounded-full bg-foreground/10"><span className="block h-full rounded-full bg-primary" style={{ width: `${done / items.length * 100}%` }} /></div>}
    <div className="mt-3 space-y-1">
      {items.map(i => (<div key={i.id} className="flex items-center gap-2 py-0.5">
        <span className={cn('grid size-4 shrink-0 place-items-center rounded-full border-2 border-border', i.done && 'border-success bg-success')}>
          {i.done && <CheckIcon className="size-2 text-white" strokeWidth={3.5} />}</span>
        <span className={cn('min-w-0 flex-1 text-[0.8125rem]', i.done && 'text-muted-foreground line-through')}>{i.text}</span>
      </div>))}
      {!items.length && <p className="flex items-center gap-2 py-1 text-[0.8125rem] text-muted-foreground"><TargetIcon className="size-3.5" />{tr('none')}</p>}
    </div>
    {!!g.review && (open_ || g.review.length < 120) && <p className="mt-3 rounded-xl bg-background/40 px-3 py-2 text-[0.75rem] leading-relaxed text-muted-foreground ring-1 ring-border/60">{g.review}</p>}
    {!!g.review && g.review.length >= 120 && <Button type="button" variant="link" size="sm" onClick={() => setOpen(v => !v)} className="mt-1 h-auto px-0 text-[0.75rem] font-medium text-muted-foreground hover:text-foreground">{tr(open_ ? 'close' : 'glance')}</Button>}
    <div className="mt-4 flex flex-wrap items-center gap-1.5">
      <span className="me-1 text-[0.75rem] text-muted-foreground">{tr('verdictTitle')}</span>
      {VERDICTS.map(v => <Button key={v} size="sm" variant="outline" aria-pressed={g.verdict == v} onClick={() => verdict(v)}
        className={cn(g.verdict == v && 'border-primary/60 bg-primary/15 text-foreground ring-1 ring-primary/30')}>{tr('verdict' + v[0].toUpperCase() + v.slice(1))}</Button>)}
    </div>
    {!!rest.length && <div className="mt-3 flex flex-wrap items-center gap-2">
      <Button size="sm" onClick={carry}><CheckIcon className="size-3.5" />{tr('carry')}</Button>
      <span className="text-[0.75rem] text-muted-foreground">{nf(rest.length)} {tr('carryAll')}</span>
    </div>}
  </Card>)
}
