import { motion } from 'framer-motion'
import { useApp, today, jsDay, runsOn } from '../store'
import { dueReviews } from '../lib/features'
import { PERIODS, periodOf, periodLabel, parentOf, itemsOf } from '../lib/periods'
import { Button, Card, Badge, PageHeader, cn } from '../ui'
import { CheckIcon } from '../components/icons/check'
import { CircleIcon } from '../components/icons/circle'
import { ChevronLeftIcon } from '../components/icons/chevron-left'
const TABS = { week: 'tabWeekly', month: 'tabMonthly', year: 'tabYearly' }
export default function Dashboard({ goto, onStartDay }) {
  const { S, tr, nf, fa, ttl, setStatus } = useApp(), d = today(), p = S.plan[d] || {}
  const find = id => S.tasks.find(t => t.id == id)
  const frog = find(p.frog), mits = (p.mits || []).map(find).filter(Boolean)
  const left = mits.filter(t => !t.done).length
  const ticks = p.ticks || {}, dow = jsDay(d)
  const due = k => (S.routines[k] || []).filter(r => runsOn(r, dow)), on = k => (ticks[k] || []).filter(id => due(k).some(r => r.id == id)).length
  const dueN = due('am').length + due('pm').length, onN = on('am') + on('pm')
  const focusMin = (S.log || []).filter(l => l?.d == d).reduce((a, l) => a + (+l.min || 0), 0)
  const revDue = dueReviews(S, d)
  const go = (view, tab) => goto?.(view, tab)
  return (<div>
    <PageHeader title={tr('dashboard')} sub={tr('dashSub')} action={<Button size="sm" onClick={() => onStartDay?.()}>{tr('startDay')}</Button>} />
    <Card className="mb-4 p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0"><h2 className="text-[1.0625rem] font-semibold tracking-[-.01em]">{tr('dueToday')}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{tr('dueTodaySub')}</p></div>
        {!!revDue.length && <Badge className="tabular-nums">{nf(revDue.length)}</Badge>}
      </div>
      {!!revDue.length ? (<div className="mt-3 space-y-1">
        {revDue.slice(0, 5).map(t => (<div key={t.id} className="flex items-center gap-2.5 rounded-xl px-1.5 py-1.5">
          <span className="min-w-0 flex-1 truncate text-[0.8125rem]">{ttl(t)}</span>
          <span className="shrink-0 text-[0.75rem] tabular-nums text-muted-foreground">{t.due}</span>
          <Button size="sm" variant="outline" className="h-7 shrink-0 px-2 text-[0.75rem]" onClick={() => setStatus(t.id, 'done')}>{tr('markDone')}</Button>
        </div>))}
        <Button size="sm" variant="ghost" className="mt-1 h-8 text-[0.75rem]" onClick={() => go('read')}>{tr('seeReadings')}</Button>
      </div>) : <p className="mt-3 text-[0.8125rem] text-muted-foreground">{tr('noDueToday')}</p>}
    </Card>
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0"><h2 className="text-[1.0625rem] font-semibold tracking-[-.01em]">{tr('todayPlan')}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{tr('todayTitle')}</p></div>
          <Button size="sm" variant="outline" onClick={() => go('today')} className="shrink-0 gap-1.5">{tr('goTo')}<ChevronLeftIcon className="size-3.5" /></Button>
        </div>
        <div className="mt-4 rounded-2xl border border-border/70 bg-background/30 p-3.5">
          <p className="text-[0.75rem] text-muted-foreground">{tr('frog')}</p>
          <p className="mt-1 text-[0.8125rem] font-medium">{frog ? frog.title : tr('noFrog')}</p>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[0.75rem] text-muted-foreground">{tr('threeTasks')}</p>
          <Badge className="tabular-nums">{nf(mits.length - left)} / {nf(mits.length)}</Badge>
        </div>
        <div className="mt-1.5 space-y-1">
          {mits.map(t => (<Button key={t.id} variant="ghost" onClick={() => go('today')} className="flex h-auto w-full items-center justify-start gap-2.5 rounded-xl px-1.5 py-1.5 text-start font-normal hover:bg-accent/50">
            <span className={cn('grid size-4 shrink-0 place-items-center rounded-full border-2 border-border', t.done && 'border-success bg-success')}>{t.done && <CheckIcon className="size-2 text-white" strokeWidth={3.5} />}</span>
            <span className={cn('min-w-0 flex-1 truncate text-[0.8125rem]', t.done && 'text-muted-foreground line-through')}>{t.title}</span>
          </Button>))}
          {!mits.length && <p className="flex items-center gap-2 px-1.5 py-1 text-[0.8125rem] text-muted-foreground"><CircleIcon className="size-3.5" />{tr('threeTasks')}</p>}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {[[nf(onN) + ' / ' + nf(dueN), tr('routinesToday')], [nf(focusMin) + ' ' + tr('minutes'), tr('focusToday')]].map(([v, l]) => (
            <div key={l} className="min-w-0 rounded-2xl border border-border/70 bg-background/30 p-3"><b className="block text-base font-bold tabular-nums">{v}</b><span className="mt-0.5 block text-[0.75rem] leading-tight text-muted-foreground">{l}</span></div>))}
        </div>
      </Card>
      <div className="grid gap-3">
        {PERIODS.map((kind, i) => { const k = periodOf(kind, d), list = itemsOf(S.goals, k), n = list.filter(x => x.done).length
          const above = new Set(itemsOf(S.goals, parentOf(k)).map(x => x.id)), linked = list.filter(x => x.parent && above.has(x.parent)).length
          return (<motion.div key={kind} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * .05, duration: .22 }}>
            <Card role="button" tabIndex={0} onClick={() => go('goals', kind)} className="cursor-pointer p-4 transition-colors hover:bg-accent/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0"><p className="text-[0.75rem] text-muted-foreground">{tr(kind == 'week' ? 'weeklyGoals' : kind == 'month' ? 'monthlyGoals' : 'yearlyGoals')}</p>
                  <p className="mt-0.5 text-[0.8125rem] font-semibold">{periodLabel(k, fa)}</p></div>
                <Badge className="shrink-0 tabular-nums">{nf(n)} / {nf(list.length)}</Badge>
              </div>
              <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-foreground/10"><span className="block h-full rounded-full bg-primary" style={{ width: `${list.length ? n / list.length * 100 : 0}%` }} /></div>
              <div className="mt-2 flex items-center justify-between gap-2 text-[0.75rem] text-muted-foreground">
                <span className="truncate">{list.length ? list[0].text : tr('noGoals')}</span>
                <span className="shrink-0 tabular-nums">{nf(linked)} / {nf(list.length)} {tr('alignOf')}</span>
              </div>
            </Card></motion.div>) })}
        <p className="px-1 text-[0.75rem] leading-relaxed text-muted-foreground">{tr('dashSub')}</p>
      </div>
    </div>
  </div>)
}
