// All tasks: one surface after Box (pixeler/Box). Fixed three-part header
// (period chips · centered period title · list/board switch), one quick-add
// line, and a task detail editor (title, date, duration, description,
// subtasks, labels, pin, repeat) on the model that already existed (q, tag,
// status, due, est). List groups by day; the board by status.
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeftIcon } from '../components/icons/chevron-left'
import { ChevronRightIcon } from '../components/icons/chevron-right'
import { ListChecksIcon } from '../components/icons/list-checks'
import { KanbanIcon } from '../components/icons/kanban'
import { PlusIcon } from '../components/icons/plus'
import { CheckIcon } from '../components/icons/check'
import { XIcon } from '../components/icons/x'
import { InboxIcon } from '../components/icons/inbox'
import { SearchIcon } from '../components/icons/search'
import { TimerIcon } from '../components/icons/timer'
import { RefreshCcwIcon } from '../components/icons/refresh-ccw'
import { PinIcon } from '../components/icons/pin'
import { CopyIcon } from '../components/icons/copy'
import { TrashIcon } from '../components/icons/trash'
import { FolderIcon } from '../components/icons/folder'
import { MapPinIcon } from '../components/icons/map-pin'
import { FileTextIcon } from '../components/icons/file-text'
import { BellIcon } from '../components/icons/bell'
import { CalendarIcon } from '../components/icons/calendar'
import { SunriseIcon } from '../components/icons/sunrise'
import { BookOpenIcon } from '../components/icons/book-open'
import { BrainIcon } from '../components/icons/brain'
import { MoreIcon } from '../components/icons/more'
import { PencilIcon } from '../components/icons/pencil'
import { SunIcon } from '../components/icons/sun'
import { MoonIcon } from '../components/icons/moon'
import { CircleIcon } from '../components/icons/circle'
import { PrioMark } from '../components/PriorityMark'
import { useApp, QC, QUADS, PRIO_KEY, statusOf, today, diff, tagKey, uid, toDate, toISO, TAGS, addDays, jsDay } from '../store'
import { overdueOf, retrievabilityOf, stepOf, normCfg } from '../lib/scheduler'
import { allCounts, dueTotal } from '../flashcards/store/queue.js'
import { t as fcT } from '../flashcards/ui/strings.js'
import GradeButtons from '../components/GradeButtons'
import { KINDS, FILTERS, SORTS, tasksInWindow, groupByDay, shiftPeriod, windowTitle, filterTasks, searchTasks, sortTasks, taskCounts } from '../lib/tasks'
import { REPEATS, nextRepeatDue } from '../lib/quickadd'
import { subsOf, subsDone, labelsOf, setTaskFields, kindOf, notesOf } from '../lib/taskdetail'
import { Select, SelectTrigger, SelectContent, SelectItem } from '../components/ui/select'
import { Button, Card, Badge, Chip, cn, Input, Textarea, Label, Checkbox } from '../ui'
import { DatePicker } from '../components/ui/date-picker'
import StudyPick from '../components/StudyPick'
import ReferencesDialog from '../components/ReferencesDialog'
import Modal from '../components/Modal'
import { PropStrip, TOD_KEY } from '../components/TaskPropStrip'
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from '../components/ui/dropdown-menu'

const COLS = [{ k: 'todo', c: 'var(--muted-foreground)' }, { k: 'doing', c: 'var(--warning)' }, { k: 'done', c: 'var(--success)' }]
const NEXT = { todo: 'doing', doing: 'done' }, PREV = { doing: 'todo', done: 'doing' }
const FILTER_KEY = { all: 'filterAll', open: 'filterOpen', overdue: 'filterOverdue', done: 'filterDone' }
const SORT_KEY = { due: 'sortDue', priority: 'sortPriority', title: 'sortTitle', newest: 'sortNewest' }
const REP_KEY = { daily: 'daily', weekly: 'weekly', monthly: 'monthly', yearly: 'yearly' }
const boxTitle = (S, id) => (S.boxes || []).find(b => b.id == id)?.title || ''

// The due badge: overdue in red, today named, otherwise the date itself.
const Due = ({ x }) => { const { tr, fd } = useApp(); if (!x.due) return null
  const n = diff(x.due, today()), late = n < 0 && statusOf(x) != 'done'
  return <Badge className={cn('ring-1', late ? 'bg-destructive/10 text-destructive ring-destructive/25'
    : n == 0 ? 'bg-primary/10 text-primary ring-primary/20'
    : 'bg-transparent text-muted-foreground ring-border/60')}>{n < 0 ? tr('overdue') : n == 0 ? tr('today') : fd(x.due)}</Badge> }

// A review task card: late days, the current recall chance (FSRS only), the ladder
// step (ladder only), and the four grade buttons with their next intervals.
const ReviewInfo = ({ x }) => {
  const { S, tr, nf, gradeReview } = useApp()
  if (x.src != 'review') return null
  const it = (S.items || []).find(i => i.id == x.item)
  if (!it) return null
  const cfg = normCfg(S.cfg), fsrs = cfg.reviewMethod === 'fsrs'
  const o = overdueOf(it, today(), cfg), done = statusOf(x) == 'done'
  const ret = fsrs ? retrievabilityOf(it, cfg) : null
  return (<div className="mt-2">
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[0.75rem] text-muted-foreground">
      {fsrs
        ? <>{ret != null && <span className="tabular-nums">{tr('ret')} {nf(Math.round(ret * 100))}%</span>}
          <span className="tabular-nums">{tr('nextDue')}: {nf(it.intervalDays || 1)} {tr('day')}</span></>
        : <span>{tr('revStep')} {nf(stepOf(it, cfg.ladder) + 1)}</span>}
      {o.daysLate > 0 && <span className="tabular-nums text-destructive">{nf(o.daysLate)} {tr('lateDays')}</span>}
    </div>
    {!done && <div className="mt-2"><GradeButtons item={it} onGrade={g => gradeReview(it.id, g)} /></div>}
  </div>)
}

// The priority mark (arrow up / dot / arrow down / dash) comes from Box's
// task row; the select beside it opens the same four levels.
const PrioSelect = ({ x, bare }) => { const { tr, setQuad } = useApp()
  const q = PRIO_KEY[x.q] ? x.q : 'drop'
  return (<Select value={q} onValueChange={v => setQuad(x.id, v)}>
    <SelectTrigger size="sm" aria-label={tr('quadTag')}
      className="h-auto! w-auto shrink-0 gap-1 rounded border-0! bg-transparent! px-0! py-0! text-[0.75rem]! leading-5 shadow-none">
      {!bare && <PrioMark q={q} />}
      <span className="truncate">{tr(PRIO_KEY[q])}</span>
    </SelectTrigger>
    <SelectContent position="popper" className="min-w-36">
      {QUADS.map(k => <SelectItem key={k} value={k}><PrioMark row q={k} className="me-1.5 inline-flex align-middle" />{tr(PRIO_KEY[k])}</SelectItem>)}
    </SelectContent>
  </Select>) }

// The study/practice tag on a task: plain text menu, as before.
const TagSelect = ({ x }) => { const { tr, setTag } = useApp()
  return (<Select value={x.tag || 'none'} onValueChange={v => setTag(x.id, v == 'none' ? '' : v)}>
    <SelectTrigger size="sm" aria-label={tr('tag')}
      className={cn('h-auto! w-auto shrink-0 gap-0 rounded border-0! bg-transparent! px-0! py-0! text-[0.75rem]! leading-5 shadow-none [&_svg]:hidden', x.tag ? 'font-medium text-primary underline-offset-2 hover:underline' : 'text-muted-foreground opacity-0 transition-opacity hover:text-foreground hover:underline focus-visible:opacity-100 group-hover/row:opacity-100')}>
      {x.tag ? tr(tagKey(x.tag)) : tr('tag')}
    </SelectTrigger>
    <SelectContent position="popper" className="min-w-32">
      <SelectItem value="none">{tr('tagNone')}</SelectItem>
      {TAGS.map(k => <SelectItem key={k} value={k}>{tr(tagKey(k))}</SelectItem>)}
    </SelectContent>
  </Select>) }

// Box's property strip + side-peek editor, kept inline on the row: title,
// date, duration, repeat, description, subtasks and labels, saved in one go.
const RowEditor = ({ x, onClose }) => { const { up, tr, S, num, nf } = useApp()
  const [title, setTitle] = useState(x.title || ''), [due, setDue] = useState(x.due || '')
  const [est, setEst] = useState(x.est ? String(x.est) : ''), [desc, setDesc] = useState(x.desc || '')
  const [subs, setSubs] = useState(subsOf(x)), [newSub, setNewSub] = useState('')
  const [pin, setPin] = useState(!!x.pin), [repeat, setRepeat] = useState(x.repeat || '')
  const [labels, setLabels] = useState(labelsOf(x).join(' ، '))
  const [props, setProps] = useState({ box: x.box || '', kind: kindOf(x), tod: x.tod || '', time: x.time || '', remind: x.remind || '', loc: x.loc || '', notes: notesOf(x) })
  const [made, setMade] = useState([])
  const madeRef = useRef([]); madeRef.current = made
  const cleanup = (list = made) => { if (!list.length) return
    up(s => {
      const boxes = new Set(list.filter(m => m.kind === 'box').map(m => m.id))
      const notes = new Set(list.filter(m => m.kind === 'note').map(m => m.id))
      s.boxes = (s.boxes || []).filter(b => !boxes.has(b.id) || (s.tasks || []).some(t => t.box == b.id) || (s.notes || []).some(n => n.box == b.id))
      s.notes = (s.notes || []).filter(n => !notes.has(n.id) || (s.tasks || []).some(t => (t.notes || []).some(z => z.id == n.id)))
    }) }
  useEffect(() => () => { if (madeRef.current.length) cleanup(madeRef.current) }, [])
  const close = () => { cleanup(); onClose() }
  const setProp = patch => setProps(p => ({ ...p, ...patch }))
  const save = () => { const t = title.trim(); if (!t) return
    const fields = { title: t, due, est: est ? num(est) : '', desc, labels: labels.split(/[،,]/).map(s => s.trim()).filter(Boolean),
      subtasks: subs, pin, repeat, ...props }
    up(s => { const y = s.tasks.find(z => z.id == x.id); if (y) Object.assign(y, setTaskFields(y, fields), { pin: !!fields.pin, repeat: fields.repeat }) }); close() }
  const addSub = () => { const tx = newSub.trim(); if (!tx) return; setSubs([...subs, { id: uid() + Date.now(), title: tx, done: false }]); setNewSub('') }
  const subDone = subs.filter(s => s.done).length
  return (<div className="mt-2 space-y-3 rounded-[10px] border border-border/60 bg-[color-mix(in_srgb,var(--foreground)_3%,transparent)] p-3">
    <PropStrip value={props} onChange={setProp} S={S} onCreate={m => setMade(v => [...v, m])} />
    <div className="flex flex-wrap items-center gap-2">
      <Input autoFocus value={title} onChange={e => setTitle(e.target.value)} aria-label={tr('addTask')}
        onKeyDown={e => { if (e.key == 'Enter') save(); if (e.key == 'Escape') close() }}
        className="h-9 min-w-40 flex-1 text-[0.8125rem]" />
      <DatePicker className="w-36 shrink-0 sm:w-40" placeholder={tr('pickDate')} locale={S.cfg.lang} value={toDate(due)} onChange={dt => setDue(toISO(dt))} />
      <span className="flex items-center gap-1.5 text-[0.75rem] text-muted-foreground">
        <TimerIcon className="size-3.5" />
        <Input inputMode="numeric" value={est} onChange={e => setEst(e.target.value)} aria-label={tr('minShort')}
          onKeyDown={e => e.key == 'Enter' && save()}
          className="h-9 w-14 px-2 text-center text-[0.8125rem] tabular-nums" />
        {tr('minShort')}
      </span>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant={pin ? 'secondary' : 'outline'} size="sm" onClick={() => setPin(!pin)} aria-pressed={pin}
        className={cn('rounded-full text-[0.75rem]', pin && 'border-primary/40 bg-primary/10 text-primary')}>
        <PinIcon className="size-3.5" />{pin ? tr('pinned') : tr('pin')}
      </Button>
      <Select value={repeat || 'none'} onValueChange={v => setRepeat(v == 'none' ? '' : v)}>
        <SelectTrigger size="sm" aria-label={tr('repeat')} className="h-8 rounded-full border-border/70 px-2.5 text-[0.75rem]">
          <RefreshCcwIcon className="size-3.5 text-muted-foreground" />
          <span>{repeat ? tr(REP_KEY[repeat]) : tr('repNone')}</span>
        </SelectTrigger>
        <SelectContent position="popper" className="min-w-32">
          <SelectItem value="none">{tr('repNone')}</SelectItem>
          {REPEATS.map(r => <SelectItem key={r} value={r}>{tr(REP_KEY[r])}</SelectItem>)}
        </SelectContent>
      </Select>
      <span className="flex min-w-36 flex-1 items-center gap-1.5 text-[0.75rem] text-muted-foreground">
        <Label htmlFor={`labels-${x.id}`}>#{tr('tag')}</Label>
        <Input id={`labels-${x.id}`} value={labels} onChange={e => setLabels(e.target.value)} aria-label={tr('tag')}
          placeholder={'#math ، #home'}
          onKeyDown={e => e.key == 'Enter' && save()}
          className="h-8 min-w-24 flex-1 text-[0.8125rem]" />
      </span>
    </div>
    <div className="space-y-1.5">
      <Label htmlFor={`desc-${x.id}`}>{tr('description')}</Label>
      <Textarea id={`desc-${x.id}`} value={desc} onChange={e => setDesc(e.target.value)} rows={3} placeholder={tr('descPh')} className="text-[0.8125rem] leading-relaxed" />
    </div>
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <span className="meta">{tr('subtasks')}</span>
        {!!subs.length && <Badge>{nf(subDone)} / {nf(subs.length)}</Badge>}
      </div>
      <div className="space-y-1">
        {subs.map(s => (
          <div key={s.id} className="group/sub flex items-center gap-2 rounded-[8px] border border-border/50 bg-card/60 px-2.5 py-1.5">
            <Checkbox checked={s.done} onCheckedChange={v => setSubs(subs.map(z => z.id == s.id ? { ...z, done: !!v } : z))} aria-label={tr('done')} />
            <span className={cn('min-w-0 flex-1 text-[0.8125rem]', s.done && 'text-muted-foreground line-through')}>{s.title}</span>
            <Button type="button" variant="ghost" size="icon-xs" onClick={() => setSubs(subs.filter(z => z.id != s.id))} aria-label={tr('delNamed').replace('{name}', s.title || '')}
              className="text-muted-foreground opacity-0 transition-opacity hover:text-destructive focus-visible:opacity-100 group-hover/sub:opacity-100">
              <XIcon className="size-3.5" />
            </Button>
          </div>))}
      </div>
      <form onSubmit={e => { e.preventDefault(); addSub() }} className="flex items-center gap-2">
        <PlusIcon className="size-3.5 shrink-0 text-muted-foreground" />
        <Input value={newSub} onChange={e => setNewSub(e.target.value)} placeholder={tr('subtaskPh')} aria-label={tr('addSubtask')}
          className="h-8 flex-1 text-[0.8125rem]" />
        <Button type="submit" size="sm" variant="secondary">{tr('add')}</Button>
      </form>
    </div>
    <div className="flex items-center gap-2">
      <Button size="sm" onClick={save}>{tr('change')}</Button>
      <Button variant="ghost" size="sm" onClick={close}>{tr('close')}</Button>
      <span className="ms-auto hidden text-[0.75rem] text-muted-foreground sm:block">{tr('quickDate')}: {due ? due : tr('noDate')}</span>
    </div>
  </div>) }

// Box's task actions, behind one quiet button: edit, focus, pin, a quick date
// (today / tomorrow / next week / weekend / none), priority, time of day,
// duplicate and delete. Every row action changes only this task.
const smallBtn = (active) => cn('h-7 rounded-[6px] px-1.5 text-[0.75rem] font-medium text-muted-foreground hover:bg-accent hover:text-foreground',
  active && 'bg-accent text-foreground')

const TaskMenu = ({ x, onEdit, onFocus, onDelete }) => { const { tr, up } = useApp()
  const day = today()
  const patch = p => up(s => { const y = s.tasks.find(z => z.id == x.id); if (y) Object.assign(y, p) })
  const tomorrow = addDays(day, 1), nextWeek = addDays(day, 7)
  const weekend = addDays(day, jsDay(day) <= 4 ? 5 - jsDay(day) : 0)
  const dates = [
    [tr('today'), day, SunriseIcon],
    [tr('tomorrow'), tomorrow, SunIcon],
    [tr('nextWeek'), nextWeek, CalendarIcon],
    [tr('weekend'), weekend, MoonIcon],
  ]
  const duty = [['anytime', 'todAnytime'], ['morning', 'todMorning'], ['day', 'todDay'], ['evening', 'todEvening']]
  return (<DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button type="button" variant="ghost" size="icon-xs" aria-label={tr('actions')} title={tr('actions')}
        className="text-muted-foreground hover:bg-accent hover:text-foreground"><MoreIcon className="size-3.5" /></Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" collisionPadding={8} className="z-[60] w-56">
      <DropdownMenuItem onSelect={onEdit}><PencilIcon className="size-4 text-muted-foreground" />{tr('editTask')}</DropdownMenuItem>
      {statusOf(x) != 'done' && <DropdownMenuItem onSelect={onFocus}><TimerIcon className="size-4 text-muted-foreground" />{tr('startFocus')}</DropdownMenuItem>}
      <DropdownMenuItem onSelect={() => patch({ pin: !x.pin })}>
        <PinIcon className={cn('size-4', x.pin ? 'text-primary' : 'text-muted-foreground')} />{x.pin ? tr('unpin') : tr('pin')}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuLabel>{tr('quickDate')}</DropdownMenuLabel>
      <div className="flex items-center gap-1 px-1 pb-1">
        {dates.map(([label, d, Icon]) => (
          <Button key={label} type="button" variant="ghost" size="icon-xs" aria-pressed={x.due == d} title={label} aria-label={label}
            onClick={() => patch({ due: x.due == d ? '' : d })} className={smallBtn(x.due == d)}><Icon className="size-4" /></Button>))}
        <Button type="button" variant="ghost" size="icon-xs" aria-pressed={!x.due} title={tr('noDate')} aria-label={tr('noDate')}
          onClick={() => patch({ due: '' })} className={smallBtn(!x.due)}><XIcon className="size-4" /></Button>
      </div>
      <DropdownMenuSeparator />
      <DropdownMenuLabel>{tr('quadTag')}</DropdownMenuLabel>
      <div className="flex items-center gap-1 px-1 pb-1">
        {QUADS.map(k => (
          <Button key={k} type="button" variant="ghost" size="icon-xs" aria-pressed={x.q == k} title={tr(PRIO_KEY[k])} aria-label={tr(PRIO_KEY[k])}
            onClick={() => patch({ q: k })} className={smallBtn(x.q == k)}>
            <PrioMark row q={k} dotClass="size-[3px]" />
          </Button>))}
      </div>
      <DropdownMenuSeparator />
      <DropdownMenuLabel>{tr('timeOfDay')}</DropdownMenuLabel>
      <div className="flex items-center gap-1 px-1 pb-1">
        {duty.map(([k, label]) => {
          const Icon = k == 'morning' ? SunriseIcon : k == 'day' ? SunIcon : k == 'evening' ? MoonIcon : CircleIcon
          return (<Button key={k} type="button" variant="ghost" size="icon-xs" title={tr(label)} aria-label={tr(label)} aria-pressed={(x.tod || 'anytime') == k}
            onClick={() => patch({ tod: k == 'anytime' ? '' : k })} className={smallBtn((x.tod || 'anytime') == k)}><Icon className="size-4" /></Button>) })}
      </div>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={() => up(s => { const y = s.tasks.find(z => z.id == x.id); if (!y) return
        s.tasks.push({ ...y, id: uid(), done: false, status: 'todo', doneAt: '', created: day,
          subtasks: subsOf(y).map(z => ({ ...z, done: false, id: uid() + Date.now() })) }) })}>
        <CopyIcon className="size-4 text-muted-foreground" />{tr('duplicate')}
      </DropdownMenuItem>
      <DropdownMenuItem variant="destructive" onSelect={onDelete}>
        <TrashIcon className="size-4" />{tr('delete')}
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>) }

export default function AllTasks({ goto, newTask, focus, clearFocus }) {
  const { S, up, tr, nf, fa, fd, ttl, setStatus, setTask } = useApp()
  const PrevIcon = fa ? ChevronRightIcon : ChevronLeftIcon
  const NextIcon = fa ? ChevronLeftIcon : ChevronRightIcon
  const day = today()
  const del = id => up(s => { s.tasks = s.tasks.filter(x => x.id != id) })
  const [askDel, setAskDel] = useState(null)
  const seriesOf = x => x?.repeatSeries || x?.id
  const removeAll = () => { if (askDel) {
    const series = seriesOf(askDel)
    up(s => { s.tasks = s.tasks.filter(x => x.id != askDel.id && !(askDel.repeat && x.id != askDel.id && seriesOf(x) == series && x.repeat)) })
    } setAskDel(null) }
  // «only this one» on a repeat moves it to its next date, so today lets it go.
  const skipOne = () => { if (!askDel) return
    const series = seriesOf(askDel)
    const otherOpen = S.tasks.some(x => x.id != askDel.id && !x.done && seriesOf(x) == series)
    if (statusOf(askDel) == 'done' || otherOpen) del(askDel.id)
    else up(s => { const y = s.tasks.find(z => z.id == askDel.id)
      if (y) { y.due = nextRepeatDue(y.repeat, y.due, day); y.status = 'todo'; y.done = false; y.doneAt = '' } })
    setAskDel(null) }
  const dup = id => up(s => { const x = s.tasks.find(y => y.id == id); if (!x) return
    const c = { ...x, id: uid(), title: x.title, done: false, status: 'todo', doneAt: '', created: day,
      subtasks: subsOf(x).map(z => ({ ...z, done: false, id: uid() + Date.now() })) }
    s.tasks.push(c) })
  const tog = id => { const x = S.tasks.find(y => y.id == id); if (!x) return
    const toDone = statusOf(x) != 'done'
    setStatus(id, toDone ? 'done' : 'todo') }
  const togglePin = id => up(s => { const x = s.tasks.find(y => y.id == id); if (x) x.pin = !x.pin })
  const startFocus = id => { setTask?.(id); goto?.('focus') }
  // period window (list/board)
  const saved = S.ui?.agenda || {}
  const [kind, setKind] = useState(() => KINDS.includes(saved.period) ? saved.period : 'all')
  const [mode, setMode] = useState(() => saved.mode == 'board' ? 'board' : 'list')
  const [filter, setFilter] = useState(() => FILTERS.includes(saved.filter) ? saved.filter : 'all')
  const [sort, setSort] = useState(() => SORTS.includes(saved.sort) ? saved.sort : 'due')
  const [q, setQ] = useState('') // search now also matches description + labels (Box search)
  const [anchor, setAnchor] = useState(day)
  const [editing, setEditing] = useState(null)
  const [refsOpen, setRefsOpen] = useState(false), [refFocus, setRefFocus] = useState(null)
  const prevDay = useRef(day)
  useEffect(() => { if (prevDay.current === day) return
    const old = prevDay.current; prevDay.current = day
    setAnchor(a => a === old ? day : a) }, [day])
  // A Command Palette result carries the exact record. Open it in a view that
  // contains it instead of dropping the id and landing on a generic page.
  useEffect(() => {
    if (!focus?.id) return
    if (['note', 'box'].includes(focus.kind)) {
      setRefsOpen(true); setRefFocus({ kind: focus.kind, id: focus.id })
      clearFocus?.(); return
    }
    if (!['task', 'done'].includes(focus.kind)) return
    setKind('all'); setMode('list'); setFilter('all'); setQ(''); setAnchor(day); setEditing(focus.id)
    clearFocus?.()
  }, [focus])
  const save = patch => up(s => { s.ui = { ...s.ui, agenda: { period: kind, mode, filter, sort, ...patch } } })
  const pick = k => { setKind(k); setAnchor(day); save({ period: k }) }
  const view = v => { setMode(v); save({ mode: v }) }
  const pickFilter = v => { setFilter(v); save({ filter: v }) }
  const pickSort = v => { setSort(v); save({ sort: v }) }
  const windowList = tasksInWindow(S.tasks, kind, anchor)
  const counts = taskCounts(windowList, day)
  const visible = sortTasks(searchTasks(filterTasks(windowList, filter, day), q, x => [ttl(x), x.desc, x.loc, boxTitle(S, x.box),
    ...(x.labels || []), ...(x.notes || []).map(n => n.title + ' ' + n.body)].join(' ')), sort, ttl)
  const title = windowTitle(kind, anchor, fa, tr('perAll'))
  const col = k => visible.filter(x => statusOf(x) == k)
  const move = (e, k) => { e.preventDefault(); const id = e.dataTransfer.getData('t')
    const x = id && S.tasks.find(t => t.id == id)
    if (x && !x.src) setStatus(id, k) }
  const archive = S.tasks.filter(x => x.done)
  const periodTitle = kind == 'all' ? `${nf(counts.open)} ${tr('openCount')}` : title
  // The band above each day: a big date numeral, the weekday or the relative
  // word, and the month — a ledger header, not a label.
  const dayName = d0 => d0 == day ? tr('today') : d0 == addDays(day, 1) ? tr('tomorrow') : d0 == addDays(day, -1) ? tr('yesterday')
    : new Date(d0 + 'T00:00').toLocaleDateString(fa ? 'fa-IR-u-ca-persian' : 'en-US', { weekday: 'long' })
  const monthName = d0 => fd(d0).replace(/[۰-۹0-9]/g, '').replace(/[،,\s]+$/, '').replace(/\s+/g, ' ').trim()

  const modeBtn = (m, Icon, text) => (
    <Button variant="ghost" size="icon-sm" title={text} aria-label={text} aria-pressed={mode == m} onClick={() => view(m)}
      className={cn('rounded-full text-muted-foreground transition-colors hover:bg-transparent hover:text-foreground',
        mode == m && 'bg-card text-foreground shadow-[0_2px_6px_rgba(0,0,0,.14)] hover:bg-card hover:text-foreground')}>
      <Icon className="size-4" />
    </Button>)

  // The quiet meta line under a title (Box row): description snippet, pin, repeat,
  // subtask progress and labels. Overdue reads «N days overdue», stronger past a week.
  const Meta = ({ x, compact }) => {
    const subs = subsOf(x), doneSubs = subsDone(x), labs = labelsOf(x)
    return (<>
      {!!x.pin && <span className="flex shrink-0 items-center gap-0.5 text-primary" title={tr('pinned')}><PinIcon className="size-3.5" /></span>}
      {kindOf(x) == 'event' && <span className="flex shrink-0 items-center gap-0.5 text-[0.75rem] text-muted-foreground" title={tr('event')}><CalendarIcon className="size-3.5" />{tr('event')}</span>}
      {!!x.box && boxTitle(S, x.box) && <span className="flex shrink-0 items-center gap-0.5 text-[0.75rem] text-muted-foreground" title={tr('box')}><FolderIcon className="size-3.5" />{boxTitle(S, x.box)}</span>}
      {!!x.tod && x.tod != 'anytime' && <span className="flex shrink-0 items-center gap-0.5 text-[0.75rem] text-muted-foreground" title={tr('timeOfDay')}><SunriseIcon className="size-3.5" />{tr(TOD_KEY[x.tod])}</span>}
      {!!x.time && <span className="shrink-0 text-[0.75rem] tabular-nums text-muted-foreground">{nf(x.time)}</span>}
      {!!x.loc && <span className="flex min-w-0 shrink items-center gap-0.5 text-[0.75rem] text-muted-foreground" title={x.loc}><MapPinIcon className="size-3.5 shrink-0" /><span className="truncate">{x.loc}</span></span>}
      {!!x.remind && <span className="flex shrink-0 items-center gap-0.5 text-[0.75rem] text-muted-foreground" title={tr('reminder')}><BellIcon className="size-3.5" />{nf(x.remind)}</span>}
      {!!(x.notes || []).length && <span className="flex shrink-0 items-center gap-0.5 text-[0.75rem] text-muted-foreground" title={tr('linkedNote')}><FileTextIcon className="size-3.5" />{nf((x.notes || []).length)}</span>}
      {!!x.desc && !compact && <span className="min-w-0 truncate text-[0.75rem] text-muted-foreground">{x.desc}</span>}
      {!!x.repeat && REPEATS.includes(x.repeat) && <span className="flex shrink-0 items-center gap-0.5 text-[0.75rem] text-muted-foreground" title={tr(REP_KEY[x.repeat])}><RefreshCcwIcon className="size-3.5" />{tr(REP_KEY[x.repeat])}</span>}
      {!!subs.length && <span className="flex shrink-0 items-center gap-0.5 text-[0.75rem] tabular-nums text-muted-foreground" title={tr('subtasks')}><ListChecksIcon className="size-3.5" />{nf(doneSubs)} / {nf(subs.length)}</span>}
      {!compact && labs.slice(0, 3).map((l, i) => <span key={i} className="shrink-0 rounded-full bg-[color-mix(in_srgb,var(--foreground)_7%,transparent)] px-1.5 py-0.5 text-[0.6875rem] text-muted-foreground">#{l}</span>)}
      {!compact && labs.length > 3 && <span className="shrink-0 text-[0.6875rem] tabular-nums text-muted-foreground">+{nf(labs.length - 3)}</span>}
    </>) }

  // One summary line for flashcards: the cards due today open the flashcard page.
  const fcDue = S.fc ? dueTotal(allCounts(S.fc, S.fc.cfg, new Date())) : 0
  const fcLang = S.cfg.lang == 'fa' ? 'fa' : 'en'
  const hasFilters = !!q || filter != 'all'
  const emptyText = hasFilters ? tr('noMatch') : !windowList.length ? tr('noPeriodTasks') : tr('allDonePeriod')
  const EmptyIcon = hasFilters ? SearchIcon : !windowList.length ? InboxIcon : CheckIcon
  const rate = counts.total ? Math.round((counts.done / counts.total) * 100) : 0

  return (<div className="pb-2">
    {/* Masthead: what the page is, then the one action that matters. */}
    <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className="large-title">{tr('agenda')}</h1>
        <p className="mt-2 max-w-xl text-[0.875rem] leading-relaxed text-muted-foreground">{tr('agendaSub')}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={() => setRefsOpen(true)} className="h-11 rounded-full px-4">
          <FolderIcon className="size-4" />{tr('boxes')} · {tr('notes')}
        </Button>
        <Button onClick={newTask}
          className="h-11 rounded-full px-5 shadow-[0_14px_30px_-16px_color-mix(in_srgb,var(--primary)_80%,transparent)]">
          <PlusIcon className="size-4" />{tr('newTaskTitle')}
        </Button>
      </div>
    </header>

    {/* One shelf holds every control, so the sheet below stays quiet. */}
    <div className="sticky top-0 z-20 -mx-2 mb-4 rounded-[18px] border border-border/60 bg-[color-mix(in_srgb,var(--card)_84%,transparent)] px-3 py-2.5 shadow-[0_24px_48px_-36px_rgba(0,0,0,.9)] backdrop-blur-xl">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-full bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)] p-[3px]" role="group" aria-label={tr('agenda')}>
            {modeBtn('list', ListChecksIcon, tr('listView'))}{modeBtn('board', KanbanIcon, tr('boardView'))}
          </div>
          <span aria-hidden className="hidden h-5 w-px bg-border/70 sm:block" />
          <div className="flex flex-wrap items-center gap-0.5" role="group" aria-label={tr('agenda')}>
            {KINDS.map(k => <Chip key={k} active={kind == k} onClick={() => pick(k)}>{tr('perAll'.length ? 'per' + k[0].toUpperCase() + k.slice(1) : k)}</Chip>)}
          </div>
        </div>

        <div className="order-3 flex w-full items-center justify-center gap-1 sm:order-2 sm:w-auto sm:flex-1">
          {kind != 'all' && <Button variant="ghost" size="icon-sm" aria-label={tr('prevPeriod')} title={tr('prevPeriod')} onClick={() => setAnchor(shiftPeriod(kind, anchor, -1))} className="rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"><PrevIcon className="size-4" /></Button>}
          <h2 className="min-w-0 truncate text-center text-[0.9375rem] font-semibold tracking-[-.01em]" aria-live="polite">{periodTitle}</h2>
          {kind != 'all' && <Button variant="ghost" size="icon-sm" aria-label={tr('nextPeriod')} title={tr('nextPeriod')} onClick={() => setAnchor(shiftPeriod(kind, anchor, 1))} className="rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"><NextIcon className="size-4" /></Button>}
        </div>

        <div className="order-2 flex items-center gap-2.5 sm:order-3">
          {!!counts.overdue && <span className="hidden text-[0.75rem] tabular-nums text-destructive md:block">{`${nf(counts.overdue)} ${tr('overdue')}`}</span>}
          {!!counts.total && (
            <span className="hidden items-center gap-2 sm:flex" title={`${nf(rate)}%`}>
              <span className="h-1 w-16 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--foreground)_10%,transparent)]">
                <span className="block h-full rounded-full bg-[var(--success)] transition-[width] duration-500" style={{ width: `${rate}%` }} />
              </span>
              <span className="text-[0.6875rem] tabular-nums text-muted-foreground">{`${nf(rate)}%`}</span>
            </span>)}
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-border/50 pt-2.5">
        <div className="relative min-w-44 flex-1 sm:max-w-60">
          <SearchIcon className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={e => setQ(e.target.value)} placeholder={tr('searchTasks')} aria-label={tr('searchTasks')}
            className="h-9 rounded-full border-transparent bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)] ps-9 pe-8 text-[0.8125rem] shadow-none" />
          {!!q && <Button type="button" variant="ghost" size="icon-xs" onClick={() => setQ('')} aria-label={tr('clearSearch')}
            className="absolute end-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"><XIcon className="size-3.5" /></Button>}
        </div>
        <div className="flex flex-wrap items-center gap-0.5" role="group" aria-label={tr('filterAll')}>
          {FILTERS.map(f => <Chip key={f} active={filter == f} onClick={() => pickFilter(f)}>{tr(FILTER_KEY[f])}{f == 'overdue' && counts.overdue ? ` (${nf(counts.overdue)})` : ''}</Chip>)}
        </div>
        <Select value={sort} onValueChange={pickSort}>
          <SelectTrigger size="sm" aria-label={tr('sort')} className="h-8 rounded-full border-0 bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)] px-3 text-[0.75rem] shadow-none">
            <span className="text-muted-foreground">{tr('sort')}:</span><span>{tr(SORT_KEY[sort])}</span>
          </SelectTrigger>
          <SelectContent position="popper" className="min-w-36">
            {SORTS.map(s => <SelectItem key={s} value={s}>{tr(SORT_KEY[s])}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    </div>

    {mode == 'board' && !visible.length && (
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-dashed border-border/70 px-4 py-3 text-[0.8125rem] text-muted-foreground">
        <span>{emptyText}</span>
        {!hasFilters && !windowList.length && <Button onClick={newTask} size="sm" className="rounded-full px-3"><PlusIcon className="size-3.5" />{tr('firstTask')}</Button>}
      </div>)}
    {mode == 'board' ? (
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-3">
        {COLS.map(({ k, c }) => (
          <Card key={k} onDragOver={e => e.preventDefault()} onDrop={e => move(e, k)}
            className="flex min-h-40 flex-col overflow-hidden rounded-[18px] bg-[color-mix(in_srgb,var(--foreground)_3%,var(--card))] shadow-none ring-1 ring-border/60 transition-colors hover:ring-border md:min-h-72">
            <div className="flex items-center gap-2.5 px-4 pb-3 pt-3.5">
              <span className="size-2 rounded-full ring-4 ring-[color-mix(in_srgb,var(--foreground)_5%,transparent)]" style={{ background: c }} />
              <h3 className="text-[0.8125rem] font-semibold tracking-[-.01em]">{tr(k)}</h3>
              <span className="ms-auto text-[0.75rem] tabular-nums text-muted-foreground">{nf(col(k).length)}</span>
            </div>
            <span aria-hidden className="h-px bg-border/60" />
            <div className="flex-1 space-y-2 p-2.5">
              <AnimatePresence initial={false}>
                {col(k).map(x => (
                  <motion.div key={x.id} layout initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: .97 }}
                    transition={{ duration: .16, ease: [.22, 1, .36, 1] }}>
                    <div draggable={!x.src} onDragStart={e => e.dataTransfer.setData('t', x.id)}
                      className={cn('group/row relative cursor-pointer overflow-hidden rounded-[12px] border border-border/60 bg-card py-2.5 pe-2.5 ps-6',
                        'transition-[transform,box-shadow,border-color] duration-150 hover:-translate-y-px hover:shadow-[0_12px_28px_-20px_rgba(0,0,0,.9)]',
                        k == 'done' && 'opacity-70')}
                      onClick={() => setEditing(editing == x.id ? null : x.id)}>
                      <PrioMark q={x.q} className="absolute start-2.5 top-3" />
                      <div className="flex items-start gap-2">
                        <Button type="button" variant="ghost" onClick={e => { e.stopPropagation(); if (!x.src) setEditing(editing == x.id ? null : x.id) }} title={x.src ? undefined : tr('change')}
                          className={cn('h-auto min-w-0 flex-1 justify-start whitespace-normal rounded-[6px] px-0 py-0 text-start text-[0.8125rem] font-medium leading-snug transition-colors hover:bg-transparent', k == 'done' ? 'text-muted-foreground line-through decoration-1' : 'text-foreground')}>{ttl(x)}</Button>
                        <span onClick={e => e.stopPropagation()} className="flex shrink-0 items-center gap-0.5 transition-opacity md:opacity-0 md:group-hover/row:opacity-100 md:focus-within:opacity-100">
                          {!x.src && PREV[k] && <Button variant="ghost" size="icon-xs" title={tr(PREV[k])} aria-label={tr(PREV[k])} onClick={() => setStatus(x.id, PREV[k])} className="text-muted-foreground hover:bg-accent hover:text-foreground"><PrevIcon className="size-3.5" /></Button>}
                          {!x.src && NEXT[k] && <Button variant="ghost" size="icon-xs" title={tr(NEXT[k])} aria-label={tr(NEXT[k])} onClick={() => setStatus(x.id, NEXT[k])} className="text-muted-foreground hover:bg-accent hover:text-foreground"><NextIcon className="size-3.5" /></Button>}
                          {!x.src && <TaskMenu x={x} onEdit={() => setEditing(x.id)} onFocus={() => startFocus(x.id)} onDelete={() => setAskDel(x)} />}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <PrioSelect x={x} bare />
                        <Due x={x} />
                        {!!x.est && <span className="shrink-0 text-[0.75rem] tabular-nums text-muted-foreground">{nf(x.est)} {tr('minShort')}</span>}
                        {!!x.tag && <span className={cn('shrink-0 text-[0.75rem] font-medium', k == 'done' ? 'text-muted-foreground' : 'text-primary')}>{tr(tagKey(x.tag))}</span>}
                        <Meta x={x} compact />
                      </div>
                      {x.src == 'review' && <div onClick={e => e.stopPropagation()}><ReviewInfo x={x} /></div>}
                      {editing == x.id && !x.src && <div onClick={e => e.stopPropagation()}><RowEditor x={x} onClose={() => setEditing(null)} /></div>}
                    </div>
                  </motion.div>))}
              </AnimatePresence>
              {!col(k).length && (
                <p className="px-2 py-8 text-center text-[0.75rem] text-muted-foreground">{tr('none')}</p>)}
            </div>
          </Card>))}
      </div>
    ) : (
      <div className="space-y-4">
        {fcDue > 0 && (
          <button type="button" onClick={() => goto?.('fc')}
            className="flex w-full items-center gap-3 rounded-[16px] bg-card px-4 py-3 text-start shadow-field ring-1 ring-border/70 transition-colors hover:bg-accent/50">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><BrainIcon className="size-4" /></span>
            <span className="min-w-0 flex-1 text-[0.875rem] font-medium">{nf(fcDue)} {fcT(fcLang, 'todaySummary')}</span>
            <span className="shrink-0 text-[0.75rem] text-muted-foreground">{fcT(fcLang, 'startReview')}</span>
          </button>)}
        {groupByDay(visible).map(({ day: d0, items }) => {
          const openN = items.filter(x => statusOf(x) != 'done').length
          const doneN = items.length - openN
          const late = d0 && d0 < day && openN > 0
          return (
          <section key={d0 || 'none'}>
            <div className="mb-2 flex items-center gap-3 px-1">
              {d0 ? (<>
                <span className={cn('w-9 shrink-0 text-end text-[1.5rem] font-semibold leading-none tracking-[-.03em] tabular-nums', late ? 'text-destructive' : 'text-foreground')}>
                  {nf(+d0.slice(8, 10))}
                </span>
                <span className="flex min-w-0 flex-col leading-tight">
                  <h2 className={cn('truncate text-[0.8125rem] font-semibold', late ? 'text-destructive' : 'text-foreground')}>{dayName(d0)}</h2>
                  <span className="truncate text-[0.6875rem] text-muted-foreground">{monthName(d0)}</span>
                </span>
              </>) : <h2 className="text-[0.9375rem] font-semibold">{tr('noDateSection')}</h2>}
              <span aria-hidden className="h-px flex-1 bg-border/60" />
              <span className="flex shrink-0 items-center gap-1 text-[0.6875rem] tabular-nums text-muted-foreground">
                {!!doneN && <CheckIcon className="size-3 text-[var(--success)]" />}
                {nf(doneN)} / {nf(items.length)}
              </span>
            </div>
            <Card className="overflow-hidden rounded-[16px] shadow-none ring-1 ring-border/60">
              {items.map((x, i) => (
                <div key={x.id} className={cn('group/row relative px-4 py-3.5 transition-colors hover:bg-[color-mix(in_srgb,var(--foreground)_3%,transparent)]', i > 0 && 'border-t border-border/50')}>
                  <span aria-hidden className="absolute inset-y-2.5 start-0 w-[3px] rounded-full opacity-0 transition-opacity duration-150 group-hover/row:opacity-100" style={{ background: QC[x.q] || QC.drop }} />
                  <div className="flex items-start gap-3.5">
                    {x.src == 'review' && statusOf(x) != 'done'
                      ? <span aria-hidden className="mt-[3px] grid size-5 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><BookOpenIcon className="size-3.5" /></span>
                      : <Checkbox checked={statusOf(x) == 'done'} onCheckedChange={() => tog(x.id)} aria-label={`${tr('done')}: ${ttl(x)}`}
                        className="mt-[3px] size-5 shrink-0 rounded-full transition-transform hover:scale-[1.12]"
                        style={{ borderColor: QC[x.q] || QC.drop, background: statusOf(x) == 'done' ? (QC[x.q] || QC.drop) : undefined, color: statusOf(x) == 'done' && (x.q == 'drop' || !x.q) ? 'var(--background)' : undefined }} />}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start gap-2">
                        <Button type="button" variant="ghost"
                          onClick={() => { if (!x.src) setEditing(editing == x.id ? null : x.id) }} title={x.src ? undefined : tr('change')}
                          className={cn('h-auto min-w-0 flex-1 justify-start whitespace-normal rounded-[6px] px-0 py-0 text-start text-[0.9375rem] font-medium leading-6 tracking-[-.005em] transition-colors hover:bg-transparent',
                            statusOf(x) == 'done' ? 'text-muted-foreground line-through decoration-1' : 'text-foreground')}>{ttl(x)}</Button>
                        <span onClick={e => e.stopPropagation()} className="flex shrink-0 items-center gap-0.5 pt-0.5 transition-opacity md:opacity-0 md:group-hover/row:opacity-100 md:focus-within:opacity-100">
                          {statusOf(x) != 'done' && <Button variant="ghost" size="icon-xs" title={tr('startFocus')} aria-label={tr('startFocus')} onClick={() => startFocus(x.id)} className="text-muted-foreground hover:bg-accent hover:text-foreground"><TimerIcon className="size-3.5" /></Button>}
                          {!x.src && <Button type="button" variant="ghost" size="icon-xs" onClick={() => togglePin(x.id)} aria-label={x.pin ? tr('unpin') : tr('pin')} title={x.pin ? tr('unpin') : tr('pin')}
                            className={x.pin ? 'text-primary' : 'text-muted-foreground hover:text-foreground'}><PinIcon className="size-3.5" /></Button>}
                          {!x.src && <Button type="button" variant="ghost" size="icon-xs" onClick={() => dup(x.id)} aria-label={tr('duplicate')} title={tr('duplicate')}
                            className="text-muted-foreground hover:text-foreground"><CopyIcon className="size-3.5" /></Button>}
                          {!x.src && <Button type="button" variant="ghost" size="icon-xs" onClick={() => setAskDel(x)} aria-label={tr('delNamed').replace('{name}', x.title || '')} title={tr('delete')}
                            className="text-muted-foreground hover:text-destructive"><TrashIcon className="size-3.5" /></Button>}
                          {!x.src && <TaskMenu x={x} onEdit={() => setEditing(x.id)} onFocus={() => startFocus(x.id)} onDelete={() => setAskDel(x)} />}
                        </span>
                      </div>
                      {editing == x.id && !x.src ? <RowEditor x={x} onClose={() => setEditing(null)} /> : (
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                        <PrioSelect x={x} />
                        {x.src ? <span className="text-[0.75rem] leading-5 text-muted-foreground">{tr('recall')}</span> : <TagSelect x={x} />}
                        {!x.src && TAGS.includes(x.tag) && (<StudyPick compact book={x.book} unit={x.unit} onChange={({ book, unit }) => up(s => { const y = s.tasks.find(z => z.id == x.id); if (y) { y.book = book || ''; y.unit = unit || '' } })} />)}
                        <Due x={x} />
                        {!!x.est && <span className="shrink-0 text-[0.75rem] tabular-nums text-muted-foreground">{nf(x.est)} {tr('minShort')}</span>}
                        <Meta x={x} />
                      </div>)}
                      {x.src == 'review' && <ReviewInfo x={x} />}
                    </div>
                  </div>
                </div>))}
            </Card>
          </section>) })}
        {!visible.length && (
          <div className="flex flex-col items-center justify-center rounded-[18px] border border-dashed border-border/70 px-6 py-16 text-center">
            <span className="grid size-11 place-items-center rounded-full bg-[color-mix(in_srgb,var(--foreground)_5%,transparent)] text-muted-foreground"><EmptyIcon className="size-5" /></span>
            <p className="mt-4 text-[0.875rem] font-medium text-foreground">{emptyText}</p>
            {!hasFilters && !windowList.length && <Button onClick={newTask} className="mt-4 h-10 rounded-full px-4"><PlusIcon className="size-4" />{tr('firstTask')}</Button>}
          </div>)}
      </div>
    )}

    <Modal open={!!askDel} onOpenChange={o => !o && setAskDel(null)} title={tr('delTaskTitle')}
      description={tr(askDel?.repeat ? 'delRepeatSub' : 'delTaskSub').replace('{name}', askDel?.title || '')}>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        {!!askDel?.repeat && <Button variant="secondary" onClick={skipOne}>{tr('deleteOne')}</Button>}
        <Button variant="destructive" onClick={removeAll}>{askDel?.repeat ? tr('deleteAll') : tr('deleteBtn')}</Button>
        <Button variant="ghost" onClick={() => setAskDel(null)}>{tr('cancel')}</Button>
      </div>
    </Modal>

    <ReferencesDialog open={refsOpen} onOpenChange={o => { setRefsOpen(o); if (!o) setRefFocus(null) }} focusRef={refFocus} />

    {!!archive.length && mode == 'list' && (<Button type="button" variant="ghost" onClick={() => goto?.('history', 'tasks')}
      className="mt-4 h-auto w-full justify-center gap-2 rounded-[14px] border border-dashed border-border/70 px-4 py-3 text-[0.8125rem] font-normal text-muted-foreground transition-colors hover:border-border hover:bg-transparent hover:text-foreground">
      <CheckIcon className="size-4" />{nf(archive.length)} {tr('doneItems')} · {tr('openHistory')}</Button>)}
  </div>)
}
