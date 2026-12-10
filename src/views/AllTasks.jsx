// All tasks: one page, two views of the same list — the day-grouped list and
// the kanban board. Each task carries a quadrant tag (q: do/plan/delegate/drop
// from the old matrix, now just a priority tag) chosen in the composer and
// changeable on the task; the study/practice tags stay separate. The matrix
// view itself is gone.
import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeftIcon } from '../components/icons/chevron-left'
import { ChevronRightIcon } from '../components/icons/chevron-right'
import { ListChecksIcon } from '../components/icons/list-checks'
import { KanbanIcon } from '../components/icons/kanban'
import { PlusIcon } from '../components/icons/plus'
import { CheckIcon } from '../components/icons/check'
import { XIcon } from '../components/icons/x'
import { InboxIcon } from '../components/icons/inbox'
import { useApp, QC, QUADS, statusOf, today, diff, tagKey, uid, toDate, toISO, TAGS } from '../store'
import { KINDS, tasksInWindow, groupByDay, shiftPeriod, windowTitle } from '../lib/tasks'
import { Select, SelectTrigger, SelectContent, SelectItem } from '../components/ui/select'
import { Button, Card, Badge, Chip, PageHeader, cn } from '../ui'
import { InputGroup, InputGroupInput, InputGroupAddon, InputGroupButton } from '../components/ui/input-group'
import { DatePicker } from '../components/ui/date-picker'
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from '../components/ui/empty'
import StudyPick from '../components/StudyPick'
import { pickedTitle } from '../lib/books'

const COLS = [{ k: 'todo', c: 'var(--muted-foreground)' }, { k: 'doing', c: 'var(--warning)' }, { k: 'done', c: 'var(--success)' }]
const NEXT = { todo: 'doing', doing: 'done' }, PREV = { doing: 'todo', done: 'doing' }
const QORDER = { do: 0, plan: 1, delegate: 2, drop: 3 }

const Due = ({ x }) => { const { tr, fd } = useApp(); if (!x.due) return null
  const n = diff(x.due, today()), late = n < 0 && statusOf(x) != 'done'
  return <Badge className={late ? 'bg-[color-mix(in_srgb,var(--destructive)_12%,transparent)] text-destructive' : ''}>{n < 0 ? tr('overdue') : n == 0 ? tr('today') : fd(x.due)}</Badge> }

// The quadrant (priority) tag on a task: coloured dot + name, opens a menu to change it.
const QuadSelect = ({ x }) => { const { tr, setQuad } = useApp()
  return (<Select value={x.q || 'plan'} onValueChange={v => setQuad(x.id, v)}>
    <SelectTrigger size="sm" aria-label={tr('quadTag')}
      className="h-auto! w-auto shrink-0 gap-1 rounded border-0! bg-transparent! px-0! py-0! text-[0.75rem]! leading-5 shadow-none [&_svg]:opacity-60">
      <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ background: QC[x.q] || QC.plan }} />
      <span className="truncate">{tr(x.q || 'plan')}</span>
    </SelectTrigger>
    <SelectContent position="popper" className="min-w-36">
      {QUADS.map(k => <SelectItem key={k} value={k}><span aria-hidden className="me-1.5 inline-block size-1.5 rounded-full align-middle" style={{ background: QC[k] }} />{tr(k)}</SelectItem>)}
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

export default function AllTasks({ goto }) {
  const { S, up, tr, nf, fa, fd, ttl, setStatus } = useApp()
  // composer: title, date, priority (quadrant) tag, study/practice tag
  const [t, setT] = useState(''), [d, setD] = useState(''), [qd, setQd] = useState('plan'), [tg, setTg] = useState(''), [bk, setBk] = useState(''), [un, setUn] = useState('')
  const name = t.trim() || pickedTitle((S.books || []).find(b => b.id == bk), un, tr, nf)
  const add = () => { if (!name) return; up(s => { s.tasks.push({ id: uid(), title: name, q: qd, due: d, src: '', done: false, tag: tg, book: bk, unit: un }) }); setT(''); setD(''); setTg(''); setBk(''); setUn('') }
  const pickTag = v => { setTg(v); if (!TAGS.includes(v)) { setBk(''); setUn('') } }
  const del = id => up(s => { s.tasks = s.tasks.filter(x => x.id != id) })
  const tog = id => { const x = S.tasks.find(y => y.id == id); if (x) setStatus(id, statusOf(x) == 'done' ? 'todo' : 'done') }
  // period window (list/board)
  const saved = S.ui?.agenda || {}
  const [kind, setKind] = useState(() => KINDS.includes(saved.period) ? saved.period : 'all')
  const [mode, setMode] = useState(() => saved.mode == 'board' ? 'board' : 'list')
  const [anchor, setAnchor] = useState(today())
  const save = patch => up(s => { s.ui = { ...s.ui, agenda: { period: kind, mode, ...patch } } })
  const pick = k => { setKind(k); setAnchor(today()); save({ period: k }) }
  const view = v => { setMode(v); save({ mode: v }) }
  const list = tasksInWindow(S.tasks, kind, anchor)
  const title = windowTitle(kind, anchor, fa, tr('perAll'))
  const col = k => list.filter(x => statusOf(x) == k).sort((a, b) => (QORDER[a.q] ?? 9) - (QORDER[b.q] ?? 9) || ((a.due || '9') > (b.due || '9') ? 1 : -1))
  const move = (e, k) => { e.preventDefault(); const id = e.dataTransfer.getData('t'); if (id) setStatus(id, k) }
  const archive = S.tasks.filter(x => x.done)

  const modeBtn = (m, Icon, text) => (
    <Button variant="ghost" size="icon-sm" title={text} aria-label={text} aria-pressed={mode == m} onClick={() => view(m)}
      className={cn('rounded-full text-muted-foreground hover:bg-transparent hover:text-foreground', mode == m && 'bg-card text-foreground shadow-field hover:bg-card hover:text-foreground')}>
      <Icon className="size-4" />
    </Button>)

  return (<div>
    <PageHeader title={tr('agenda')} sub={tr('agendaSub')} />
    <Card className="mb-5 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <InputGroup className="h-11 min-w-56 flex-1 rounded-[10px] bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)]">
          <InputGroupInput data-new-input="" placeholder={tr('addTask')} value={t} onChange={e => setT(e.target.value)} onKeyDown={e => e.key == 'Enter' && add()} />
          <InputGroupAddon align="inline-end" className="pe-1.5"><InputGroupButton variant="default" className="h-8 rounded-[8px] px-3" onClick={add}><PlusIcon className="size-4" />{tr('add')}</InputGroupButton></InputGroupAddon>
        </InputGroup>
        <DatePicker className="w-full sm:w-40" placeholder={tr('pickDate')} locale={S.cfg.lang} value={toDate(d)} onChange={dt => setD(toISO(dt))} />
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 px-1">
        <span className="meta me-1">{tr('quadTag')}</span>
        {QUADS.map(k => (<Chip key={k} active={qd == k} onClick={() => setQd(k)}><span aria-hidden className="me-1.5 inline-block size-1.5 rounded-full align-middle" style={{ background: QC[k] }} />{tr(k)}</Chip>))}
        <span className="mx-1 h-4 w-px bg-border/70" aria-hidden />
        <span className="meta me-1">{tr('tag')}</span>
        {TAGS.map(k => <Chip key={k} active={tg == k} onClick={() => pickTag(tg == k ? '' : k)}>{tr(tagKey(k))}</Chip>)}
        {TAGS.includes(tg) && <StudyPick book={bk} unit={un} onChange={({ book, unit }) => { setBk(book); setUn(unit) }} />}
      </div>
    </Card>

    <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-0.5 rounded-full bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)] p-[3px]" role="group" aria-label={tr('agenda')}>
        {modeBtn('list', ListChecksIcon, tr('listView'))}{modeBtn('board', KanbanIcon, tr('boardView'))}
      </div>
      <div className="flex flex-wrap items-center gap-0.5">
        {KINDS.map(k => <Chip key={k} active={kind == k} onClick={() => pick(k)}>{tr('per' + k[0].toUpperCase() + k.slice(1))}</Chip>)}
      </div>
    </div>

    <div className="mb-6 flex items-center justify-center gap-1">
      {kind != 'all' && <Button variant="ghost" size="icon-sm" aria-label={tr('prevPeriod')} title={tr('prevPeriod')} onClick={() => setAnchor(shiftPeriod(kind, anchor, -1))} className="rounded-full text-muted-foreground"><ChevronRightIcon className="size-4" /></Button>}
      <h2 className="min-w-0 flex-1 truncate text-center text-[1.0625rem] font-semibold tracking-[-.015em]">{title}</h2>
      {kind != 'all' && <Button variant="ghost" size="icon-sm" aria-label={tr('nextPeriod')} title={tr('nextPeriod')} onClick={() => setAnchor(shiftPeriod(kind, anchor, 1))} className="rounded-full text-muted-foreground"><ChevronLeftIcon className="size-4" /></Button>}
    </div>

    {mode == 'board' ? (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {COLS.map(({ k, c }) => (
          <Card key={k} onDragOver={e => e.preventDefault()} onDrop={e => move(e, k)} className="flex min-h-32 flex-col overflow-hidden md:min-h-72">
            <div className="flex items-center gap-2.5 border-b border-border/60 px-4 py-3">
              <span className="size-2 rounded-full" style={{ background: c }} />
              <h3 className="section-title">{tr(k)}</h3>
              <Badge className="ms-auto">{nf(col(k).length)}</Badge>
            </div>
            <div className="flex-1 space-y-1 p-2.5">
              <AnimatePresence initial={false}>
                {col(k).map(x => (
                  <motion.div key={x.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: .96 }}>
                    <div draggable onDragStart={e => e.dataTransfer.setData('t', x.id)}
                      className="group/row rounded-[10px] border border-transparent px-2 py-2 transition-colors hover:border-border/60 hover:bg-accent/50">
                      <div className="flex items-start gap-2.5">
                        <span className="mt-[7px] size-1.5 shrink-0 rounded-full" style={{ background: QC[x.q] || QC.plan }} />
                        <span className={cn('min-w-0 flex-1 text-[0.8125rem] leading-snug', k == 'done' && 'text-muted-foreground line-through')}>{ttl(x)}</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 ps-4">
                        <QuadSelect x={x} />
                        {!!x.tag && <span className={cn('shrink-0 text-[0.75rem] font-medium', k == 'done' ? 'text-muted-foreground' : 'text-primary')}>{tr(tagKey(x.tag))}</span>}
                        <Due x={x} />
                        <span className="ms-auto flex shrink-0 gap-0.5 opacity-60 transition-opacity md:opacity-0 md:group-hover/row:opacity-100">
                          {PREV[k] && <Button variant="ghost" size="icon-xs" title={tr(PREV[k])} aria-label={tr(PREV[k])} onClick={() => setStatus(x.id, PREV[k])} className="text-muted-foreground hover:bg-accent hover:text-foreground"><ChevronRightIcon className="size-3.5" /></Button>}
                          {NEXT[k] && <Button variant="ghost" size="icon-xs" title={tr(NEXT[k])} aria-label={tr(NEXT[k])} onClick={() => setStatus(x.id, NEXT[k])} className="text-muted-foreground hover:bg-accent hover:text-foreground"><ChevronLeftIcon className="size-3.5" /></Button>}
                        </span>
                      </div>
                    </div>
                  </motion.div>))}
              </AnimatePresence>
              {!col(k).length && <Empty className="gap-2 p-4 md:p-6"><EmptyHeader><EmptyMedia variant="icon"><InboxIcon className="size-4" /></EmptyMedia><EmptyTitle className="text-[0.75rem] font-normal text-muted-foreground">{tr('none')}</EmptyTitle></EmptyHeader></Empty>}
            </div>
          </Card>))}
      </div>
    ) : (
      <div className="space-y-5">
        {groupByDay(list).map(({ day, items }) => (
          <section key={day || 'none'}>
            <div className="mb-2 flex items-center gap-2.5 px-1">
              <h3 className="text-[0.75rem] font-semibold text-muted-foreground">{day ? fd(day) : tr('noDate')}</h3>
              <span className="h-px flex-1 bg-border/70" />
              <Badge>{nf(items.length)}</Badge>
            </div>
            <Card className="divide-y divide-border/60">
              {items.sort((a, b) => (QORDER[a.q] ?? 9) - (QORDER[b.q] ?? 9)).map(x => (
                <div key={x.id} className="group/row flex items-start gap-3 px-4 py-3">
                  <button type="button" onClick={() => tog(x.id)} aria-label={tr('done')}
                    className="mt-0.5 grid size-[18px] shrink-0 cursor-pointer place-items-center rounded-full border-2 p-0"
                    style={{ borderColor: QC[x.q] || QC.plan, background: x.done ? QC[x.q] || QC.plan : 'transparent' }}>
                    {x.done && <CheckIcon className="size-2.5 text-white" strokeWidth={3.5} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className={cn('text-[0.8125rem] leading-snug', x.done && 'text-muted-foreground line-through')}>{ttl(x)}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <QuadSelect x={x} />
                      {x.src ? <span className="text-[0.75rem] leading-5 text-muted-foreground">{tr('recall')}</span>
                        : <TagSelect x={x} />}
                      {!x.src && TAGS.includes(x.tag) && (<StudyPick compact book={x.book} unit={x.unit} onChange={({ book, unit }) => up(s => { const y = s.tasks.find(z => z.id == x.id); if (y) { y.book = book || ''; y.unit = unit || '' } })} />)}
                      <Due x={x} />
                      {!x.src && <button type="button" onClick={() => del(x.id)} aria-label={tr('delete')}
                        className="ms-auto cursor-pointer rounded p-0.5 text-muted-foreground opacity-0 transition-opacity hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 group-hover/row:opacity-100"><XIcon className="size-3.5" /></button>}
                    </div>
                  </div>
                </div>))}
            </Card>
          </section>))}
        {!list.length && <Empty className="gap-2 p-10"><EmptyHeader><EmptyMedia variant="icon"><InboxIcon className="size-4" /></EmptyMedia><EmptyTitle className="text-[0.8125rem] font-normal text-muted-foreground">{tr('noPeriodTasks')}</EmptyTitle></EmptyHeader></Empty>}
      </div>
    )}

    {!!archive.length && mode == 'list' && (<Button type="button" variant="ghost" onClick={() => goto?.('history', 'tasks')} className="mt-3 h-auto w-full justify-center gap-2 rounded-[12px] px-4 py-3 text-[0.8125rem] font-normal text-muted-foreground hover:text-foreground">
      <CheckIcon className="size-4" />{nf(archive.length)} {tr('doneItems')} · {tr('openHistory')}</Button>)}
  </div>)
}
