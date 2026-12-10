// The Eisenhower surface, after Box's calm: four quiet panels, one composer,
// and rows that keep their box while you think. Drag a row to move it.
import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckIcon } from '../components/icons/check'
import { XIcon } from '../components/icons/x'
import { PlusIcon } from '../components/icons/plus'
import { InboxIcon } from '../components/icons/inbox'
import { useApp, QC, today, diff, uid, toDate, toISO, statusOf, TAGS, tagKey } from '../store'
import { Select, SelectTrigger, SelectContent, SelectItem } from '../components/ui/select'
import { Button, Card, Badge, PageHeader, Chip, cn } from '../ui'
import { InputGroup, InputGroupInput, InputGroupAddon, InputGroupButton } from '../components/ui/input-group'
import { DatePicker } from '../components/ui/date-picker'
import { useOptionalToast } from '../components/ui/toast'
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from '../components/ui/empty'
import TaskGuide from '../components/TaskGuide'
import StudyPick from '../components/StudyPick'
import { pickedTitle } from '../lib/books'
const Due = ({ x }) => { const { tr, fd } = useApp(); if (!x.due) return null; const n = diff(x.due, today()), late = n < 0 && !x.done
  return <Badge className={late ? 'bg-[color-mix(in_srgb,var(--destructive)_12%,transparent)] text-destructive' : ''}>{n < 0 ? tr('overdue') : n == 0 ? tr('today') : fd(x.due)}</Badge> }
export default function Tasks({ goto }) {
  const { S, up, tr, nf, ttl, setStatus, setTag } = useApp(), [t, setT] = useState(''), [d, setD] = useState(''), [over, setOver] = useState('')
  const [tg, setTg] = useState(''), [bk, setBk] = useState(''), [un, setUn] = useState('')
  // finished work leaves the matrix: it lives in the history from now on
  const archive = S.tasks.filter(x => x.done)
  const [pending, setPending] = useState(null)
  const toast = useOptionalToast(), task = S.tasks.find(x => x.id == pending)
  const name = t.trim() || pickedTitle((S.books || []).find(b => b.id == bk), un, tr, nf)
  const add = () => { if (!name) return; const id = uid(); up(s => { s.tasks.push({ id, title: name, q: 'do', due: d, src: '', done: false, tag: tg, book: bk, unit: un }) }); setT(''); setD(''); setTg(''); setBk(''); setUn(''); setPending(id) }
  const pickTag = v => { setTg(v); if (!TAGS.includes(v)) { setBk(''); setUn('') } }
  const close = () => setPending(null)
  const tog = id => { const x = S.tasks.find(y => y.id == id); if (x) setStatus(id, statusOf(x) == 'done' ? 'todo' : 'done') }
  const del = id => up(s => { s.tasks = s.tasks.filter(x => x.id != id) })
  const drop = (e, k) => { e.preventDefault(); setOver(''); const id = e.dataTransfer.getData('t'); up(s => { const x = s.tasks.find(y => y.id == id); if (x) x.q = k }) }
  return (<div>
    <PageHeader title={tr('matrix')} sub={tr('matrixSub')} />
    <Card className="mb-5 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <InputGroup className="h-11 min-w-56 flex-1 rounded-[10px] bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)]">
          <InputGroupInput data-new-input="" placeholder={tr('addTask')} value={t} onChange={e => setT(e.target.value)} onKeyDown={e => e.key == 'Enter' && add()} />
          <InputGroupAddon align="inline-end" className="pe-1.5"><InputGroupButton variant="default" className="h-8 rounded-[8px] px-3" onClick={add}><PlusIcon className="size-4" />{tr('add')}</InputGroupButton></InputGroupAddon>
        </InputGroup>
        <DatePicker className="w-full sm:w-40" placeholder={tr('pickDate')} locale={S.cfg.lang} value={toDate(d)} onChange={dt => setD(toISO(dt))} />
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 px-1">
        <span className="meta me-1">{tr('tag')}</span>
        {TAGS.map(k => <Chip key={k} active={tg == k} onClick={() => pickTag(tg == k ? '' : k)}>{tr(tagKey(k))}</Chip>)}
        {TAGS.includes(tg) && <StudyPick book={bk} unit={un} onChange={({ book, unit }) => { setBk(book); setUn(unit) }} />}
      </div>
    </Card>
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {Object.entries(QC).map(([k, c]) => { const ts = S.tasks.filter(x => x.q == k && !x.done).sort((a, b) => ((a.due || '9') > (b.due || '9') ? 1 : -1))
        return (<Card key={k} className={cn('relative flex min-h-36 flex-col overflow-hidden transition-shadow', over == k && 'ring-2 ring-primary/40')}
          onDragOver={e => { e.preventDefault(); setOver(k) }} onDragLeave={() => setOver('')} onDrop={e => drop(e, k)}>
          <div className="flex items-center gap-2.5 border-b border-border/60 px-4 py-3">
            <span className="size-2 rounded-full" style={{ background: c }} />
            <h3 className="section-title">{tr(k)}</h3>
            <Badge className={cn('ms-auto', ts.length > 8 && 'bg-[color-mix(in_srgb,var(--destructive)_12%,transparent)] text-destructive')} title={tr('cap')}>{nf(ts.length)}</Badge>
          </div>
          <p className="px-4 pt-2.5 text-[0.75rem] leading-relaxed text-muted-foreground">{tr(k + 'S')}</p>
          <div className="flex-1 space-y-1 p-2.5">
            <AnimatePresence initial={false}>
              {ts.map(x => (<motion.div key={x.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: .96 }}>
                <div draggable onDragStart={e => e.dataTransfer.setData('t', x.id)}
                  className="group/row cursor-grab rounded-[10px] px-1.5 py-1.5 transition-colors hover:bg-accent/70">
                  <div className="flex items-start gap-2.5">
                    <button type="button" onClick={() => tog(x.id)} aria-label={tr(k)}
                      className="mt-0.5 grid size-[18px] shrink-0 cursor-pointer place-items-center rounded-full border-2 p-0 transition-colors"
                      style={{ borderColor: c, background: x.done ? c : 'transparent' }}>
                      {x.done && <CheckIcon className="size-2.5 text-white" strokeWidth={3.5} />}
                    </button>
                    <span className="min-w-0 flex-1 text-[0.8125rem] leading-snug">{ttl(x)}</span>
                  </div>
                  <div className="mt-1 flex min-h-[18px] flex-wrap items-center gap-x-2 gap-y-1 ps-7">
                    {!x.src && (<Select value={x.tag || 'none'} onValueChange={v => setTag(x.id, v == 'none' ? '' : v)}>
                      <SelectTrigger size="sm" aria-label={tr('tag')} className={cn('h-auto! w-auto shrink-0 gap-0 rounded border-0! bg-transparent! px-0! py-0! text-[0.75rem]! leading-5 shadow-none [&_svg]:hidden', x.tag ? 'font-medium text-primary underline-offset-2 hover:underline' : 'text-muted-foreground opacity-0 transition-opacity hover:text-foreground hover:underline focus-visible:opacity-100 group-hover/row:opacity-100')}>{x.tag ? tr(tagKey(x.tag)) : tr('tag')}</SelectTrigger>
                      <SelectContent position="popper" className="min-w-32"><SelectItem value="none">{tr('tagNone')}</SelectItem>{TAGS.map(k => <SelectItem key={k} value={k}>{tr(tagKey(k))}</SelectItem>)}</SelectContent>
                    </Select>)}
                    {!x.src && TAGS.includes(x.tag) && (<StudyPick compact book={x.book} unit={x.unit} onChange={({ book, unit }) => up(s => { const y = s.tasks.find(z => z.id == x.id); if (y) { y.book = book || ''; y.unit = unit || '' } })} />)}
                    {x.src && <span className="text-[0.75rem] leading-5 text-muted-foreground">{tr('recall')}</span>}
                    <Due x={x} />
                    {!x.src && <button type="button" onClick={() => del(x.id)} aria-label={tr('delete')}
                      className="ms-auto cursor-pointer rounded p-0.5 text-muted-foreground opacity-0 transition-opacity hover:bg-[color-mix(in_srgb,var(--destructive)_12%,transparent)] hover:text-destructive focus-visible:opacity-100 group-hover/row:opacity-100"><XIcon className="size-3.5" /></button>}
                  </div>
                </div></motion.div>))}
            </AnimatePresence>
            {!ts.length && <Empty className="gap-2 p-4"><EmptyHeader><EmptyMedia variant="icon"><InboxIcon className="size-4" /></EmptyMedia><EmptyTitle className="text-[0.75rem] font-normal text-muted-foreground">{tr('none')}</EmptyTitle></EmptyHeader></Empty>}
          </div>
        </Card>) })}
    </div>
    {!!archive.length && (<Button type="button" variant="ghost" onClick={() => goto?.('history', 'tasks')} className="mt-3 h-auto w-full justify-center gap-2 rounded-[12px] px-4 py-3 text-[0.8125rem] font-normal text-muted-foreground hover:text-foreground">
      <CheckIcon className="size-4" />{nf(archive.length)} {tr('doneItems')} · {tr('openHistory')}</Button>)}
    <TaskGuide open={!!pending} name={task?.title} onClose={close} onDone={({ quad }) => {
      up(s => { const x = s.tasks.find(y => y.id == pending); if (x) x.q = quad })
      toast?.toast({ title: tr(quad), description: tr(quad + 'S') }) }} />
  </div>)
}
