// Deep work: one ring, one task, and nothing else asking for attention.
import { motion } from 'framer-motion'
import { PlayIcon } from '../components/icons/play'
import { PauseIcon } from '../components/icons/pause'
import { RefreshCcwIcon } from '../components/icons/refresh-ccw'
import { SkipForwardIcon } from '../components/icons/skip-forward'
import { BellRingIcon } from '../components/icons/bell-ring'
import { useApp, today } from '../store'
import { Button, Card, Input, PageHeader, Stat, Tabs, TabsList, TabsTrigger, cn } from '../ui'
import { ButtonGroup } from '../components/ui/button-group'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../components/ui/select'
const MODES = ['f', 's', 'l']
export default function Focus() {
  const { S, P, tr, nf, num, fmt, ttl, dur, setMode, toggle, next, setDur, setTask, notify } = useApp(), C = 2 * Math.PI * 116
  const td = S.log.filter(l => l.d == today()), mins = td.reduce((a, l) => a + l.min, 0), total = dur(P.m)
  return (<div>
    <PageHeader title={tr('focus')} sub={tr('focusSub')} />
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1.15fr_1fr]">
      <Card className="relative flex flex-col items-center gap-6 overflow-hidden px-6 py-7 md:px-8 md:py-9">
        <Tabs value={P.m} onValueChange={setMode}><TabsList>{MODES.map(m => <TabsTrigger key={m} value={m}>{tr(m)}</TabsTrigger>)}</TabsList></Tabs>
        <div className="relative size-56 sm:size-64 lg:size-72">
          <svg viewBox="0 0 280 280" className="size-full -rotate-90">
            <circle cx="140" cy="140" r="116" fill="none" strokeWidth="8" stroke="var(--foreground)" strokeOpacity="0.09" />
            <motion.circle initial={false} cx="140" cy="140" r="116" fill="none" strokeWidth="8" strokeLinecap="round" stroke="var(--primary)" strokeDasharray={C}
              animate={{ strokeDashoffset: C * (P.left / total) }} transition={{ duration: .9, ease: 'linear' }} /></svg>
          <div className="absolute inset-0 grid place-content-center gap-1.5 text-center">
            <div className="text-4xl font-semibold tabular-nums tracking-[-.03em] sm:text-5xl lg:text-6xl" style={{ direction: 'ltr' }} id="tm">{fmt(P.left)}</div>
          </div></div>
        <ButtonGroup className="w-full">
          <Button className="h-11 flex-1" onClick={toggle}>{P.run ? <PauseIcon className="size-4" /> : <PlayIcon className="size-4" />}{P.run ? tr('pause') : tr('start')}</Button>
          <Button variant="outline" className="h-11 flex-1" aria-label={tr('reset')} title={tr('reset')} onClick={() => setMode(P.m)}><RefreshCcwIcon className="size-4" /><span className="hidden sm:inline">{tr('reset')}</span></Button>
          <Button variant="outline" className="h-11 flex-1" aria-label={tr('skip')} title={tr('skip')} onClick={() => next(false)}><SkipForwardIcon className="size-4" /><span className="hidden sm:inline">{tr('skip')}</span></Button>
        </ButtonGroup>
        <div className="flex w-full flex-col items-stretch gap-2 border-t border-border/60 pt-4 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <span className="meta">{tr('link')}</span>
          <Select value={P.task || 'none'} onValueChange={v => setTask(v == 'none' ? '' : v)}>
            <SelectTrigger className="w-full sm:max-w-[64%]" aria-label={tr('link')}><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="none">{tr('noTask')}</SelectItem>{S.tasks.filter(x => !x.done).map(x => <SelectItem key={x.id} value={x.id}>{ttl(x)}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </Card>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Stat value={nf(td.length)} label={tr('sess')} />
          <Stat value={nf(mins)} label={tr('mins')} />
        </div>
        <Card className="flex items-center justify-between p-4">
          <span className="meta">{tr('cycle')}</span>
          <div className="flex gap-1.5">{[0, 1, 2, 3].map(i => <span key={i} className={cn('h-1.5 w-6 rounded-full transition-colors', i < P.n % 4 ? 'bg-primary' : 'bg-[color-mix(in_srgb,var(--foreground)_12%,transparent)]')} />)}</div>
        </Card>
        <Card className="p-4">
          <p className="eyebrow mb-3">{tr('cfg')}</p>
          <div className="space-y-2">
            {MODES.map(k => (
              <div key={k} className="flex items-center justify-between gap-3">
                <span className="text-[0.8125rem] text-muted-foreground">{tr(k)}</span>
                <Input type="text" inputMode="numeric" aria-label={tr(k)} disabled={P.run} className="h-9 w-20 rounded-[8px] text-center tabular-nums disabled:opacity-50" defaultValue={nf(S.pomo[k])} key={k + S.pomo[k]}
                  onBlur={e => { const v = num(e.target.value); setDur(k, e.target.value); e.target.value = nf(v >= 1 ? Math.min(120, v) : S.pomo[k]) }} />
              </div>))}
          </div>
          <Button variant="outline" className="mt-3 w-full" onClick={() => notify(tr('test'), tr('fDone'))}><BellRingIcon className="size-4" />{tr('test')}</Button>
        </Card>
      </div>
    </div>
  </div>)
}
