import { motion } from 'framer-motion'
import { PlayIcon } from '../components/icons/play'
import { PauseIcon } from '../components/icons/pause'
import { RefreshCcwIcon } from '../components/icons/refresh-ccw'
import { SkipForwardIcon } from '../components/icons/skip-forward'
import { BellRingIcon } from '../components/icons/bell-ring'
import { useApp, today } from '../store'
import { Button, Card, Input, PageHeader, Tabs, TabsList, TabsTrigger, cn } from '../ui'
import { ButtonGroup } from '../components/ui/button-group'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../components/ui/select'
export default function Focus() {
  const { S, P, tr, nf, fmt, ttl, dur, setMode, toggle, next, setDur, setTask, notify } = useApp(), C = 2 * Math.PI * 110
  const td = S.log.filter(l => l.d == today()), mins = td.reduce((a, l) => a + l.min, 0), total = dur(P.m), pct = Math.round((1 - P.left / total) * 100)
  return (<div>
    <PageHeader title={tr('focus')} sub={tr('focusSub')} />
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1.15fr_1fr]">
      <Card className="relative flex flex-col items-center gap-5 overflow-hidden p-6 md:gap-7 md:p-8">
        <Tabs value={P.m} onValueChange={setMode}><TabsList>{['f', 's', 'l'].map(m => <TabsTrigger key={m} value={m}>{tr(m)}</TabsTrigger>)}</TabsList></Tabs>
        <div className="relative size-52 sm:size-64 lg:size-72">
          <svg viewBox="0 0 260 260" className="size-full -rotate-90">
            <circle cx="130" cy="130" r="110" fill="none" strokeWidth="10" stroke="var(--foreground)" strokeOpacity="0.1" />
            <motion.circle initial={false} cx="130" cy="130" r="110" fill="none" strokeWidth="10" strokeLinecap="round" stroke="var(--primary)" strokeDasharray={C} animate={{ strokeDashoffset: C * (P.left / total) }} transition={{ duration: .9, ease: 'linear' }} /></svg>
          <div className="absolute inset-0 grid place-content-center gap-1 text-center">
            <div className="text-4xl font-bold tabular-nums sm:text-5xl lg:text-6xl" style={{ direction: 'ltr' }} id="tm">{fmt(P.left)}</div>
            <span className="text-[0.75rem] tabular-nums text-muted-foreground">{nf(pct)}{tr('pct')}</span>
          </div></div>
        <ButtonGroup className="w-full has-[>[data-slot=button-group]]:gap-0">
          <Button className="flex-1" onClick={toggle}>{P.run ? <PauseIcon className="size-4" /> : <PlayIcon className="size-4" />}{P.run ? tr('pause') : tr('start')}</Button>
          <Button variant="outline" className="flex-1" aria-label={tr('reset')} title={tr('reset')} onClick={() => setMode(P.m)}><RefreshCcwIcon className="size-4" /><span className="hidden sm:inline">{tr('reset')}</span></Button>
          <Button variant="outline" className="flex-1" aria-label={tr('skip')} title={tr('skip')} onClick={next}><SkipForwardIcon className="size-4" /><span className="hidden sm:inline">{tr('skip')}</span></Button>
        </ButtonGroup>
        <div className="flex w-full flex-col items-stretch gap-2 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-3"><span className="text-muted-foreground">{tr('link')}</span>
          <Select value={P.task || 'none'} onValueChange={v => setTask(v == 'none' ? '' : v)}><SelectTrigger className="w-full sm:max-w-[62%]" aria-label={tr('link')}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">{tr('noTask')}</SelectItem>{S.tasks.filter(x => !x.done).map(x => <SelectItem key={x.id} value={x.id}>{ttl(x)}</SelectItem>)}</SelectContent></Select></div>
      </Card>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-4">{[[td.length, tr('sess')], [mins, tr('mins')]].map(([v, l]) => <Card key={l} className="p-5"><b className="block text-3xl font-bold tabular-nums">{nf(v)}</b><span className="mt-1 block text-[0.75rem] leading-tight text-muted-foreground">{l}</span></Card>)}</div>
        <Card className="flex items-center justify-between p-5"><b className="text-sm">{tr('cycle')}</b><div className="flex gap-2">{[0, 1, 2, 3].map(i => <span key={i} className={cn('size-3 rounded-full transition-colors', i < P.n % 4 ? 'bg-primary' : 'bg-foreground/15')} />)}</div></Card>
        <Card className="space-y-3 p-5"><b className="text-sm">{tr('cfg')}</b>
          {['f', 's', 'l'].map(k => <div key={k} className="flex items-center justify-between gap-3 text-sm"><span className="text-muted-foreground">{tr(k)}</span><Input type="text" inputMode="numeric" aria-label={tr(k)} className="h-9 w-20 rounded-xl text-center tabular-nums" defaultValue={nf(S.pomo[k])} key={k + S.pomo[k]} onBlur={e => setDur(k, e.target.value)} /></div>)}
          <Button variant="outline" className="w-full" onClick={() => notify(tr('test'), tr('fDone'))}><BellRingIcon className="size-4" />{tr('test')}</Button></Card>
      </div></div></div>)
}
