// Today: the one page that starts the day — frog, three things, and the loose
// ends (due reviews, today's work, focus sessions) in one timeline. Habits and
// the day's mood/reflect live on their own pages so this stays short.
import { useState } from 'react'
import { CheckIcon } from '../components/icons/check'
import { BookOpenIcon } from '../components/icons/book-open'
import { XIcon } from '../components/icons/x'
import { PlusIcon } from '../components/icons/plus'
import { TimerIcon } from '../components/icons/timer'
import { CircleIcon } from '../components/icons/circle'
import { dayStream } from '../lib/features'
import { useApp, today, QUADS, PRIO_KEY, prioKey, uid, TAGS, tagKey } from '../store'
import { newItemFields } from '../lib/scheduler'
import { PrioMark } from '../components/PriorityMark'
import { useOptionalToast } from '../components/ui/toast'
import { Button, Card, Input, Badge, Chip, PageHeader, Section, cn } from '../ui'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../components/ui/select'
import StudyPick from '../components/StudyPick'
const ORDER = { do: 0, plan: 1, delegate: 2, drop: 3 }, SLOTS = [0, 1, 2]
export default function Today({ goto }) {
  const { S, up, tr, nf, num, ttl, fd, setStatus, syncNow } = useApp(), [skipDraft, setSkipDraft] = useState(''), [changing, setChanging] = useState(false)
  const toast = useOptionalToast(), [add, setAdd] = useState(null)
  const [newTitle, setNewTitle] = useState(''), [qd, setQd] = useState('drop'), [tagP, setTagP] = useState(''), [bkP, setBkP] = useState(''), [unP, setUnP] = useState('')
  const d = today(), p = S.plan[d] || {}, open = S.tasks.filter(t => !t.done)
  const stream = dayStream(S, d)
  const streamLabel = e => e.kind == 'late' ? tr('lateRev') : e.kind == 'today' ? tr('dueToday') : e.kind == 'focus' ? tr('streamFocus') : e.kind == 'routine' ? e.routine.text : ttl(e.task)
  const streamSub = e => e.kind == 'late' || e.kind == 'today' ? '' : e.kind == 'focus' ? nf(e.min) + ' ' + tr('streamMin') + (e.task ? ' · ' + e.task.title : '') : e.task && e.task.due && e.cat == 'due' ? fd(e.task.due) : ''
  const sorted = [...open].sort((a, b) => ORDER[a.q] - ORDER[b.q])
  const find = id => S.tasks.find(t => t.id == id)
  const options = t => (t && !sorted.some(x => x.id == t.id) ? [...sorted, t] : sorted)
  const frog = find(p.frog), mits = (p.mits || []).map(find), picked = mits.filter(Boolean)
  const left = picked.filter(t => !t.done).length, est = picked.filter(t => !t.done).reduce((a, t) => a + (t.est || 0), 0), doneN = picked.filter(t => t.done).length
  const setPlan = patch => up(s => { s.plan[d] = { ...(s.plan[d] || {}), ...patch } })
  const setSlot = (i, id) => { const next = [...(p.mits || ['', '', ''])]; next[i] = id == 'none' ? '' : id; setPlan({ mits: next }) }
  const setEst = (id, v) => up(s => { const t = s.tasks.find(x => x.id == id); if (t) t.est = num(v) })
  const addReading = t => { const id = uid()
    up(s => { const when = today(); s.items.push({ id, title: t.title, date: when, ...newItemFields(when, s.cfg) }) }); syncNow()
    toast?.toast({ title: tr('readAdded'), description: tr('readAddedSub') }) }
  const addTask = payload => { if (!payload?.title) return
    const id = uid(); up(s => { s.tasks.push({ id, title: payload.title, q: payload.q || 'drop', due: '', src: '', done: false, tag: payload.tag || '', book: payload.book || '', unit: payload.unit || '' }) })
    if (add === 'frog') { setPlan({ frog: id }); setChanging(false) } else setSlot(add, id)
    setAdd(null); setQd('drop'); setTagP(''); setNewTitle(''); setBkP(''); setUnP('') }
  const skipList = p.skip || []
  const addSkip = () => { const text = skipDraft.trim(); if (!text) return; setPlan({ skip: [...skipList, { id: uid(), text, done: false }] }); setSkipDraft('') }
  const delSkip = id => setPlan({ skip: skipList.filter(i => i.id != id) })
  const Circle = ({ on: filled, color, label, onClick }) => (
    <Button type="button" variant="ghost" size="icon-xs" onClick={onClick} aria-label={label} aria-pressed={!!filled}
      className="size-[18px] shrink-0 cursor-pointer rounded-full border-2 bg-transparent p-0 hover:bg-transparent"
      style={{ borderColor: color || 'var(--border)', background: filled ? (color || 'var(--success)') : 'transparent' }}>
      {filled && <CheckIcon className="size-2.5 text-white" strokeWidth={3.5} />}
    </Button>)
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
                    <PrioMark q={frog.q} className="mt-0.5" />
                    <p className={cn('min-w-0 flex-1 text-[1.0625rem] font-semibold leading-snug tracking-[-.015em]', frog.done && 'text-muted-foreground line-through')}>{ttl(frog)}</p>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 ps-4.5">
                    <p className="me-auto flex flex-wrap items-center gap-x-1.5 text-[0.75rem] text-muted-foreground">
                      <span>{tr(prioKey(frog.q))}</span>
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
                    const Icon = e.kind == 'focus' ? TimerIcon : e.kind == 'review' || e.kind == 'late' || e.kind == 'today' ? BookOpenIcon : CircleIcon
                    if (e.kind == 'late' || e.kind == 'today') return (<Button key={e.kind} type="button" variant="ghost" onClick={() => goto?.('read', 'log')}
                      className="h-auto w-full items-start justify-start gap-2.5 rounded-[8px] px-0 py-1.5 text-start font-normal hover:bg-accent/50">
                      <span className="relative z-10 grid size-[29px] shrink-0 place-items-center rounded-full bg-card ring-1 ring-border/70"><Icon className="size-3.5 text-primary" /></span>
                      <span className="min-w-0 pt-[4px] text-[0.8125rem] leading-snug">{e.kind == 'late' ? tr('lateRev') : tr('dueToday')}</span>
                      <Badge className="mt-[3px] shrink-0 tabular-nums">{nf(e.n)}</Badge>
                      <span className="ms-auto shrink-0 pt-[4px] text-[0.75rem] text-muted-foreground">{tr('seeReadings')}</span>
                    </Button>)
                    return (<div key={e.kind + e.id} className="flex items-start gap-2.5 rounded-[8px] py-1.5 pe-1 transition-colors hover:bg-accent/50">
                      <span className="relative z-10 grid size-[29px] shrink-0 place-items-center rounded-full bg-card ring-1 ring-border/70"><Icon className="size-3.5 text-muted-foreground" /></span>
                      <span className={cn('min-w-0 flex-1 pt-[4px] text-[0.8125rem] leading-snug', e.done && 'text-muted-foreground line-through')}>{streamLabel(e)}</span>
                      {!!streamSub(e) && <span className="shrink-0 pt-[4px] text-[0.75rem] tabular-nums text-muted-foreground">{streamSub(e)}</span>}
                    </div>) })}</div>
                </div>) })}
            </div>
          </div>)}
      </Section>

      <Section title={tr('skipTitle')} hint={tr('skipSub')} bodyClassName="p-4">
        <div className="space-y-0.5">
          {skipList.map(i => (<div key={i.id} className="group/row flex items-center gap-2.5 rounded-[8px] px-1 py-1.5 transition-colors hover:bg-accent/50">
            <span aria-hidden className="grid size-[18px] shrink-0 place-items-center rounded-full border-2 border-dashed border-border text-muted-foreground"><XIcon className="size-2.5" strokeWidth={3} /></span>
            <span className="min-w-0 flex-1 text-[0.8125rem] text-muted-foreground">{i.text}</span>
            <Button variant="ghost" size="icon-xs" onClick={() => delSkip(i.id)} aria-label={tr('delNamed').replace('{name}', i.text || '')} className="text-muted-foreground opacity-0 hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 group-hover/row:opacity-100"><XIcon className="size-3.5" /></Button>
          </div>))}
          {!skipList.length && <p className="px-1 py-0.5 text-[0.75rem] text-muted-foreground">{tr('none')}</p>}
          <div className="mt-2 flex gap-2"><Input value={skipDraft} onChange={e => setSkipDraft(e.target.value)} onKeyDown={e => e.key == 'Enter' && addSkip()} placeholder={tr('skipPh')} aria-label={tr('skipPh')} className="h-9 text-[0.8125rem]" />
            <Button variant="outline" size="icon-sm" onClick={() => addSkip()} aria-label={tr('add')} className="shrink-0"><PlusIcon className="size-4" /></Button></div>
        </div>
      </Section>

    </div>
    {add !== null && (<Card className="mt-4 p-4">
      <p className="meta mb-2">{tr('quadTag')}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        {QUADS.map(k => (<Chip key={k} active={qd == k} onClick={() => setQd(k)}><PrioMark row q={k} />{tr(PRIO_KEY[k])}</Chip>))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="meta me-1">{tr('tag')}</span>
        {TAGS.map(k => <Chip key={k} active={tagP == k} onClick={() => setTagP(tagP == k ? '' : k)}>{tr(tagKey(k))}</Chip>)}
        {TAGS.includes(tagP) && <StudyPick book={bkP} unit={unP} onChange={({ book, unit }) => { setBkP(book); setUnP(unit) }} />}
      </div>
      <div className="mt-3 flex gap-2">
        <Input autoFocus value={newTitle} onChange={e => setNewTitle(e.target.value)} onKeyDown={e => e.key == 'Enter' && addTask({ title: newTitle.trim(), q: qd, tag: tagP, book: bkP, unit: unP })} placeholder={tr('addTask')} aria-label={tr('addTask')} className="h-9 flex-1 text-[0.8125rem]" />
        <Button size="sm" disabled={!newTitle.trim()} onClick={() => addTask({ title: newTitle.trim(), q: qd, tag: tagP, book: bkP, unit: unP })}>{tr('add')}</Button>
        <Button variant="ghost" size="sm" onClick={() => { setAdd(null); setNewTitle(''); setBkP(''); setUnP('') }}>{tr('close')}</Button>
      </div>
    </Card>)}
  </div>)
}
