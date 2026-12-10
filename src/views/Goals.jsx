import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { Swap, shown, swapContent, vt } from '../components/swap'
import { TargetIcon } from '../components/icons/target'
import { CheckIcon } from '../components/icons/check'
import { XIcon } from '../components/icons/x'
import { PlusIcon } from '../components/icons/plus'
import { useApp, today, uid } from '../store'
import { PERIODS, periodOf, prevPeriod, parentOf, periodLabel, itemsOf } from '../lib/periods'
import PeriodReview from '../components/PeriodReview'
import { Button, Card, Input, Badge, PageHeader, Tabs, TabsList, TabsTrigger, cn, Label } from '../ui'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../components/ui/select'
import { Textarea } from '../components/ui/textarea'
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from '../components/ui/empty'
const TABS = { week: 'tabWeekly', month: 'tabMonthly', year: 'tabYearly' }
// A goal only lines up if the period above it has a goal it points at.
const parentList = (goals, k) => itemsOf(goals, parentOf(k))
function ParentPick({ item, list, onPick, className }) {
  const { tr } = useApp()
  if (!list.length) return null
  const ok = list.some(x => x.id == item.parent)
  return (<Select value={ok ? item.parent : 'none'} onValueChange={v => onPick(v == 'none' ? '' : v)}>
    <SelectTrigger className={cn('h-7 max-w-[11rem] rounded-lg border-border/60 bg-transparent px-2 text-[0.75rem] text-muted-foreground', className)} aria-label={tr('parentGoal')}>
      <SelectValue />
    </SelectTrigger>
    <SelectContent>
      <SelectItem value="none">{tr('noParent')}</SelectItem>
      {list.map(x => <SelectItem key={x.id} value={x.id}>{x.text}</SelectItem>)}
    </SelectContent>
  </Select>)
}
export default function Goals({ tab: given, onTab }) {
  const { S, up, tr, nf, fa } = useApp()
  const [own, setOwn] = useState('week'), [drafts, setDrafts] = useState({ week: '', month: '', year: '' })
  const tab = given || own, setTab = v => swapContent(() => { setOwn(v); onTab?.(v) }, 'tab', 'goals:' + v)
  useEffect(() => { shown('tab', 'goals:' + tab) }, [tab])
  const d = today(), cur = periodOf(tab == 'align' ? 'week' : tab, d), before = prevPeriod(cur)
  const draft = drafts[tab] || '', setDraft = v => setDrafts(x => ({ ...x, [tab]: v }))
  const g = S.goals[cur] || {}, items = g.items || [], done = items.filter(i => i.done).length
  const label = periodLabel(cur, fa), above = parentList(S.goals, cur)
  const save = patch => up(s => { s.goals[cur] = { ...(s.goals[cur] || {}), ...patch } })
  const patch = (id, v) => save({ items: items.map(i => i.id == id ? { ...i, ...v } : i) })
  const add = () => { const text = draft.trim(); if (!text) return; save({ items: [...items, { id: uid(), text, done: false }] }); setDraft('') }
  const tog = id => patch(id, { done: !items.find(i => i.id == id)?.done })
  const del = id => save({ items: items.filter(i => i.id != id) })
  // Every goal of the three horizons, so alignment can be counted across all of them.
  const all = PERIODS.flatMap(p => { const k = periodOf(p, d); return itemsOf(S.goals, k).map(i => ({ ...i, kind: p, k })) })
  const linked = all.filter(i => i.parent && parentList(S.goals, i.k).some(x => x.id == i.parent))
  const orphans = all.filter(i => !i.parent)
  return (<div>
    <PageHeader title={tr('goalsTitle')} sub={tr('goalsSub')} />
    <Tabs value={tab} onValueChange={setTab}><TabsList className="mb-4 grid w-full grid-cols-4 sm:inline-flex sm:w-auto">{[...PERIODS, 'align'].map(p => <TabsTrigger key={p} value={p} className="justify-center sm:flex-none">{tr(p == 'align' ? 'alignTitle' : TABS[p])}</TabsTrigger>)}</TabsList></Tabs>
    <Swap key={tab} still={vt()} data-tab-panel>
      {tab != 'align' ? (<div className="space-y-4">
        <Card className="p-5 md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <div className="min-w-0"><h2 className="text-[1.0625rem] font-semibold tracking-[-.01em]">{tr('goalsFor')} {tr(TABS[tab])}</h2>
                <p className="mt-0.5 text-xs font-semibold text-primary/90">{label}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{tr('goalsHint')}</p></div>
            </div>
            <Badge className="mt-1 shrink-0 tabular-nums">{nf(done)} / {nf(items.length)}</Badge>
          </div>
          {!!items.length && <div className="mt-4 h-1 overflow-hidden rounded-full bg-foreground/10"><motion.span className="block h-full rounded-full bg-primary" initial={false} animate={{ width: `${done / items.length * 100}%` }} transition={{ type: 'spring', stiffness: 260, damping: 30 }} /></div>}
          <div className="mt-4 space-y-1.5">
            {items.map(i => (<div key={i.id} className="group/row flex items-center gap-2.5 rounded-2xl px-1.5 py-2 transition-colors hover:bg-accent/50">
              <Button variant="ghost" size="icon-xs" onClick={() => tog(i.id)} aria-label={i.text} className={cn('size-[18px] shrink-0 rounded-full border-2 border-border p-0 hover:bg-accent', i.done && 'border-primary bg-primary hover:bg-primary')}>
                {i.done && <CheckIcon className="size-2.5 text-primary-foreground" strokeWidth={3.5} />}</Button>
              <span className={cn('min-w-0 flex-1 text-sm', i.done && 'text-muted-foreground line-through')}>{i.text}</span>
              <ParentPick item={i} list={above} onPick={v => patch(i.id, { parent: v })} className="hidden shrink-0 sm:inline-flex" />
              <Button variant="ghost" size="icon-xs" onClick={() => del(i.id)} aria-label={tr('delete')} className="text-muted-foreground opacity-0 hover:bg-destructive/10 hover:text-destructive group-hover/row:opacity-100"><XIcon className="size-3.5" /></Button>
            </div>))}
            {!items.length && <Empty className="gap-2 p-4 md:p-6"><EmptyHeader><EmptyMedia variant="icon"><TargetIcon className="size-4" /></EmptyMedia><EmptyTitle className="text-sm font-normal text-muted-foreground">{tr('none')}</EmptyTitle></EmptyHeader></Empty>}
          </div>
          <div className="mt-3 flex gap-2"><Input value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => e.key == 'Enter' && add()} placeholder={tr('addGoal')} className="h-10 flex-1 rounded-xl text-sm" />
            <Button onClick={add} aria-label={tr('add')} className="h-10 shrink-0 px-3.5 sm:px-5"><PlusIcon className="size-4" /><span className="hidden sm:inline">{tr('add')}</span></Button></div>
          <div className="mt-6"><Label htmlFor="goal-review" className="mb-1.5 block">{tr('periodReview')}</Label>
            <Textarea id="goal-review" rows={4} defaultValue={g.review || ''} onBlur={e => save({ review: e.target.value })} placeholder={tr('reviewPh')} className="resize-none rounded-[12px] py-2 text-[0.875rem]" /></div>
        </Card>
        <PeriodReview k={before} target={cur} />
      </div>) : (<div className="space-y-4">
        <Card className="p-5 md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0"><h2 className="text-[1.0625rem] font-semibold tracking-[-.01em]">{tr('alignTitle')}</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{tr('alignSub')}</p></div>
            {!!all.length && <Badge className={cn('mt-1 shrink-0 tabular-nums', linked.length == all.length && 'bg-success/15 text-success')}>{nf(linked.length)} / {nf(all.length)} {tr('alignOf')}</Badge>}
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {PERIODS.map(p => { const k = periodOf(p, d), list = itemsOf(S.goals, k), n = list.filter(i => i.done).length
              const up_ = itemsOf(S.goals, parentOf(k))
              return (<div key={p} className="rounded-2xl border border-border/70 bg-background/30 p-3.5">
                <p className="text-[0.75rem] text-muted-foreground">{tr(TABS[p])}</p>
                <p className="mt-0.5 text-[0.8125rem] font-semibold">{periodLabel(k, fa)}</p>
                <div className="mt-2 flex items-baseline gap-1"><b className="text-lg font-bold tabular-nums">{nf(n)}</b><span className="text-[0.75rem] tabular-nums text-muted-foreground">/ {nf(list.length)}</span></div>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-foreground/10"><span className="block h-full rounded-full bg-primary" style={{ width: `${list.length ? n / list.length * 100 : 0}%` }} /></div>
                <p className="mt-2 text-[0.75rem] leading-relaxed text-muted-foreground">{up_.length ? `${tr('parentGoal')}: ${up_.map(i => i.text).slice(0, 2).join(' · ')}` : tr('noParent')}</p>
              </div>) })}
          </div>
          <p className="mt-3 text-[0.75rem] leading-relaxed text-muted-foreground">{all.length && linked.length == all.length ? tr('allAligned') : tr('orphans')}</p>
        </Card>
        <Card className="p-5 md:p-6">
          <h2 className="text-[0.9375rem] font-semibold tracking-[-.01em]">{tr('orphans')}</h2>
          <div className="mt-3 space-y-1">
            {orphans.map(i => { const above_ = itemsOf(S.goals, parentOf(i.k))
              return (<div key={i.k + i.id} className="flex flex-wrap items-center gap-2 rounded-xl px-1.5 py-1.5 hover:bg-accent/50">
                <span className="min-w-0 flex-1 text-[0.8125rem]">{i.text}</span>
                <span className="shrink-0 text-[0.75rem] text-muted-foreground">{periodLabel(i.k, fa)}</span>
                <ParentPick item={i} list={above_} onPick={v => up(s => { const it = (s.goals[i.k]?.items || []).find(x => x.id == i.id); if (it) it.parent = v })} className="shrink-0" />
              </div>) })}
            {!orphans.length && <p className="py-1 text-[0.8125rem] text-muted-foreground">{tr(all.length ? 'allAligned' : 'none')}</p>}
          </div>
        </Card>
      </div>)}
    </Swap>
  </div>)
}
