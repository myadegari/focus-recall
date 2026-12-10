// The day's front page: what is due, the one thing, the three things, and the
// three horizons a person is pulling toward. One glance, no hunting.
import { motion } from 'framer-motion'
import { useApp, today, jsDay, runsOn, QC } from '../store'
import { dueReviews } from '../lib/features'
import { PERIODS, periodOf, periodLabel, parentOf, itemsOf } from '../lib/periods'
import { Button, Card, Badge, PageHeader, Section, Stat, Bar, cn } from '../ui'
import { CheckIcon } from '../components/icons/check'
import { ChevronLeftIcon } from '../components/icons/chevron-left'
import { BookOpenIcon } from '../components/icons/book-open'
const GOAL_LABEL = { week: 'weeklyGoals', month: 'monthlyGoals', year: 'yearlyGoals' }
const CAP = 8
export default function Dashboard({ goto }) {
  const { S, tr, nf, fa, ttl, setStatus } = useApp(), d = today(), p = S.plan[d] || {}
  const find = id => S.tasks.find(t => t.id == id)
  const frog = find(p.frog), mits = (p.mits || []).map(find).filter(Boolean)
  const left = mits.filter(t => !t.done).length
  const ticks = p.ticks || {}, dow = jsDay(d)
  const due = k => (S.routines[k] || []).filter(r => runsOn(r, dow)), on = k => (ticks[k] || []).filter(id => due(k).some(r => r.id == id)).length
  const dueN = due('am').length + due('pm').length, onN = on('am') + on('pm')
  const focusMin = (S.log || []).filter(l => l?.d == d).reduce((a, l) => a + (+l.min || 0), 0)
  const revDue = dueReviews(S, d), doneToday = S.tasks.filter(t => t.done && t.doneAt == d).length
  const go = (view, tab) => goto?.(view, tab)
  const date = new Date(d + 'T00:00').toLocaleDateString(fa ? 'fa-IR-u-ca-persian' : 'en-US', { weekday: 'long', month: 'long', day: 'numeric' })
  return (<div>
    <PageHeader eyebrow={date} title={tr('dashboard')} sub={tr('dashSub')} />
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <Card className="p-5 md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="eyebrow">{tr('todayPlan')}</p>
              <p className="mt-2 text-[0.75rem] text-muted-foreground">{tr('frog')}</p>
              <p className={cn('mt-1 text-[1.25rem] font-semibold leading-snug tracking-[-.02em]', frog?.done && 'text-muted-foreground line-through')}>
                {frog ? ttl(frog) : tr('noFrog')}
              </p>
            </div>
            {frog && !frog.done && <Button size="sm" onClick={() => setStatus(frog.id, 'done')}><CheckIcon className="size-4" />{tr('markDone')}</Button>}
            {frog?.done && <span className="inline-flex shrink-0 items-center gap-1.5 text-[0.8125rem] font-medium text-success"><CheckIcon className="size-4" />{tr('done')}</span>}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border/60 pt-4">
            <div className="min-w-0 flex-1">
              <p className="meta">{tr('threeTasks')}</p>
              <div className="mt-1.5 space-y-0.5">
                {mits.map(t => (
                  <button key={t.id} type="button" onClick={() => go('today')}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-[8px] px-1 py-1 text-start transition-colors hover:bg-accent/70">
                    <span className={cn('grid size-4 shrink-0 place-items-center rounded-full border-2 border-border', t.done && 'border-success bg-success')}>
                      {t.done && <CheckIcon className="size-2 text-white" strokeWidth={3.5} />}</span>
                    <span className={cn('min-w-0 flex-1 truncate text-[0.8125rem]', t.done && 'text-muted-foreground line-through')}>{ttl(t)}</span>
                  </button>))}
                {!mits.length && <p className="px-1 py-0.5 text-[0.8125rem] text-muted-foreground">{tr('threeTasks')}</p>}
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              <Stat value={nf(pickedCount(mits) - left)} label={tr('done')} className="w-24" />
              <Stat value={nf(focusMin)} label={tr('focusToday')} hint={tr('minutes')} className="w-24" />
              <Stat value={nf(onN) + ' / ' + nf(dueN)} label={tr('routinesToday')} className="w-24" />
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <Button size="sm" variant="outline" onClick={() => go('today')}>{tr('goTo')}<ChevronLeftIcon className="size-3.5" /></Button>
          </div>
        </Card>
        <Section title={tr('dueToday')} hint={tr('dueTodaySub')}
          action={!!revDue.length && <Badge>{nf(revDue.length)}</Badge>} bodyClassName="p-3">
          {!!revDue.length ? (<div>
            {revDue.slice(0, 6).map(t => (
              <div key={t.id} className="flex items-center gap-3 rounded-[10px] px-2 py-2 transition-colors hover:bg-accent/60">
                <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-[8px] bg-[color-mix(in_srgb,var(--warm)_14%,transparent)] text-warm"><BookOpenIcon className="size-3.5" /></span>
                <span className="min-w-0 flex-1 truncate text-[0.8125rem]">{ttl(t)}</span>
                <span className="shrink-0 text-[0.75rem] tabular-nums text-muted-foreground">{t.due}</span>
                <Button size="sm" variant="outline" className="h-7 shrink-0 px-2.5 text-[0.75rem]" onClick={() => setStatus(t.id, 'done')}>{tr('markDone')}</Button>
              </div>))}
            <Button size="sm" variant="ghost" className="mt-1 h-8 text-[0.75rem] text-muted-foreground" onClick={() => go('read')}>{tr('seeReadings')}</Button>
          </div>) : <p className="px-2 py-1 text-[0.8125rem] text-muted-foreground">{tr('noDueToday')}</p>}
        </Section>
      </div>
      <div className="space-y-3">
        {PERIODS.map((kind, i) => { const k = periodOf(kind, d), list = itemsOf(S.goals, k), n = list.filter(x => x.done).length
          const above = new Set(itemsOf(S.goals, parentOf(k)).map(x => x.id)), linked = list.filter(x => x.parent && above.has(x.parent)).length
          return (<motion.div key={kind} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * .04, duration: .2 }}>
            <Card role="button" tabIndex={0} onClick={() => go('goals', kind)} className="cursor-pointer p-4 transition-colors hover:bg-accent/40">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="eyebrow">{tr(GOAL_LABEL[kind])}</p>
                  <p className="mt-1 truncate text-[0.875rem] font-semibold">{periodLabel(k, fa)}</p>
                </div>
                <Badge className="shrink-0">{nf(n)} / {nf(list.length)}</Badge>
              </div>
              <Bar value={list.length ? n / list.length * 100 : 0} className="mt-3" />
              <div className="mt-2 flex items-center justify-between gap-2 text-[0.75rem] text-muted-foreground">
                <span className="truncate">{list.length ? list[0].text : tr('noGoals')}</span>
                <span className="shrink-0 tabular-nums">{nf(linked)} / {nf(list.length)} {tr('alignOf')}</span>
              </div>
            </Card></motion.div>) })}
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="section-title">{tr('cap')}</span>
            <Badge>{nf(S.tasks.filter(x => !x.done).length)}</Badge>
          </div>
          <div className="grid grid-cols-2 gap-3">{Object.entries(QC).map(([k, c]) => { const n = S.tasks.filter(x => x.q == k && !x.done).length
            return (<div key={k} className="rounded-[10px] bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] p-3">
              <div className="flex items-center gap-2"><span className="size-1.5 rounded-full" style={{ background: c }} /><span className="truncate text-[0.75rem] text-muted-foreground">{tr(k)}</span></div>
              <div className="mt-1.5 flex items-baseline gap-1"><b className={cn('text-[1.125rem] font-semibold tabular-nums', n > CAP && 'text-destructive')}>{nf(n)}</b><span className="text-[0.75rem] text-muted-foreground">/ {nf(CAP)}</span></div>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--foreground)_10%,transparent)]"><span className="block h-full rounded-full" style={{ width: `${Math.min(100, n / CAP * 100)}%`, background: n > CAP ? 'var(--destructive)' : c }} /></div>
            </div>) })}</div>
        </Card>
        <Card className="flex items-center justify-between gap-3 p-4">
          <Stat value={nf(doneToday)} label={tr('histTasks')} className="flex-1 bg-transparent px-0 py-0" />
          <span aria-hidden className="h-8 w-px bg-border/70" />
          <Stat value={nf(revDue.length)} label={tr('weekReview')} className="flex-1 bg-transparent px-0 py-0" />
        </Card>
      </div>
    </div>
  </div>)
}
const pickedCount = list => (list || []).length
