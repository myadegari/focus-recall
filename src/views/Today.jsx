import { useState } from 'react'
import { CheckIcon } from '../components/icons/check'
import { SunIcon } from '../components/icons/sun'
import { MoonIcon } from '../components/icons/moon'
import { BookOpenIcon } from '../components/icons/book-open'
import { XIcon } from '../components/icons/x'
import { PlusIcon } from '../components/icons/plus'
import { useApp, today, QC, uid, INT, DOW, tagKey, jsDay, runsOn } from '../store'
import { useOptionalToast } from '../components/ui/toast'
import TaskGuide from '../components/TaskGuide'
import { Button, Card, Input, Badge, PageHeader, cn, Label } from '../ui'
import { Textarea } from '../components/ui/textarea'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../components/ui/select'
const ORDER = { do: 0, plan: 1, delegate: 2, drop: 3 }, CAP = 8, SLOTS = [0, 1, 2]
export default function Today() {
  const { S, up, tr, nf, num, ttl, setStatus, syncNow } = useApp(), [drafts, setDrafts] = useState({ am: '', pm: '', acts: '', skip: '' }), [changing, setChanging] = useState(false)
  const toast = useOptionalToast(), [add, setAdd] = useState(null)
  const d = today(), p = S.plan[d] || {}, open = S.tasks.filter(t => !t.done)
  const [edit, setEdit] = useState({ am: false, pm: false }), [newDays, setNewDays] = useState([])
  const WD = tr('wdS').split(','), WDF = tr('wd').split(',')
  const sorted = [...open].sort((a, b) => ORDER[a.q] - ORDER[b.q])
  const find = id => S.tasks.find(t => t.id == id)
  // a selected task that is done (or no longer open) must still appear in the list, or the select would look empty
  const options = t => (t && !sorted.some(x => x.id == t.id) ? [...sorted, t] : sorted)
  const frog = find(p.frog), mits = (p.mits || []).map(find), picked = mits.filter(Boolean)
  const left = picked.filter(t => !t.done).length, est = picked.filter(t => !t.done).reduce((a, t) => a + (t.est || 0), 0), doneN = picked.filter(t => t.done).length
  const setPlan = patch => up(s => { s.plan[d] = { ...(s.plan[d] || {}), ...patch } })
  const setSlot = (i, id) => { const next = [...(p.mits || ['', '', ''])]; next[i] = id == 'none' ? '' : id; setPlan({ mits: next }) }
  const setEst = (id, v) => up(s => { const t = s.tasks.find(x => x.id == id); if (t) t.est = num(v) })
  const answer = (k, v) => setPlan({ [k]: v })
  const ticks = p.ticks || {}, on = k => ticks[k] || []
  const tick = (k, id) => setPlan({ ticks: { ...ticks, [k]: on(k).includes(id) ? on(k).filter(x => x != id) : [...on(k), id] } })
  const draft = k => drafts[k], setDraft = (k, v) => setDrafts(d => ({ ...d, [k]: v }))
  const addRoutine = k => { const text = (drafts[k] || '').trim(); if (!text) return
    const days = DOW.filter(d => newDays.includes(d))
    up(s => { s.routines[k] = [...(s.routines[k] || []), { id: uid(), text, days }] }); setNewDays([]); setDraft(k, '') }
  // a routine only shows on the weekdays it is scheduled for
  const todayDow = jsDay(d), todays = k => (S.routines[k] || []).filter(r => runsOn(r, todayDow))
  const cycleRoutine = (k, id) => up(s => { const r = (s.routines[k] || []).find(r => r.id == id); if (!r) return
    const days = r.days || DOW.slice(), i = days.indexOf(todayDow); if (i < 0) days.push(todayDow); else days.splice(i, 1); r.days = [...days].sort((a, b) => DOW.indexOf(a) - DOW.indexOf(b)) })
  const delRoutine = (k, id) => up(s => { s.routines[k] = (s.routines[k] || []).filter(r => r.id != id) })
  // day lists: 'acts' = activities & challenges, 'skip' = what I decided not to do today
  // a finished task can be logged as a reading: its reviews are then scheduled automatically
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
  return (<div>
    <PageHeader title={tr('todayTitle')} sub={tr('todaySub')} />
    <div className="space-y-4">
      <div>
        <Card className="p-5 md:p-6">
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_14rem] md:items-center md:gap-8">
            <div className="min-w-0">
              <h2 className="text-[1.0625rem] font-semibold tracking-[-.01em]">{tr('frog')}</h2>
              <p className="mt-1 max-w-lg text-[0.8125rem] leading-relaxed text-muted-foreground">{tr('frogSub')}</p>
              <div className="mt-4">
                {frog && !changing ? (
                  <div className="rounded-2xl bg-background/40 px-4 py-4 ring-1 ring-border/60">
                    <div className="flex items-start gap-2.5">
                      <span aria-hidden className="mt-[9px] size-2.5 shrink-0 rounded-full" style={{ background: QC[frog.q] }} />
                      <p className={cn('min-w-0 flex-1 text-[1.0625rem] font-semibold leading-snug tracking-[-.01em]', frog.done && 'text-muted-foreground line-through')}>{ttl(frog)}</p>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 ps-5">
                      <p className="me-auto flex flex-wrap items-center gap-x-1.5 text-[0.75rem] text-muted-foreground">
                        <span>{tr(frog.q)}</span>
                        {!!frog.est && <><span aria-hidden>·</span><span className="tabular-nums">{nf(frog.est)} {tr('minShort')}</span></>}
                        {!!frog.tag && <><span aria-hidden>·</span><span className="font-medium text-primary">{tr(tagKey(frog.tag))}</span></>}
                      </p>
                      {<Button type="button" variant="link" size="sm" onClick={() => setChanging(true)} className="h-auto px-0 text-[0.75rem] font-medium text-muted-foreground hover:text-foreground">{tr('change')}</Button>}
                      {frog.done && !frog.src && !S.items.some(i => i.title == frog.title) && (
                        <Button variant="outline" size="sm" onClick={() => addReading(frog)}><BookOpenIcon className="size-3.5" />{tr('addToReading')}</Button>
                      )}
                      {frog.done ? (
                        <span className="inline-flex items-center gap-1.5 text-[0.8125rem] font-medium text-success"><CheckIcon className="size-4" />{tr('done')}</span>
                      ) : (
                        <Button size="sm" onClick={() => setStatus(frog.id, 'done')}><CheckIcon className="size-3.5" />{tr('markDone')}</Button>
                      )}
                    </div>
                  </div>
                ) : !options(frog).length ? (
                  <p className="max-w-md text-[0.8125rem] leading-relaxed text-muted-foreground">{tr('noTasksToday')}</p>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <Select value={frog ? p.frog : 'none'} onValueChange={v => { if (v == '__new') return setAdd('frog'); setPlan({ frog: v == 'none' ? '' : v }); setChanging(false) }}>
                      <SelectTrigger className="h-11 w-full sm:max-w-sm" aria-label={tr('frog')}><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="none">{tr('chooseTask')}</SelectItem><SelectItem value="__new" className="font-medium text-primary"><PlusIcon className="size-4" />{tr('newTask')}</SelectItem>{options(frog).map(t => <SelectItem key={t.id} value={t.id}>{ttl(t)}</SelectItem>)}</SelectContent>
                    </Select>
                    {frog && <Button type="button" variant="ghost" size="sm" onClick={() => setChanging(false)} className="text-[0.8125rem] font-medium text-muted-foreground hover:text-foreground">{tr('close')}</Button>}
                  </div>
                )}
              </div>
            </div>
            <p className="max-w-[18rem] border-t border-border/60 pt-3 text-[0.75rem] leading-relaxed text-muted-foreground md:border-s md:border-t-0 md:ps-6 md:pt-0">{tr('focus90')}</p>
          </div>
        </Card>
      </div>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Card className="p-5 md:p-6">
          <div>
            <h2 className="text-[1.0625rem] font-semibold tracking-[-.01em]">{tr('rpm')}</h2><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{tr('rpmSub')}</p>
          </div>
          <div className="mt-4 space-y-3">
            {['want', 'why', 'step'].map((k, i) => (<div key={k}><Label htmlFor={'rpm-' + k} className="mb-1.5 flex items-center gap-2"><b className="tabular-nums">{nf(i + 1)}</b>{tr(k)}</Label>
              <Textarea id={'rpm-' + k} rows={2} defaultValue={p[k] || ''} onBlur={e => answer(k, e.target.value)} className="min-h-0 rounded-[12px] py-2 text-[0.875rem]" />
            </div>))}
          </div>
        </Card>
        <Card className="p-6">
          <div>
            <h2 className="text-[1.0625rem] font-semibold tracking-[-.01em]">{tr('three')}</h2><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{tr('threeSub')}</p>
          </div>
          <div className="mt-4 space-y-2">
            {SLOTS.map(i => { const t = mits[i]
              return (<div key={i} className="flex flex-wrap items-center gap-2 rounded-2xl border border-border/70 bg-background/30 px-2.5 py-2">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-muted text-[0.75rem] font-bold tabular-nums text-muted-foreground">{nf(i + 1)}</span>
                <Select value={t ? (p.mits || [])[i] : 'none'} onValueChange={v => { if (v == '__new') return setAdd(i); setSlot(i, v) }}>
                  <SelectTrigger className="h-8 min-w-0 flex-1 border-0 bg-transparent" aria-label={tr('three')}><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="none">{tr('slot')}</SelectItem><SelectItem value="__new" className="font-medium text-primary"><PlusIcon className="size-4" />{tr('newTask')}</SelectItem>{options(t).map(x => <SelectItem key={x.id} value={x.id}>{ttl(x)}</SelectItem>)}</SelectContent>
                </Select>
                {t && t.tag && <span className={cn('shrink-0 text-[0.75rem] font-medium', t.done ? 'text-muted-foreground' : 'text-primary')}>{tr(tagKey(t.tag))}</span>}
                {t && <Input inputMode="numeric" className="h-8 w-14 rounded-xl px-2 text-center text-xs tabular-nums" aria-label={tr('estimate')} defaultValue={t.est ? nf(t.est) : ''} key={t.id + ':' + (t.est || '')} onBlur={e => setEst(t.id, e.target.value)} />}
                {t && !t.done && <Button variant="ghost" size="icon-sm" title={tr('markDone')} aria-label={tr('markDone')} onClick={() => setStatus(t.id, 'done')}><CheckIcon className="size-4" /></Button>}
                {t && t.done && <CheckIcon className="size-4 shrink-0 text-success" />}
              </div>) })}
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground"><span>{tr('estTotal')}</span>
            <b className="tabular-nums text-foreground">{nf(est)} {tr('minShort')} · {nf(doneN)}/{nf(picked.length || 0)}</b></div>
          {left == 0 && picked.length > 0 && <p className="mt-2 text-[0.8125rem] text-success">{tr('allThree')}</p>}
        </Card>
      </div>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Card className="p-5 md:p-6">
          <div>
            <h2 className="text-[1.0625rem] font-semibold tracking-[-.01em]">{tr('moodTitle')}</h2><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{tr('moodSub')}</p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">{[1, 2, 3, 4].map(n => <Button key={n} variant="outline" size="sm" onClick={() => setPlan({ mood: p.mood == n ? 0 : n })} className={cn(p.mood == n && 'border-primary/60 bg-primary/15 text-foreground ring-1 ring-primary/30')}>{tr('mood' + n)}</Button>)}</div>
          <div className="mt-4 space-y-3">
            {['energy', 'thanks'].map(k => (<div key={k}><Label htmlFor={'mood-' + k} className="mb-1.5 block">{tr(k)}</Label>
              <Input id={'mood-' + k} defaultValue={p[k] || ''} onBlur={e => answer(k, e.target.value)} className="h-10 rounded-xl text-sm" /></div>))}
          </div>
        </Card>
        <Card className="p-5 md:p-6">
          <div>
            <h2 className="text-[1.0625rem] font-semibold tracking-[-.01em]">{tr('routines')}</h2><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{tr('routineAm')} · {tr('routinePm')}</p>
          </div>
          {['am', 'pm'].map(k => { const all = S.routines[k] || []
            return (<div key={k} className="mt-4">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-muted-foreground">{k == 'am' ? <SunIcon className="size-3.5" /> : <MoonIcon className="size-3.5" />}{tr('routine' + (k == 'am' ? 'Am' : 'Pm'))}
              {all.length > todays(k).length && <span className="font-normal">· {tr('todayOnly')}</span>}
              <Button type="button" variant="ghost" size="sm" onClick={() => setEdit(o => ({ am: k == 'am' ? !o.am : false, pm: k == 'pm' ? !o.pm : false }))} className="ms-auto h-7 px-2 text-[0.75rem] font-medium text-muted-foreground hover:text-foreground">{tr(edit[k] ? 'close' : 'routineEdit')}</Button></div>
            {todays(k).map(r => (<div key={r.id} className="group/row flex items-center gap-2 rounded-xl px-1.5 py-1.5 transition-colors hover:bg-accent/50">
              <Button variant="ghost" size="icon-xs" onClick={() => tick(k, r.id)} aria-label={r.text} className={cn('size-[18px] shrink-0 rounded-full border-2 border-border p-0 hover:bg-accent', on(k).includes(r.id) && 'border-success bg-success hover:bg-success')}>
                {on(k).includes(r.id) && <CheckIcon className="size-2.5 text-white" strokeWidth={3.5} />}</Button>
              <span className={cn('min-w-0 flex-1 truncate text-sm', on(k).includes(r.id) && 'text-muted-foreground line-through')}>{r.text}</span>
              {r.days && r.days.length > 0 && <span className="shrink-0 text-[0.75rem] tabular-nums text-muted-foreground">{nf(r.days.length)}/{nf(DOW.length)}</span>}
              <Button variant="ghost" size="icon-xs" onClick={() => delRoutine(k, r.id)} aria-label={tr('delete')} className="text-muted-foreground opacity-0 hover:bg-destructive/10 hover:text-destructive group-hover/row:opacity-100"><XIcon className="size-3.5" /></Button>
            </div>))}
            {!todays(k).length && <p className="px-1.5 text-xs text-muted-foreground">{tr('noneToday')}</p>}
            {edit[k] && all.map(r => (<div key={r.id} className="group/row flex flex-wrap items-center gap-2 rounded-xl px-1.5 py-1.5 hover:bg-accent/50">
              <span className="min-w-0 flex-1 truncate text-sm">{r.text}</span>
              <div className="flex gap-1">{DOW.map((d, i) => <Button key={d} type="button" variant="ghost" size="icon-xs" onClick={() => cycleRoutine(k, r.id)} aria-label={r.text + ' ' + WDF[i]} title={WDF[i]} aria-pressed={runsOn(r, i)}
                className={cn('size-6 rounded-full text-[0.75rem]', runsOn(r, i) ? 'bg-primary/15 text-primary ring-1 ring-primary/30 hover:bg-primary/15 hover:text-primary' : 'bg-muted text-muted-foreground hover:text-foreground')}>{WD[i]}</Button>)}</div>
              <Button variant="ghost" size="icon-xs" onClick={() => delRoutine(k, r.id)} aria-label={tr('delete')} className="text-muted-foreground opacity-0 hover:bg-destructive/10 hover:text-destructive group-hover/row:opacity-100"><XIcon className="size-3.5" /></Button>
            </div>))}
            {edit[k] && <div className="mt-3 rounded-xl bg-background/40 px-2.5 py-2 ring-1 ring-border/60">
              <span className="text-[0.75rem] text-muted-foreground">{tr('routineNew')}</span>
              <div className="mt-1.5 flex gap-1">{DOW.map((d, i) => <Button key={d} type="button" variant="ghost" size="icon-xs" aria-pressed={newDays.includes(d)} title={WDF[i]} onClick={() => setNewDays(v => v.includes(d) ? v.filter(x => x != d) : [...v, d])}
                className={cn('size-6 rounded-full text-[0.75rem]', newDays.includes(d) ? 'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground')}>{WD[i]}</Button>)}</div>
            </div>}
            <div className="mt-2 flex gap-2"><Input value={draft(k)} onChange={e => setDraft(k, e.target.value)} onKeyDown={e => e.key == 'Enter' && addRoutine(k)} placeholder={tr('addRoutine')} className="h-9 rounded-xl text-xs" />
              <Button variant="outline" size="icon-sm" onClick={() => addRoutine(k)} aria-label={tr('add')}><PlusIcon className="size-4" /></Button></div>
          </div>) })}
        </Card>
      </div>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Card className="p-5 md:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1"><h2 className="text-[1.0625rem] font-semibold tracking-[-.01em]">{tr('actsTitle')}</h2><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{tr('actsSub')}</p></div>
            {!!list('acts').length && <Badge className="mt-0.5 shrink-0 tabular-nums">{nf(list('acts').filter(i => i.done).length)} / {nf(list('acts').length)}</Badge>}
          </div>
          <div className="mt-4 space-y-1">
            {list('acts').map(i => (<div key={i.id} className="group/row flex items-center gap-2.5 rounded-xl px-1.5 py-1.5 transition-colors hover:bg-accent/50">
              <Button variant="ghost" size="icon-xs" onClick={() => toggleItem('acts', i.id)} aria-label={i.text} className={cn('size-[18px] shrink-0 rounded-full border-2 border-border p-0 hover:bg-accent', i.done && 'border-success bg-success hover:bg-success')}>
                {i.done && <CheckIcon className="size-2.5 text-white" strokeWidth={3.5} />}</Button>
              <span className={cn('min-w-0 flex-1 text-sm', i.done && 'text-muted-foreground line-through')}>{i.text}</span>
              <Button variant="ghost" size="icon-xs" onClick={() => delItem('acts', i.id)} aria-label={tr('delete')} className="text-muted-foreground opacity-0 hover:bg-destructive/10 hover:text-destructive group-hover/row:opacity-100"><XIcon className="size-3.5" /></Button>
            </div>))}
            {!list('acts').length && <p className="px-1.5 text-xs text-muted-foreground">{tr('none')}</p>}
            <div className="mt-2 flex gap-2"><Input value={draft('acts')} onChange={e => setDraft('acts', e.target.value)} onKeyDown={e => e.key == 'Enter' && addItem('acts')} placeholder={tr('actsPh')} className="h-9 rounded-xl text-xs" />
              <Button variant="outline" size="icon-sm" onClick={() => addItem('acts')} aria-label={tr('add')}><PlusIcon className="size-4" /></Button></div>
          </div>
        </Card>
        <Card className="p-5 md:p-6">
          <div className="min-w-0">
            <h2 className="text-[1.0625rem] font-semibold tracking-[-.01em]">{tr('skipTitle')}</h2><p className="mt-1 text-xs leading-relaxed text-muted-foreground">{tr('skipSub')}</p>
          </div>
          <div className="mt-4 space-y-1">
            {list('skip').map(i => (<div key={i.id} className="group/row flex items-center gap-2.5 rounded-xl px-1.5 py-1.5 transition-colors hover:bg-accent/50">
              <span aria-hidden className="grid size-[18px] shrink-0 place-items-center rounded-full border-2 border-dashed border-border text-muted-foreground"><XIcon className="size-2.5" strokeWidth={3} /></span>
              <span className="min-w-0 flex-1 text-sm text-muted-foreground">{i.text}</span>
              <Button variant="ghost" size="icon-xs" onClick={() => delItem('skip', i.id)} aria-label={tr('delete')} className="text-muted-foreground opacity-0 hover:bg-destructive/10 hover:text-destructive group-hover/row:opacity-100"><XIcon className="size-3.5" /></Button>
            </div>))}
            {!list('skip').length && <p className="px-1.5 text-xs text-muted-foreground">{tr('none')}</p>}
            <div className="mt-2 flex gap-2"><Input value={draft('skip')} onChange={e => setDraft('skip', e.target.value)} onKeyDown={e => e.key == 'Enter' && addItem('skip')} placeholder={tr('skipPh')} className="h-9 rounded-xl text-xs" />
              <Button variant="outline" size="icon-sm" onClick={() => addItem('skip')} aria-label={tr('add')}><PlusIcon className="size-4" /></Button></div>
          </div>
        </Card>
      </div>
      <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-end">
        {['project', 'benefit'].map(k => (<div key={k} className="min-w-0 flex-1"><Label htmlFor={'pb-' + k} className="mb-1.5 block">{tr(k)}</Label>
          <Input id={'pb-' + k} defaultValue={p[k] || ''} onBlur={e => answer(k, e.target.value)} className="h-10 rounded-xl text-sm" /></div>))}
      </Card>
      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between gap-3"><b className="text-sm">{tr('cap')}</b>
          <Badge className="tabular-nums">{nf(S.tasks.filter(t => !t.done).length)}</Badge></div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{Object.entries(QC).map(([k, c]) => { const n = S.tasks.filter(t => t.q == k && !t.done).length
          return (<div key={k} className="rounded-2xl border border-border/70 bg-background/30 p-3">
            <div className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ background: c }} /><span className="truncate text-[0.75rem] text-muted-foreground">{tr(k)}</span></div>
            <div className="mt-2 flex items-baseline gap-1"><b className={cn('text-lg font-bold tabular-nums', n > CAP && 'text-destructive')}>{nf(n)}</b><span className="text-[0.75rem] text-muted-foreground">/ {nf(CAP)}</span></div>
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-foreground/10"><span className="block h-full rounded-full" style={{ width: `${Math.min(100, n / CAP * 100)}%`, background: n > CAP ? 'var(--destructive)' : c }} /></div>
          </div>) })}</div>
      </Card>
    </div>
    <TaskGuide open={add !== null} ask onClose={() => setAdd(null)} onDone={({ quad, title, tag, book, unit }) => addTask(quad, title, tag, book, unit)} />
  </div>)
}
