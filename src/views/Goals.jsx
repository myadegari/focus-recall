// Goals on three horizons, and the line that ties them: a week goal points at a
// month goal, a month at a year. The align tab shows what still floats free.
import { useEffect, useState } from 'react'
import { Swap, shown, swapContent, vt } from '../components/swap'
import { TargetIcon } from '../components/icons/target'
import { CheckIcon } from '../components/icons/check'
import { XIcon } from '../components/icons/x'
import { PlusIcon } from '../components/icons/plus'
import { useApp, today, uid } from '../store'
import { PERIODS, periodOf, prevPeriod, parentOf, periodLabel, itemsOf } from '../lib/periods'
import PeriodReview from '../components/PeriodReview'
import { Button, Card, Input, Badge, PageHeader, Section, Stat, Bar, Tabs, TabsList, TabsTrigger, cn, Label } from '../ui'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../components/ui/select'
import { Textarea } from '../components/ui/textarea'
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from '../components/ui/empty'
const TABS = { week: 'tabWeekly', month: 'tabMonthly', year: 'tabYearly' }
const parentList = (goals, k) => itemsOf(goals, parentOf(k))
function ParentPick({ item, list, onPick, className }) {
  const { tr } = useApp()
  if (!list.length) return null
  const ok = list.some(x => x.id == item.parent)
  return (<Select value={ok ? item.parent : 'none'} onValueChange={v => onPick(v == 'none' ? '' : v)}>
    <SelectTrigger className={cn('h-7 max-w-[11rem] rounded-full border-0 bg-[color-mix(in_srgb,var(--foreground)_5%,transparent)] px-2.5 text-[0.75rem] text-muted-foreground shadow-none', className)} aria-label={tr('parentGoal')}>
      <SelectValue />
    </SelectTrigger>
    <SelectContent>
      <SelectItem value="none">{tr('noParent')}</SelectItem>
      {list.map(x => <SelectItem key={x.id} value={x.id}>{x.text}</SelectItem>)}
    </SelectContent>
  </Select>)
}
export default function Goals({ tab: given, onTab, focus, clearFocus }) {
  const { S, up, tr, nf, fa, ask } = useApp()
  const [own, setOwn] = useState('week'), [drafts, setDrafts] = useState({ week: '', month: '', year: '' })
  const tab = given || own, setTab = v => swapContent(() => { setOwn(v); onTab?.(v) }, 'tab', 'goals:' + v)
  useEffect(() => { shown('tab', 'goals:' + tab) }, [tab])
  useEffect(() => { if (!focus || focus.kind !== 'goal' || focus.view !== 'goals') return
    if (focus.tab && focus.tab !== tab) setTab(focus.tab)
    clearFocus?.() }, [focus])
  const d = today(), cur = periodOf(tab == 'align' ? 'week' : tab, d), before = prevPeriod(cur)
  const draft = drafts[tab] || '', setDraft = v => setDrafts(x => ({ ...x, [tab]: v }))
  const g = S.goals[cur] || {}, items = g.items || [], done = items.filter(i => i.done).length
  const label = periodLabel(cur, fa), above = parentList(S.goals, cur)
  const save = patch => up(s => { s.goals[cur] = { ...(s.goals[cur] || {}), ...patch } })
  const patch = (id, v) => save({ items: items.map(i => i.id == id ? { ...i, ...v } : i) })
  const add = () => { const text = draft.trim(); if (!text) return; save({ items: [...items, { id: uid(), text, done: false }] }); setDraft('') }
  const tog = id => patch(id, { done: !items.find(i => i.id == id)?.done })
  const del = async id => {
    const item = items.find(i => i.id == id)
    if (!await ask({ title: tr('delete'), body: tr('delNamed').replace('{name}', item?.text || ''), ok: tr('delete') })) return
    up(s => {
    const current = s.goals[cur] || {}
    s.goals[cur] = { ...current, items: (current.items || []).filter(i => i.id != id) }
    for (const g of Object.values(s.goals)) for (const item of g.items || []) if (item.parent == id) item.parent = ''
    }) }
  const all = PERIODS.flatMap(p => { const k = periodOf(p, d); return itemsOf(S.goals, k).map(i => ({ ...i, kind: p, k })) })
  const linked = all.filter(i => i.parent && parentList(S.goals, i.k).some(x => x.id == i.parent))
  const linkedSet = new Set(linked.map(i => i.k + '|' + i.id))
  const orphans = all.filter(i => !linkedSet.has(i.k + '|' + i.id))
  return (<div>
    <PageHeader title={tr('goalsTitle')} sub={tr('goalsSub')} />
    <Tabs value={tab} onValueChange={setTab}><TabsList className="mb-5 grid w-full grid-cols-4 sm:inline-flex sm:w-auto">{[...PERIODS, 'align'].map(p => <TabsTrigger key={p} value={p} className="justify-center">{tr(p == 'align' ? 'alignTitle' : TABS[p])}</TabsTrigger>)}</TabsList></Tabs>
    <Swap key={tab} still={vt()} data-tab-panel>
      {tab != 'align' ? (<div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Section title={`${tr('goalsFor')} ${tr(TABS[tab])}`} hint={tr('goalsHint')}
          action={<Badge className={cn(done == items.length && items.length > 0 && 'bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-success')}>{nf(done)} / {nf(items.length)}</Badge>}>
          <p className="mb-3 text-[0.8125rem] font-medium text-primary">{label}</p>
          <Bar value={items.length ? done / items.length * 100 : 0} className="mb-4" />
          <div className="space-y-0.5">
            {items.map(i => (<div key={i.id} className="group/row flex items-center gap-2.5 rounded-[8px] px-1 py-2 transition-colors hover:bg-accent/60">
              <Button type="button" variant="ghost" size="icon-xs" onClick={() => tog(i.id)} aria-label={i.text} aria-pressed={!!i.done}
                className={cn('size-[18px] shrink-0 cursor-pointer rounded-full border-2 border-border bg-transparent p-0 hover:bg-transparent', i.done && 'border-primary bg-primary hover:bg-primary')}>
                {i.done && <CheckIcon className="size-2.5 text-primary-foreground" strokeWidth={3.5} />}</Button>
              <span className={cn('min-w-0 flex-1 text-[0.875rem]', i.done && 'text-muted-foreground line-through')}>{i.text}</span>
              <ParentPick item={i} list={above} onPick={v => patch(i.id, { parent: v })} className="hidden shrink-0 sm:inline-flex" />
              <Button variant="ghost" size="icon-xs" onClick={() => del(i.id)} aria-label={tr('delNamed').replace('{name}', i.text || '')} className="text-muted-foreground opacity-0 hover:bg-[color-mix(in_srgb,var(--destructive)_12%,transparent)] hover:text-destructive focus-visible:opacity-100 group-hover/row:opacity-100"><XIcon className="size-3.5" /></Button>
            </div>))}
            {!items.length && <Empty className="gap-2 p-6"><EmptyHeader><EmptyMedia variant="icon"><TargetIcon className="size-4" /></EmptyMedia><EmptyTitle className="text-[0.8125rem] font-normal text-muted-foreground">{tr('none')}</EmptyTitle></EmptyHeader></Empty>}
          </div>
          <div className="mt-3 flex gap-2">
            <Input value={draft} onChange={e => setDraft(e.target.value)} onKeyDown={e => e.key == 'Enter' && add()} placeholder={tr('addGoal')} aria-label={tr('addGoal')} className="h-10 flex-1" />
            <Button onClick={add} aria-label={tr('add')} className="h-10 shrink-0 px-3.5"><PlusIcon className="size-4" /><span className="hidden sm:inline">{tr('add')}</span></Button>
          </div>
        </Section>
        <div className="space-y-4">
          <Card className="p-4">
            <Label htmlFor="goal-review" className="mb-1.5 block text-[0.75rem] font-semibold text-muted-foreground">{tr('periodReview')}</Label>
            <Textarea id="goal-review" rows={4} defaultValue={g.review || ''} onBlur={e => save({ review: e.target.value })} placeholder={tr('reviewPh')} className="resize-none rounded-[10px] py-2 text-[0.875rem]" />
          </Card>
          <PeriodReview k={before} target={cur} />
        </div>
      </div>) : (<div className="space-y-4">
        <Section title={tr('alignTitle')} hint={tr('alignSub')}
          action={!!all.length && <Badge className={cn(linked.length == all.length && 'bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-success')}>{nf(linked.length)} / {nf(all.length)} {tr('alignOf')}</Badge>}>
          <div className="grid gap-3 sm:grid-cols-3">
            {PERIODS.map(p => { const k = periodOf(p, d), list = itemsOf(S.goals, k), n = list.filter(i => i.done).length
              const up_ = itemsOf(S.goals, parentOf(k))
              return (<div key={p} className="rounded-[12px] bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] p-3.5">
                <p className="eyebrow">{tr(TABS[p])}</p>
                <p className="mt-1 text-[0.8125rem] font-semibold">{periodLabel(k, fa)}</p>
                <div className="mt-3 flex items-baseline gap-1"><b className="text-[1.25rem] font-semibold tabular-nums">{nf(n)}</b><span className="text-[0.75rem] tabular-nums text-muted-foreground">/ {nf(list.length)}</span></div>
                <Bar value={list.length ? n / list.length * 100 : 0} className="mt-2" />
                <p className="mt-2 text-[0.75rem] leading-relaxed text-muted-foreground">{up_.length ? `${tr('parentGoal')}: ${up_.map(i => i.text).slice(0, 2).join(' · ')}` : tr('noParent')}</p>
              </div>) })}
          </div>
          <p className="mt-3 text-[0.75rem] leading-relaxed text-muted-foreground">{all.length && linked.length == all.length ? tr('allAligned') : tr('orphans')}</p>
        </Section>
        <Section title={tr('orphans')} action={<Stat value={nf(orphans.length)} label={tr('orphans')} className="bg-transparent px-0 py-0 text-center" />}>
          <div className="space-y-0.5">
            {orphans.map(i => { const above_ = itemsOf(S.goals, parentOf(i.k))
              return (<div key={i.k + i.id} className="flex flex-wrap items-center gap-2 rounded-[8px] px-1 py-1.5 hover:bg-accent/50">
                <span className="min-w-0 flex-1 text-[0.8125rem]">{i.text}</span>
                <span className="shrink-0 text-[0.75rem] text-muted-foreground">{periodLabel(i.k, fa)}</span>
                <ParentPick item={i} list={above_} onPick={v => up(s => { const it = (s.goals[i.k]?.items || []).find(x => x.id == i.id); if (it) it.parent = v })} className="shrink-0" />
              </div>) })}
            {!orphans.length && <p className="py-1 text-[0.8125rem] text-muted-foreground">{tr(all.length ? 'allAligned' : 'none')}</p>}
          </div>
        </Section>
      </div>)}
    </Swap>
  </div>)
}
