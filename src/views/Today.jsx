// Today: the one page that plans the day. The frog, the three things, the
// routines, the mood, and the loose ends of the day in one timeline.
import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckIcon } from '../components/icons/check'
import { SunIcon } from '../components/icons/sun'
import { MoonIcon } from '../components/icons/moon'
import { BookOpenIcon } from '../components/icons/book-open'
import { XIcon } from '../components/icons/x'
import { PlusIcon } from '../components/icons/plus'
import { TimerIcon } from '../components/icons/timer'
import { CircleIcon } from '../components/icons/circle'
import { dayStream } from '../lib/features'
import { useApp, today, QC, uid, INT, DOW, tagKey, jsDay, runsOn } from '../store'
import { useOptionalToast } from '../components/ui/toast'
import TaskGuide from '../components/TaskGuide'
import { Button, Card, Input, Badge, PageHeader, Section, Chip, cn, Label } from '../ui'
import { Textarea } from '../components/ui/textarea'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../components/ui/select'
const ORDER = { do: 0, plan: 1, delegate: 2, drop: 3 }, CAP = 8, SLOTS = [0, 1, 2]
export default function Today() {
  const { S, up, tr, nf, num, ttl, fd, setStatus, syncNow } = useApp(), [drafts, setDrafts] = useState({ am: '', pm: '', acts: '', skip: '' }), [changing, setChanging] = useState(false)
  const toast = useOptionalToast(), [add, setAdd] = useState(null)
  const d = today(), p = S.plan[d] || {}, open = S.tasks.filter(t => !t.done)
  const stream = dayStream(S, d)
  const streamLabel = e => e.kind == 'focus' ? tr('streamFocus') : e.kind == 'routine' ? e.routine.text : ttl(e.task)
  const streamSub = e => e.kind == 'focus' ? nf(e.min) + ' ' + tr('streamMin') + (e.task ? ' · ' + e.task.title : '') : e.task && e.task.due && e.cat == 'due' ? fd(e.task.due) : ''
  const [edit, setEdit] = useState({ am: false, pm: false }), [newDays, setNewDays] = useState([])
  const WD = tr('wdS').split(','), WDF = tr('wd').split(',')
  const sorted = [...open].sort((a, b) => ORDER[a.q] - ORDER[b.q])
  const find = id => S.tasks.find(t => t.id == id)
  const options = t => (t && !sorted.some(x => x.id == t.id) ? [...sorted, t] : sorted)
  const frog = find(p.frog), mits = (p.mits || []).map(find), picked = mits.filter(Boolean)
  const left = picked.filter(t => !t.done).length, est = picked.filter(t => !t.done).reduce((a, t) => a + (t.est || 0), 0), doneN = picked.filter(t => t.done).length
  const setPlan = patch => up(s => { s.plan[d] = { ...(s.plan[d] || {}), ...patch } })
  const setSlot = (i, id) => { const next = [...(p.mits || ['', '', ''])]; next[i] = id == 'none' ? '' : id; setPlan({ mits: next }) }
  const setEst = (id, v) => up(s => { const t = s.tasks.find(x => x.id == id); if (t) t.est = num(v) })
  const answer = (k, v) => setPlan({ [k]: v })
  const ticks = p.ticks || {}, on = k => ticks[k] || []
  const tick = (k, id) => setPlan({ ticks: { ...ticks, [k]: on(k).includes(id) ? on(k).filter(x => x != id) : [...on(k), id] } })
  const draft = k => drafts[k], setDraft = (k, v) => setDrafts(x => ({ ...x, [k]: v }))
  const addRoutine = k => { const text = (drafts[k] || '').trim(); if (!text) return
    const days = DOW.filter(x => newDays.includes(x))
    up(s => { s.routines[k] = [...(s.routines[k] || []), { id: uid(), text, days }] }); setNewDays([]); setDraft(k, '') }
  const todayDow = jsDay(d), todays = k => (S.routines[k] || []).filter(r => runsOn(r, todayDow))
  const cycleRoutine = (k, id) => up(s => { const r = (s.routines[k] || []).find(x => x.id == id); if (!r) return
    const days = r.days || DOW.slice(), i = days.indexOf(todayDow); if (i < 0) days.push(todayDow); else days.splice(i, 1); r.days = [...days].sort((a, b) => DOW.indexOf(a) - DOW.indexOf(b)) })
  const delRoutine = (k, id) => up(s => { s.routines[k] = (s.routines[k] || []).filter(r => r.id != id) })
  const addReading = t => { const id = uid()
    up(s => { s.items.push({ id, title: t.title, date: today(), done: INT.map(() => false) }) }); syncNow()
    toast?.toast({ title: tr('readAdded'), description: tr('readAddedSub') }) }
  const addTask = (quad, title, tag, book = '', unit = '') => { if (!title) return
    const id = uid(); up(s => { s.tasks.push({ id, title, q: quad, due: '', src: '', done: false, tag, book, unit }) })
    if (add === 'frog') { setPlan({ frog: id }); setChanging(false) } else setSlot(add, id)
    toast?.toast({ title: tr(quad), description: tr(quad + 'S') }) }
  const list = k => p[k] || []
  const addItem = k => { const text = (drafts[k] || '').trim(); if (!text) return; setPlan({ [k]: [...list(k), { id: uid(), text, done: false }] }); setDraft(k, '') }
  const toggleItem = (k, id) => setPlan({ [k]: list(k).map(i => i.id == id ? { ...i, done: !i.done } : i) })
  const delItem = (k, id) => setPlan({ [k]: list(k).filter(i => i.id != id) })
  const Circle = ({ on: filled, color, label, onClick }) => (
    <button type="button" onClick={onClick} aria-label={label} aria-pressed={!!filled}
      className="grid size-[18px] shrink-0 cursor-pointer place-items-center rounded-full border-2 p-0 transition-colors"
      style={{ borderColor: color || 'var(--border)', background: filled ? (color || 'var(--success)') : 'transparent' }}>
      {filled && <CheckIcon className="size-2.5 text-white" strokeWidth={3.5} />}
    </button>)
  const CATS = [['due', 'streamCatDue'], ['today', 'streamCatToday'], ['done', 'streamCatDone']]
  return (<div>
    <PageHeader title={tr('todayTitle')} sub={tr('todaySub')} />
    <div className="space-y-4">
      {/* the frog */}
      <Card className="relative overflow-hidden p-5 md:p-6">
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_15rem] md:items-center md:gap-8">
          <div className="min-w-0">
            <p className="eyebrow">{tr('frog')}</p>
            <p className="mt-1.5 max-w-lg text-[0.8125rem] leading-relaxed text-muted-foreground">{tr('frogSub')}</p>
            <div className="mt-4">
              {frog && !changing ? (
                <div className="rounded-[12px] bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] px-4 py-3.5">
                  <div className="flex items-start gap-2.5">
                    <span aria-hidden className="mt-[8px] size-2 shrink-0 rounded-full" style={{ background: QC[frog.q] }} />
                    <p className={cn('min-w-0 flex-1 text-[1.0625rem] font-semibold leading-snug tracking-[-.015em]', frog.done && 'text-muted-foreground line-through')}>{ttl(frog)}</p>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 ps-4.5">
                    <p className="me-auto flex flex-wrap items-center gap-x-1.5 text-[0.75rem] text-muted-foreground">
                      <span>{tr(frog.q)}</span>
                      {!!frog.est && <><span aria-hidden>·</span><span className="tabular-nums">{nf(frog.est)} {tr('minShort')}</span></>}
                      {!!frog.tag && <><span aria-hidden>·</span><span className="font-medium text-primary">{tr(tagKey(frog.tag))}</span></>}
                    </p>
                    <Button type="button" variant="link" size="sm" onClick={() => setChanging(true)} className="h-auto px-0 text-[0.75rem] font-medium text-muted-foreground hover:text-foreground">{tr('change')}</Button>
                    {frog.done && !frog.src && !S.items.some(i => i.title == frog.title) && (
                      <Button variant="outline" size="sm" onClick={() => addReading(frog)}><BookOpenIcon className="size-3.5" />{tr('addToReading')}</Button>)}
                    {frog.done
                      ? <span className="inline-flex items-center gap-1.5 text-[0.8125rem] font-medium text-success"><CheckIcon className="size-4" />{tr('done')}</span>
                      : <Button size="sm" onClick={() => setStatus(frog.id, 'done')}><CheckIcon className="size-3.5" />{tr('markDone')}</Button>}
                  </div>
                </div>
              ) : !options(frog).length ? (
                <p className="max-w-md text-[0.8125rem] leading-relaxed text-muted-foreground">{tr('noTasksToday')}</p>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <Select value={frog ? p.frog : 'none'} onValueChange={v => { if (v == '__new') return setAdd('frog'); setPlan({ frog: v == 'none' ? '' : v }); setChanging(false) }}>
                    <SelectTrigger className="h-11 w-full sm:max-w-sm" aria-label={tr('frog')}><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="none">{tr('chooseTask')}</SelectItem><SelectItem value="__new" className="font-medium text-primary"><PlusIcon className="size-4" />{tr('newTask')}</SelectItem>{options(frog).map(t => <SelectItem key={t.id} value={t.id}>{ttl(t)}</SelectItem>)}</SelectContent>
                  </Select>
                  {frog && <Button type="button" variant="ghost" size="sm" onClick={() => setChanging(false)} className="text-[0.8125rem] font-medium text-muted-foreground hover:text-foreground">{tr('close')}</Button>}
                </div>)}
            </div>
          </div>
          <p className="max-w-[18rem] border-t border-border/60 pt-3 text-[0.75rem] leading-relaxed text-muted-foreground md:border-s md:border-t-0 md:ps-6 md:pt-0">{tr('focus90')}</p>
        </div>
      </Card>

      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        <Section title={tr('three')} hint={tr('threeSub')}>
          <div className="space-y-1.5">
            {SLOTS.map(i => { const t = mits[i]
              return (<div key={i} className="flex flex-wrap items-center gap-2 rounded-[10px] px-1 py-1.5 transition-colors hover:bg-accent/50">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)] text-[0.75rem] font-semibold tabular-nums text-muted-foreground">{nf(i + 1)}</span>
                <Select value={t ? (p.mits || [])[i] : 'none'} onValueChange={v => { if (v == '__new') return setAdd(i); setSlot(i, v) }}>
                  <SelectTrigger className="h-9 min-w-0 flex-1 rounded-[8px] border-0 bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] px-2.5 text-[0.8125rem] shadow-none" aria-label={tr('three')}><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="none">{tr('slot')}</SelectItem><SelectItem value="__new" className="font-medium text-primary"><PlusIcon className="size-4" />{tr('newTask')}</SelectItem>{options(t).map(x => <SelectItem key={x.id} value={x.id}>{ttl(x)}</SelectItem>)}</SelectContent>
                </Select>
                {t && t.tag && <span className={cn('shrink-0 text-[0.75rem] font-medium', t.done ? 'text-muted-foreground' : 'text-primary')}>{tr(tagKey(t.tag))}</span>}
                {t && <Input inputMode="numeric" className="h-8 w-14 rounded-[8px] px-2 text-center text-[0.75rem] tabular-nums" aria-label={tr('estimate')} defaultValue={t.est ? nf(t.est) : ''} key={t.id + ':' + (t.est || '')} onBlur={e => setEst(t.id, e.target.value)} />}
                {t && !t.done && <Button variant="ghost" size="icon-sm" title={tr('markDone')} aria-label={tr('markDone')} onClick={() => setStatus(t.id, 'done')} className="text-muted-foreground hover:text-success"><CheckIcon className="size-4" /></Button>}
                {t && t.done && <CheckIcon className="size-4 shrink-0 text-success" />}
              </div>) })}
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-3 text-[0.75rem] text-muted-foreground">
            <span>{tr('estTotal')}</span>
            <b className="tabular-nums text-foreground">{nf(est)} {tr('minShort')} · {nf(doneN)}/{nf(picked.length || 0)}</b>
          </div>
          {left == 0 && picked.length > 0 && <p className="mt-2 text-[0.8125rem] text-success">{tr('allThree')}</p>}
        </Section>
        <Section title={tr('rpm')} hint={tr('rpmSub')}>
          <div className="space-y-3">
            {['want', 'why', 'step'].map((k, i) => (<div key={k}>
              <Label htmlFor={'rpm-' + k} className="mb-1.5 flex items-center gap-2 text-[0.75rem]"><b className="grid size-5 place-items-center rounded-full bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)] tabular-nums">{nf(i + 1)}</b>{tr(k)}</Label>
              <Textarea id={'rpm-' + k} rows={2} defaultValue={p[k] || ''} onBlur={e => answer(k, e.target.value)} className="min-h-0 rounded-[10px] py-2 text-[0.875rem]" />
            </div>))}
          </div>
        </Section>
      </div>

      {/* the loose ends of the day */}
      <Section title={tr('dayStream')} hint={tr('streamSub')} bodyClassName="p-4 md:p-5" action={!!stream.length && <Badge>{nf(stream.length)}</Badge>}>
        {!stream.length ? <p className="text-[0.8125rem] leading-relaxed text-muted-foreground">{tr('streamEmpty')}</p> : (
          <div className="relative">
            <span aria-hidden className="absolute inset-y-2 start-[14px] w-px bg-border/70" />
            <div className="space-y-3">
              {CATS.map(([cat, label]) => { const rows = stream.filter(e => e.cat == cat); if (!rows.length) return null
                return (<div key={cat}>
                  <p className="mb-1 ps-9 text-[0.6875rem] font-semibold tracking-[.05em] text-muted-foreground">{tr(label)}</p>
                  <div className="space-y-0.5">{rows.map(e => {
                    const Icon = e.kind == 'focus' ? TimerIcon : e.kind == 'routine' ? SunIcon : e.kind == 'review' ? BookOpenIcon : CircleIcon
                    return (<div key={e.kind + e.id} className="flex items-start gap-2.5 rounded-[8px] py-1.5 pe-1 transition-colors hover:bg-accent/50">
                      <span className="relative z-10 grid size-[29px] shrink-0 place-items-center rounded-full bg-card ring-1 ring-border/70"><Icon className="size-3.5 text-muted-foreground" /></span>
                      <span className={cn('min-w-0 flex-1 pt-[4px] text-[0.8125rem] leading-snug', e.done && 'text-muted-foreground line-through')}>{streamLabel(e)}</span>
                      {!!streamSub(e) && <span className="shrink-0 pt-[4px] text-[0.75rem] tabular-nums text-muted-foreground">{streamSub(e)}</span>}
                    </div>) })}</div>
                </div>) })}
            </div>
          </div>)}
      </Section>

      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        <Section title={tr('moodTitle')} hint={tr('moodSub')}>
          <div className="flex flex-wrap gap-1.5">{[1, 2, 3, 4].map(n => <Chip key={n} active={p.mood == n} onClick={() => setPlan({ mood: p.mood == n ? 0 : n })}>{tr('mood' + n)}</Chip>)}</div>
          <div className="mt-4 space-y-3">
            {['energy', 'thanks'].map(k => (<div key={k}><Label htmlFor={'mood-' + k} className="mb-1.5 block text-[0.75rem]">{tr(k)}</Label>
              <Input id={'mood-' + k} defaultValue={p[k] || ''} onBlur={e => answer(k, e.target.value)} className="h-10" /></div>))}
          </div>
        </Section>
        <Section title={tr('routines')} hint={`${tr('routineAm')} · ${tr('routinePm')}`}>
          {['am', 'pm'].map(k => { const all = S.routines[k] || []
            return (<div key={k} className="mb-4 last:mb-0">
              <div className="mb-1.5 flex items-center gap-2 text-[0.75rem] font-semibold text-muted-foreground">
                {k == 'am' ? <SunIcon className="size-3.5" /> : <MoonIcon className="size-3.5" />}{tr('routine' + (k == 'am' ? 'Am' : 'Pm'))}
                {all.length > todays(k).length && <span className="font-normal">· {tr('todayOnly')}</span>}
                <Button type="button" variant="ghost" size="sm" onClick={() => setEdit(o => ({ am: k == 'am' ? !o.am : false, pm: k == 'pm' ? !o.pm : false }))} className="ms-auto h-7 px-2 text-[0.75rem] font-medium text-muted-foreground hover:text-foreground">{tr(edit[k] ? 'close' : 'routineEdit')}</Button>
              </div>
              {todays(k).map(r => (<div key={r.id} className="group/row flex items-center gap-2 rounded-[8px] px-1 py-1.5 transition-colors hover:bg-accent/50">
                <Circle on={on(k).includes(r.id)} label={r.text} onClick={() => tick(k, r.id)} color="var(--success)" />
                <span className={cn('min-w-0 flex-1 truncate text-[0.8125rem]', on(k).includes(r.id) && 'text-muted-foreground line-through')}>{r.text}</span>
                {r.days && r.days.length > 0 && <span className="shrink-0 text-[0.75rem] tabular-nums text-muted-foreground">{nf(r.days.length)}/{nf(DOW.length)}</span>}
                <Button variant="ghost" size="icon-xs" onClick={() => delRoutine(k, r.id)} aria-label={tr('delete')} className="text-muted-foreground opacity-0 hover:bg-[color-mix(in_srgb,var(--destructive)_12%,transparent)] hover:text-destructive group-hover/row:opacity-100"><XIcon className="size-3.5" /></Button>
              </div>))}
              {!todays(k).length && <p className="px-1 text-[0.75rem] text-muted-foreground">{tr('noneToday')}</p>}
              {edit[k] && all.map(r => (<div key={r.id} className="group/row flex flex-wrap items-center gap-2 rounded-[8px] px-1 py-1.5 hover:bg-accent/50">
                <span className="min-w-0 flex-1 truncate text-[0.8125rem]">{r.text}</span>
                <div className="flex gap-1">{DOW.map((dd, i) => <Button key={dd} type="button" variant="ghost" size="icon-xs" onClick={() => cycleRoutine(k, r.id)} aria-label={r.text + ' ' + WDF[i]} title={WDF[i]} aria-pressed={runsOn(r, i)}
                  className={cn('size-6 rounded-full text-[0.6875rem]', runsOn(r, i) ? 'bg-[color-mix(in_srgb,var(--primary)_14%,transparent)] text-primary' : 'bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)] text-muted-foreground hover:text-foreground')}>{WD[i]}</Button>)}</div>
                <Button variant="ghost" size="icon-xs" onClick={() => delRoutine(k, r.id)} aria-label={tr('delete')} className="text-muted-foreground opacity-0 hover:bg-[color-mix(in_srgb,var(--destructive)_12%,transparent)] hover:text-destructive group-hover/row:opacity-100"><XIcon className="size-3.5" /></Button>
              </div>))}
              {edit[k] && <div className="mt-2 rounded-[10px] bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] px-2.5 py-2">
                <span className="text-[0.75rem] text-muted-foreground">{tr('routineNew')}</span>
                <div className="mt-1.5 flex gap-1">{DOW.map((dd, i) => <Button key={dd} type="button" variant="ghost" size="icon-xs" aria-pressed={newDays.includes(dd)} title={WDF[i]} onClick={() => setNewDays(v => v.includes(dd) ? v.filter(x => x != dd) : [...v, dd])}
                  className={cn('size-6 rounded-full text-[0.6875rem]', newDays.includes(dd) ? 'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground' : 'bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)] text-muted-foreground hover:text-foreground')}>{WD[i]}</Button>)}</div>
              </div>}
              <div className="mt-2 flex gap-2"><Input value={draft(k)} onChange={e => setDraft(k, e.target.value)} onKeyDown={e => e.key == 'Enter' && addRoutine(k)} placeholder={tr('addRoutine')} className="h-9 text-[0.8125rem]" />
                <Button variant="outline" size="icon-sm" onClick={() => addRoutine(k)} aria-label={tr('add')} className="shrink-0"><PlusIcon className="size-4" /></Button></div>
            </div>) })}
        </Section>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
        {[['acts', 'actsTitle', 'actsSub', 'actsPh'], ['skip', 'skipTitle', 'skipSub', 'skipPh']].map(([k, title, sub, ph]) => (
          <Section key={k} title={tr(title)} hint={tr(sub)}
            action={k == 'acts' && !!list(k).length && <Badge>{nf(list(k).filter(i => i.done).length)} / {nf(list(k).length)}</Badge>}>
            <div className="space-y-0.5">
              {list(k).map(i => (<div key={i.id} className="group/row flex items-center gap-2.5 rounded-[8px] px-1 py-1.5 transition-colors hover:bg-accent/50">
                {k == 'acts'
                  ? <Circle on={i.done} label={i.text} onClick={() => toggleItem(k, i.id)} color="var(--success)" />
                  : <span aria-hidden className="grid size-[18px] shrink-0 place-items-center rounded-full border-2 border-dashed border-border text-muted-foreground"><XIcon className="size-2.5" strokeWidth={3} /></span>}
                <span className={cn('min-w-0 flex-1 text-[0.8125rem]', i.done && 'text-muted-foreground line-through', k == 'skip' && 'text-muted-foreground')}>{i.text}</span>
                <Button variant="ghost" size="icon-xs" onClick={() => delItem(k, i.id)} aria-label={tr('delete')} className="text-muted-foreground opacity-0 hover:bg-[color-mix(in_srgb,var(--destructive)_12%,transparent)] hover:text-destructive group-hover/row:opacity-100"><XIcon className="size-3.5" /></Button>
              </div>))}
              {!list(k).length && <p className="px-1 py-0.5 text-[0.75rem] text-muted-foreground">{tr('none')}</p>}
              <div className="mt-2 flex gap-2"><Input value={draft(k)} onChange={e => setDraft(k, e.target.value)} onKeyDown={e => e.key == 'Enter' && addItem(k)} placeholder={tr(ph)} className="h-9 text-[0.8125rem]" />
                <Button variant="outline" size="icon-sm" onClick={() => addItem(k)} aria-label={tr('add')} className="shrink-0"><PlusIcon className="size-4" /></Button></div>
            </div>
          </Section>))}
      </div>

      <Card className="grid gap-3 p-4 sm:grid-cols-2">
        {['project', 'benefit'].map(k => (<div key={k} className="min-w-0"><Label htmlFor={'pb-' + k} className="mb-1.5 block text-[0.75rem]">{tr(k)}</Label>
          <Input id={'pb-' + k} defaultValue={p[k] || ''} onBlur={e => answer(k, e.target.value)} className="h-10" /></div>))}
      </Card>

      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <span className="section-title">{tr('cap')}</span>
          <Badge>{nf(S.tasks.filter(t => !t.done).length)}</Badge>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{Object.entries(QC).map(([k, c]) => { const n = S.tasks.filter(t => t.q == k && !t.done).length
          return (<div key={k} className="rounded-[10px] bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] p-3">
            <div className="flex items-center gap-2"><span className="size-1.5 rounded-full" style={{ background: c }} /><span className="truncate text-[0.75rem] text-muted-foreground">{tr(k)}</span></div>
            <div className="mt-1.5 flex items-baseline gap-1"><b className={cn('text-[1.125rem] font-semibold tabular-nums', n > CAP && 'text-destructive')}>{nf(n)}</b><span className="text-[0.75rem] text-muted-foreground">/ {nf(CAP)}</span></div>
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--foreground)_10%,transparent)]"><span className="block h-full rounded-full" style={{ width: `${Math.min(100, n / CAP * 100)}%`, background: n > CAP ? 'var(--destructive)' : c }} /></div>
          </div>) })}</div>
      </Card>
    </div>
    <TaskGuide open={add !== null} ask onClose={() => setAdd(null)} onDone={({ quad, title, tag, book, unit }) => addTask(quad, title, tag, book, unit)} />
  </div>)
}
