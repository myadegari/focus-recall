import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckIcon } from '../components/icons/check'
import { XIcon } from '../components/icons/x'
import { PlusIcon } from '../components/icons/plus'
import { InboxIcon } from '../components/icons/inbox'
import { useApp, QC, today, diff, uid, toDate, toISO, statusOf, TAGS, tagKey } from '../store'
import { Select, SelectTrigger, SelectContent, SelectItem } from '../components/ui/select'
import { Button, Card, Badge, PageHeader, cn } from '../ui'
import { InputGroup, InputGroupInput, InputGroupAddon, InputGroupButton } from '../components/ui/input-group'
import { DatePicker } from '../components/ui/date-picker'
import { useOptionalToast } from '../components/ui/toast'
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from '../components/ui/empty'
import TaskGuide from '../components/TaskGuide'
import StudyPick from '../components/StudyPick'
import { pickedTitle } from '../lib/books'
const Due = ({ x }) => { const { tr, fd } = useApp(); if (!x.due) return null; const n = diff(x.due, today()), late = n < 0 && !x.done
  return <Badge className={late ? 'border-destructive/40 bg-destructive/10 text-destructive' : ''}>{n < 0 ? tr('overdue') : n == 0 ? tr('today') : fd(x.due)}</Badge> }
export default function Tasks({ goto }) {
  const { S, up, tr, nf, ttl, setStatus, setTag } = useApp(), [t, setT] = useState(''), [d, setD] = useState(''), [over, setOver] = useState('')
  const [tg, setTg] = useState(''), [bk, setBk] = useState(''), [un, setUn] = useState('')
  // finished work leaves the matrix: it lives in the history from now on
  const archive = S.tasks.filter(x => x.done)
  const [pending, setPending] = useState(null)
  const toast = useOptionalToast(), task = S.tasks.find(x => x.id == pending)
  // A study/practice task may name the book unit it is about, so finishing it logs that unit.
  const name = t.trim() || pickedTitle((S.books || []).find(b => b.id == bk), un, tr, nf)
  const add = () => { if (!name) return; const id = uid(); up(s => { s.tasks.push({ id, title: name, q: 'do', due: d, src: '', done: false, tag: tg, book: bk, unit: un }) }); setT(''); setD(''); setTg(''); setBk(''); setUn(''); setPending(id) }
  const pickTag = v => { setTg(v); if (!TAGS.includes(v)) { setBk(''); setUn('') } }
  const close = () => setPending(null)
  const tog = id => { const x = S.tasks.find(y => y.id == id); if (x) setStatus(id, statusOf(x) == 'done' ? 'todo' : 'done') }
  const del = id => up(s => { s.tasks = s.tasks.filter(x => x.id != id) })
  const drop = (e, k) => { e.preventDefault(); setOver(''); const id = e.dataTransfer.getData('t'); up(s => { const x = s.tasks.find(y => y.id == id); if (x) x.q = k }) }
  return (<div>
    <PageHeader title={tr('matrix')} sub={tr('matrixSub')} />
    <div className="mb-6 flex flex-wrap items-center gap-2">
      <InputGroup className="h-12 min-w-56 flex-1 rounded-[14px] bg-input">
        <InputGroupInput data-new-input="" placeholder={tr('addTask')} value={t} onChange={e => setT(e.target.value)} onKeyDown={e => e.key == 'Enter' && add()} />
        <InputGroupAddon align="inline-end" className="pe-1.5"><InputGroupButton variant="default" className="h-9 rounded-xl px-3.5" onClick={add}><PlusIcon className="size-4" />{tr('add')}</InputGroupButton></InputGroupAddon>
      </InputGroup>
      <DatePicker className="w-full sm:w-40" placeholder={tr('pickDate')} locale={S.cfg.lang} value={toDate(d)} onChange={dt => setD(toISO(dt))} />
    </div>
    <div className="mb-6 flex flex-wrap items-center gap-2">
      <span className="text-[12px] text-muted-foreground">{tr('tag')}</span>
      {TAGS.map(k => <button key={k} type="button" aria-pressed={tg == k} onClick={() => pickTag(tg == k ? '' : k)}
        className={cn('cursor-pointer rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors', tg == k ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground')}>{tr(tagKey(k))}</button>)}
      {TAGS.includes(tg) && <StudyPick book={bk} unit={un} onChange={({ book, unit }) => { setBk(book); setUn(unit) }} />}
    </div>
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {Object.entries(QC).map(([k, c]) => { const ts = S.tasks.filter(x => x.q == k && !x.done).sort((a, b) => ((a.due || '9') > (b.due || '9') ? 1 : -1))
        return (<Card key={k} className={cn('relative overflow-hidden p-5 transition-all', over == k && 'ring-2 ring-primary/40')}
          onDragOver={e => { e.preventDefault(); setOver(k) }} onDragLeave={() => setOver('')} onDrop={e => drop(e, k)}>
          <div className="mb-1.5 flex items-center gap-2.5">
            <span className="size-2.5 rounded-full" style={{ background: c }} />
            <h3 className="font-semibold tracking-tight">{tr(k)}</h3>
            <Badge className={cn('ms-auto tabular-nums', ts.length > 8 && 'border-destructive/40 bg-destructive/10 text-destructive')} title={tr('cap')}>{nf(ts.length)}</Badge>
          </div>
          <p className="mb-4 text-[12px] text-muted-foreground">{tr(k + 'S')}</p>
          <AnimatePresence initial={false}>
            {ts.map(x => (<motion.div key={x.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: .94 }} className="mb-2">
              <div draggable onDragStart={e => e.dataTransfer.setData('t', x.id)} className={cn('group/row cursor-grab rounded-2xl border border-transparent bg-background/30 px-3 py-2.5 transition-all hover:border-border/80 hover:bg-accent/60', x.done && 'opacity-45')}>
                <div className="flex items-start gap-3">
                  <button onClick={() => tog(x.id)} aria-label={tr(k)} className="mt-px grid size-5 shrink-0 cursor-pointer place-items-center rounded-full border-2 transition-colors" style={{ borderColor: c, background: x.done ? c : 'transparent' }}>
                    <AnimatePresence>{x.done && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}><CheckIcon className="size-3 text-white" strokeWidth={3.5} /></motion.span>}</AnimatePresence></button>
                  <span className={cn('min-w-0 flex-1 text-sm leading-snug', x.done && 'line-through')}>{ttl(x)}</span>
                </div>
                <div className="mt-1 flex min-h-[20px] flex-wrap items-center gap-x-2.5 gap-y-1 ps-8">
                  {!x.src && (<Select value={x.tag || 'none'} onValueChange={v => setTag(x.id, v == 'none' ? '' : v)}>
                    <SelectTrigger size="sm" aria-label={tr('tag')} className={cn('h-auto! w-auto shrink-0 gap-0 rounded border-0! bg-transparent! px-0! py-0! text-[12px]! leading-5 shadow-none [&_svg]:hidden', x.tag ? 'font-medium text-primary underline-offset-2 hover:underline' : 'text-muted-foreground opacity-0 transition-opacity hover:text-foreground hover:underline focus-visible:opacity-100 group-hover/row:opacity-100')}>{x.tag ? tr(tagKey(x.tag)) : tr('tag')}</SelectTrigger>
                    <SelectContent position="popper" className="min-w-32"><SelectItem value="none">{tr('tagNone')}</SelectItem>{TAGS.map(t => <SelectItem key={t} value={t}>{tr(tagKey(t))}</SelectItem>)}</SelectContent>
                  </Select>)}
                  {!x.src && TAGS.includes(x.tag) && (<StudyPick compact book={x.book} unit={x.unit} onChange={({ book, unit }) => up(s => { const y = s.tasks.find(z => z.id == x.id); if (y) { y.book = book || ''; y.unit = unit || '' } })} />)}
                  {x.src && <span className="text-[12px] leading-5 text-muted-foreground">{tr('recall')}</span>}
                  <Due x={x} />
                  {!x.src && <button onClick={() => del(x.id)} aria-label={tr('delete')} className="ms-auto cursor-pointer rounded-full p-1 text-muted-foreground opacity-0 transition hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 group-hover/row:opacity-100"><XIcon className="size-3.5" /></button>}
                </div>
              </div></motion.div>))}
          </AnimatePresence>
          {!ts.length && <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}><Empty className="gap-2 p-4 md:p-6"><EmptyHeader><EmptyMedia variant="icon"><InboxIcon className="size-4" /></EmptyMedia><EmptyTitle className="text-sm font-normal text-muted-foreground">{tr('none')}</EmptyTitle></EmptyHeader></Empty></motion.div>}
        </Card>) })}
    </div>
    {!!archive.length && (<button type="button" onClick={() => goto?.('history', 'tasks')} className="mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-border/80 px-4 py-3 text-[13px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground">
      <CheckIcon className="size-4" />{nf(archive.length)} {tr('doneItems')} · {tr('openHistory')}</button>)}
    <TaskGuide open={!!pending} name={task?.title} onClose={close} onDone={({ quad }) => {
      up(s => { const x = s.tasks.find(y => y.id == pending); if (x) x.q = quad })
      toast?.toast({ title: tr(quad), description: tr(quad + 'S') }) }} />
  </div>)
}
