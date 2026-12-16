// Add a task, as a dialog. The title line is parsed for date, priority,
// duration, labels, time of day, location and clock time; the fields under
// it are the fallbacks, and the properties strip carries the Box fields
// (kind, box, reminder, linked notes). One primary action: add the task.
import { useEffect, useRef, useState } from 'react'
import { PlusIcon } from './icons/plus'
import { XIcon } from './icons/x'
import { TimerIcon } from './icons/timer'
import { RefreshCcwIcon } from './icons/refresh-ccw'
import { PinIcon } from './icons/pin'
import { useApp, QUADS, PRIO_KEY, TAGS, tagKey, uid, today, toDate, toISO, addDays } from '../store'
import { PrioMark } from './PriorityMark'
import { parseQuickAdd, REPEATS } from '../lib/quickadd'
import { buildTask } from '../lib/taskdetail'
import { PropStrip } from './TaskPropStrip'
import { pickedTitle } from '../lib/books'
import StudyPick from './StudyPick'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from './ui/dialog'
import { Separator } from './ui/separator'
import { DatePicker } from './ui/date-picker'
import { TimePicker } from './ui/time-picker'
import { Select, SelectTrigger, SelectContent, SelectItem } from './ui/select'
import { Button, Input, Textarea, Label, Checkbox, Badge, Chip, cn } from '../ui'

const REP_KEY = { daily: 'daily', weekly: 'weekly', monthly: 'monthly', yearly: 'yearly' }
const EMPTY_PROPS = { box: '', kind: 'task', tod: '', time: '', remind: '', loc: '', notes: [] }

export default function NewTaskDialog({ open, onOpenChange }) {
  const { S, up, tr, nf } = useApp()
  const day = today()
  const [t, setT] = useState(''), [d, setD] = useState(''), [qd, setQd] = useState('drop'), [tg, setTg] = useState(''), [bk, setBk] = useState(''), [un, setUn] = useState('')
  const [desc, setDesc] = useState(''), [subs, setSubs] = useState([]), [subNew, setSubNew] = useState(''), [time, setTime] = useState('')
  const [pin, setPin] = useState(false), [rep, setRep] = useState('')
  const [props, setProps] = useState(EMPTY_PROPS)
  const setProp = patch => setProps(p => ({ ...p, ...patch }))

  // Fresh draft for every open, so an abandoned dialog leaves nothing behind.
  useEffect(() => { if (!open) return
    setT(''); setD(''); setQd('drop'); setTg(''); setBk(''); setUn('')
    setDesc(''); setSubs([]); setSubNew(''); setPin(false); setRep(''); setProps(EMPTY_PROPS); setTime('')
  }, [open])

  const titleRef = useRef(null)
  useEffect(() => { if (open) titleRef.current?.focus() }, [open])

  const parsed = parseQuickAdd(t, day)
  const name = parsed.title || pickedTitle((S.books || []).find(b => b.id == bk), un, tr, nf)
  const pickTag = v => { setTg(v); if (!TAGS.includes(v)) { setBk(''); setUn('') } }
  const addSub = () => { const tx = subNew.trim(); if (!tx) return; setSubs([...subs, { id: uid() + Date.now(), title: tx, done: false }]); setSubNew('') }

  const add = () => {
    if (!name) return
    const task = buildTask(parsed, { title: name, q: qd, due: d, tag: tg, book: bk, unit: un, desc, subtasks: subs, pin, repeat: rep, time, ...props }, day, uid())
    up(s => { s.tasks.push(task) })
    onOpenChange?.(false)
  }

  const subDone = subs.filter(s => s.done).length
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[18px] p-0 sm:max-w-[34rem]">
        <form onSubmit={e => { e.preventDefault(); add() }} className="space-y-4 p-6">
          <DialogHeader className="gap-1 text-start">
            <DialogTitle>{tr('newTaskTitle')}</DialogTitle>
            <DialogDescription>{tr('newTaskSub')}</DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="new-task-title">{tr('kndTask')}</Label>
            <Input ref={titleRef} id="new-task-title" data-new-input="" value={t} onChange={e => setT(e.target.value)}
              placeholder={tr('addTask')} className="h-11" />
            <p className="flex items-center gap-1.5 pt-0.5 text-[0.75rem] leading-relaxed text-muted-foreground">
              <TimerIcon className="size-3.5 shrink-0" />{tr('hintDuration')}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{tr('pickDate')}</Label>
              <DatePicker className="w-full" placeholder={tr('pickDate')} locale={S.cfg.lang} value={toDate(d)} onChange={dt => setD(toISO(dt))} />
            </div>
            <div className="space-y-1.5">
              <Label>{tr('dueTime')}</Label>
              <TimePicker value={time || parsed.time || ''} onChange={v => setTime(v || '')} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="meta me-1">{tr('quadTag')}</span>
            {QUADS.map(k => (
              <Chip key={k} active={qd == k} onClick={() => setQd(k)}>
                <PrioMark row q={k} />{tr(PRIO_KEY[k])}
              </Chip>))}
            <span className="mx-1 h-4 w-px bg-border/70" aria-hidden />
            <span className="meta me-1">{tr('tag')}</span>
            <Chip active={d == day} onClick={() => setD(d == day ? '' : day)}>{tr('today')}</Chip>
            <Chip active={d == addDays(day, 1)} onClick={() => setD(d == addDays(day, 1) ? '' : addDays(day, 1))}>{tr('tomorrow')}</Chip>
            {!!d && (
              <Button type="button" variant="ghost" size="xs" onClick={() => setD('')} className="text-muted-foreground underline-offset-2 hover:underline">{tr('clearDate')}</Button>)}
            <span className="mx-1 h-4 w-px bg-border/70" aria-hidden />
            {TAGS.map(k => <Chip key={k} active={tg == k} onClick={() => pickTag(tg == k ? '' : k)}>{tr(tagKey(k))}</Chip>)}
            {TAGS.includes(tg) && <StudyPick book={bk} unit={un} onChange={({ book, unit }) => { setBk(book); setUn(unit) }} />}
          </div>

          <Separator />

          <div className="space-y-1.5">
            <Label htmlFor="new-task-desc">{tr('description')}</Label>
            <Textarea id="new-task-desc" value={desc} onChange={e => setDesc(e.target.value)} rows={2} placeholder={tr('descPh')} />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Label>{tr('subtasks')}</Label>
              {!!subs.length && <Badge>{nf(subDone)} / {nf(subs.length)}</Badge>}
            </div>
            {!!subs.length && (
              <div className="space-y-1">
                {subs.map(s => (
                  <div key={s.id} className="group/sub flex items-center gap-2 rounded-[8px] border border-border/50 bg-card/60 px-2.5 py-1.5">
                    <Checkbox checked={s.done} onCheckedChange={v => setSubs(subs.map(z => z.id == s.id ? { ...z, done: !!v } : z))} aria-label={tr('done')} />
                    <span className={cn('min-w-0 flex-1 text-[0.8125rem]', s.done && 'text-muted-foreground line-through')}>{s.title}</span>
                    <Button type="button" variant="ghost" size="icon-xs" onClick={() => setSubs(subs.filter(z => z.id != s.id))} aria-label={tr('delete')}
                      className="text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover/sub:opacity-100"><XIcon className="size-3.5" /></Button>
                  </div>))}
              </div>)}
            <div className="flex items-center gap-2">
              <Input value={subNew} onChange={e => setSubNew(e.target.value)} onKeyDown={e => { if (e.key == 'Enter') { e.preventDefault(); addSub() } }}
                placeholder={tr('subtaskPh')} aria-label={tr('addSubtask')} className="h-8 flex-1 text-[0.8125rem]" />
              <Button type="button" size="sm" variant="secondary" onClick={addSub}><PlusIcon className="size-4" />{tr('add')}</Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="flex cursor-pointer items-center gap-2 text-[0.8125rem] text-muted-foreground">
              <Checkbox checked={pin} onCheckedChange={v => setPin(!!v)} aria-label={tr('pin')} />
              <PinIcon className="size-3.5" />{pin ? tr('pinned') : tr('pin')}
            </span>
            <Select value={rep || 'none'} onValueChange={v => setRep(v == 'none' ? '' : v)}>
              <SelectTrigger size="sm" aria-label={tr('repeat')} className="h-8 rounded-full border-border/70 px-2.5 text-[0.75rem]">
                <RefreshCcwIcon className="size-3.5 text-muted-foreground" />
                <span>{rep ? tr(REP_KEY[rep]) : tr('repNone')}</span>
              </SelectTrigger>
              <SelectContent position="popper" className="min-w-32">
                <SelectItem value="none">{tr('repNone')}</SelectItem>
                {REPEATS.map(r => <SelectItem key={r} value={r}>{tr(REP_KEY[r])}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <PropStrip value={props} onChange={setProp} S={S} />

          <DialogFooter className="border-t border-border/60 pt-4">
            <Button type="button" variant="ghost" onClick={() => onOpenChange?.(false)}>{tr('close')}</Button>
            <Button type="submit" disabled={!name}><PlusIcon className="size-4" />{tr('addTaskBtn')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
