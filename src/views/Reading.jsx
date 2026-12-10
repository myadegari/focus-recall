import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Swap, shown, swapContent, vt } from '../components/swap'
import { PlusIcon } from '../components/icons/plus'
import { TrashIcon } from '../components/icons/trash'
import { CircleCheckIcon } from '../components/icons/circle-check'
import { CircleIcon } from '../components/icons/circle'
import { AlertIcon } from '../components/icons/alert'
import { BookOpenIcon } from '../components/icons/book-open'
import { useApp, INT, R, today, addDays, diff, uid, toDate, toISO } from '../store'
import { bookStats } from '../lib/report'
import { BOOK_LABELS, labelKey, leaves, leafOf, leafName, genUnits } from '../lib/books'
import { Button, Card, Badge, PageHeader, Tabs, TabsList, TabsTrigger, cn } from '../ui'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../components/ui/select'
import { UnitSelect } from '../components/StudyPick'
import { InputGroup, InputGroupInput, InputGroupAddon, InputGroupButton } from '../components/ui/input-group'
import { DatePicker } from '../components/ui/date-picker'
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } from '../components/ui/empty'
function Curve({ it }) {
  const { tr, nf } = useApp(), W = 640, H = 250, p = 34, x = t => p + t / 65 * (W - 2 * p), y = r => H - p - r * (H - 2 * p)
  const path = revs => { let d = ''; for (let t = 0; t <= 65; t += .5) d += (t ? 'L' : 'M') + x(t).toFixed(1) + ',' + y(R(revs, t)).toFixed(1); return d }, now = Math.min(65, Math.max(0, diff(today(), it.date)))
  return (<div><svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ direction: 'ltr' }}>
    {[0, .25, .5, .75, 1].map(v => <g key={v}><line x1={p} x2={W - p} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeDasharray="2 6" /><text x="2" y={y(v) + 4} fontSize="11" fill="var(--muted-foreground)">{nf(v * 100)}%</text></g>)}
    {[0, 15, 30, 45, 60].map(t => <text key={t} x={x(t) - 8} y={H - 10} fontSize="11" fill="var(--muted-foreground)">{nf(t)}</text>)}
    <path d={path([])} fill="none" stroke="var(--destructive)" strokeWidth="2" strokeDasharray="5 5" opacity=".7" />
    <motion.path key={it.id} d={path(INT)} fill="none" stroke="var(--primary)" strokeWidth="3.5" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, ease: 'easeOut' }} />
    {INT.map(n => <circle key={n} cx={x(n)} cy={y(R(INT, n))} r="4" fill="var(--primary)" />)}
    <line x1={x(now)} x2={x(now)} y1={p - 10} y2={H - p} stroke="var(--warm)" strokeDasharray="3 4" /></svg>
    <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted-foreground">
      <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-0 w-5 border-t-2 border-dashed border-destructive/70" />{tr('noRev')}</span>
      <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-[2px] w-5 rounded-full bg-primary" />{tr('withRev')}</span>
      <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-3 w-[2px] rounded-full bg-warm" />{tr('today')}</span>
    </div></div>)
}
function Marks({ it, onToggle }) {
  const { tr, nf, fd } = useApp()
  return (<div className="mt-4 flex flex-wrap gap-2">{INT.map((n, i) => { const d = addDays(it.date, n), st = it.done[i] ? 'd' : d <= today() ? 'due' : ''
    const face = <>{st == 'd' ? <CircleCheckIcon className="size-3.5" /> : st ? <AlertIcon className="size-3.5" /> : <CircleIcon className="size-3.5" />}{tr('day')} {nf(n)} · {fd(d)}</>
    const skin = cn('gap-1.5 rounded-full px-3 py-1.5 text-xs', st == 'd' && 'bg-success/15 text-success', st == 'due' && 'border-destructive/40 bg-destructive/10 text-destructive')
    // Clicking a mark is how a review you already did (before using the app) gets recorded.
    return onToggle
      ? <button key={n} type="button" onClick={() => onToggle(i)} aria-pressed={!!it.done[i]} title={tr('markRev')} className={cn('cursor-pointer transition-opacity hover:opacity-80', skin)}>{face}</button>
      : <Badge key={n} className={skin}>{face}</Badge> })}</div>)
}
const TABS = { log: 'tabLog', lib: 'tabLib' }
export default function Reading({ goto, tab: given, onTab }) {
  const { S, up, tr, nf, fd, syncNow, toggleStage } = useApp()
  const [own, setOwn] = useState('log')
  const tab = given || own, setTab = v => swapContent(() => { setOwn(v); onTab?.(v) }, 'tab', 'read:' + v)
  useEffect(() => { shown('tab', 'read:' + tab) }, [tab])
  const [title, setTitle] = useState(''), [date, setDate] = useState(today())
  const [bookSel, setBookSel] = useState(null), [sel, setSel] = useState(null), [openSec, setOpenSec] = useState(null)
  const [bt, setBt] = useState(''), [au, setAu] = useState(''), [sec, setSec] = useState(''), [page, setPage] = useState('')
  // book structure: what the units are called, how many, and what each one holds
  const [lb, setLb] = useState('section'), [count, setCount] = useState(''), [pages, setPages] = useState(''), [parts, setParts] = useState('')
  // logging one unit, on any date — this is how yesterday's reading gets entered
  const [uSel, setUSel] = useState(''), [uDate, setUDate] = useState(today()), [uMin, setUMin] = useState('')
  const books = S.books || [], items = S.items, book = books.find(b => b.id == bookSel), it = items.find(i => i.id == sel)
  const loose = items.filter(i => !i.book), sections = items.filter(i => i.book == bookSel), days = it ? diff(today(), it.date) : 0
  // Kept exactly as before: an item with no book, so the quick flow and its test still work.
  const add = () => { if (!title.trim()) return; const id = uid(); up(s => { s.items.push({ id, title: title.trim(), date: date || today(), done: INT.map(() => false) }) }); syncNow(); setSel(id); setBookSel(null); setTitle('') }
  const addBook = () => { if (!bt.trim()) return; const id = uid(); up(s => { s.books = [...(s.books || []), { id, title: bt.trim(), author: au.trim(), created: today() }] }); syncNow(); setBookSel(id); setSel(null); setBt(''); setAu('') }
  const addSec = () => { if (!sec.trim() || !bookSel) return; const id = uid(); up(s => { s.items.push({ id, book: bookSel, title: sec.trim(), page: page ? +page || '' : '', date: today(), min: 0, done: INT.map(() => false) }) }); syncNow(); setSec(''); setPage(''); setOpenSec(id) }
  const del = id => { up(s => { s.items = s.items.filter(i => i.id != id); s.tasks = s.tasks.filter(t => t.item != id) }); setSel(null) }
  const delBook = id => { up(s => { s.books = (s.books || []).filter(b => b.id != id); s.items = s.items.filter(i => i.book != id) }); setBookSel(null) }
  const setItem = (id, patch) => up(s => { const x = s.items.find(i => i.id == id); if (x) Object.assign(x, patch) })
  const ls = book ? leaves(book) : [], loggedOf = k => sections.find(i => i.unit == k)
  const upBook = (id, fn) => up(s => { const b = (s.books || []).find(x => x.id == id); if (b) fn(b) })
  // Rename or re-page one unit (or one of its parts) from the structure tab.
  const setLeaf = (l, patch) => upBook(book.id, b => { const u = (b.units || []).find(x => x.id == (l.part ? l.unit.id : l.key)); if (!u) return
    if (l.part) { const p = (u.parts || []).find(x => x.id == l.key); if (p) Object.assign(p, patch) } else Object.assign(u, patch) })
  const delLeaf = l => upBook(book.id, b => { if (l.part) { const u = (b.units || []).find(x => x.id == l.unit.id); if (u) u.parts = (u.parts || []).filter(x => x.id != l.key) }
    else b.units = (b.units || []).filter(x => x.id != l.key) })
  // The full book form: how many units, how many pages each, and whether a unit holds several parts.
  const makeBook = () => { if (!bt.trim()) return; const id = uid()
    up(s => { s.books = [...(s.books || []), { id, title: bt.trim(), author: au.trim(), created: today(), label: lb,
      units: genUnits(+count || 0, +pages || 0, +parts || 0) }] })
    syncNow(); setBookSel(id); setSel(null); setBt(''); setAu(''); setCount(''); setPages(''); setParts('') }
  // Log one unit of the book, on the date it actually happened, so past readings can be tracked too.
  const logUnit = (key = uSel) => { const l = leafOf(book, key); if (!l) return
    const had = sections.find(i => i.unit == l.key); if (had) return setOpenSec(had.id)
    const id = uid()
    up(s => { s.items.push({ id, book: book.id, unit: l.key, title: leafName(book, l, tr, nf), page: l.pages || '', date: uDate || today(), min: +uMin || 0, done: INT.map(() => false) }) })
    syncNow(); setOpenSec(id); setUSel(''); setUMin('') }
  return (<div>
    <PageHeader title={tr('reading')} sub={tr('readSub')} />
    <Tabs value={tab} onValueChange={setTab}><TabsList className="mb-5 grid w-full grid-cols-2 sm:inline-flex sm:w-auto">
      {Object.entries(TABS).map(([v, k]) => <TabsTrigger key={v} value={v}>{tr(k)}</TabsTrigger>)}
    </TabsList></Tabs>
    <Swap key={tab} still={vt()} data-tab-panel>
    {tab == 'log' ? (<div>
    <div className="mb-6 flex flex-wrap items-center gap-2">
      <InputGroup className="h-12 min-w-56 flex-1 rounded-[14px] bg-input">
        <InputGroupInput data-new-input="" placeholder={tr('readPh')} value={title} onChange={e => setTitle(e.target.value)} onKeyDown={e => e.key == 'Enter' && add()} />
        <InputGroupAddon align="inline-end" className="pe-1.5"><InputGroupButton variant="default" className="h-9 rounded-xl px-3.5" onClick={add}><PlusIcon className="size-4" />{tr('track')}</InputGroupButton></InputGroupAddon>
      </InputGroup>
      <DatePicker className="w-full sm:w-40" placeholder={tr('pickDate')} locale={S.cfg.lang} value={toDate(date)} onChange={dt => setDate(toISO(dt))} /></div>
    <div className={cn('grid grid-cols-1 items-start gap-4', (books.length || items.length) > 0 && 'lg:grid-cols-[300px_1fr]')}>
      <div className="space-y-3">
        <Card className="p-3">
          <div className="flex items-center justify-between gap-2 px-1 pb-1.5"><b className="text-sm">{tr('books')}</b><Badge className="tabular-nums">{nf(books.length)}</Badge></div>
          <div className="space-y-0.5">{books.map(b => { const st = bookStats(b, items, l => leafName(b, l, tr, nf))
            return (<div key={b.id} role="button" tabIndex={0} onClick={() => { setBookSel(b.id); setSel(null) }}
              className={cn('cursor-pointer rounded-xl px-2 py-2 transition-colors hover:bg-accent/50', b.id == bookSel && 'bg-accent/60')}>
              <div className="flex items-center justify-between gap-2"><span className="min-w-0 flex-1 truncate text-[13px] font-medium">{b.title}</span><span className="shrink-0 text-[12px] tabular-nums text-muted-foreground">{nf(Math.round(st.pct * 100))}%</span></div>
              <div className="mt-1.5 flex items-center gap-2"><div className="h-1 flex-1 overflow-hidden rounded-full bg-foreground/10"><span className="block h-full rounded-full bg-primary" style={{ width: `${st.pct * 100}%` }} /></div><span className="shrink-0 text-[12px] tabular-nums text-muted-foreground">{nf(st.read)}/{nf(st.total)}</span></div>
            </div>) })}</div>
          {!books.length && <p className="px-1 pb-2 pt-1 text-xs leading-relaxed text-muted-foreground">{tr('noBooks')}</p>}
          <div className="mt-2 space-y-2 border-t border-border/60 pt-2.5">
            <input value={bt} onChange={e => setBt(e.target.value)} onKeyDown={e => e.key == 'Enter' && addBook()} placeholder={tr('addBook')}
              className="h-9 w-full rounded-xl border border-border/70 bg-input px-3 text-[13px] outline-none focus:border-primary/60" />
            <div className="flex gap-2"><input value={au} onChange={e => setAu(e.target.value)} onKeyDown={e => e.key == 'Enter' && addBook()} placeholder={tr('authorPh')}
              className="h-9 min-w-0 flex-1 rounded-xl border border-border/70 bg-input px-3 text-[13px] outline-none focus:border-primary/60" />
              <Button onClick={addBook} aria-label={tr('addBook')} className="h-9 shrink-0 px-3"><PlusIcon className="size-4" /></Button></div>
          </div>
        </Card>
        <Card className="p-3">
          <div className="flex items-center justify-between gap-2 px-1 pb-1.5"><b className="text-sm">{tr('allReadings')}</b><Badge className="tabular-nums">{nf(loose.length)}</Badge></div>
          <div className="space-y-2">{loose.map(i => (<motion.div key={i.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <div role="button" tabIndex={0} onClick={() => { setSel(i.id); setBookSel(null) }}
              className={cn('cursor-pointer rounded-xl p-2 transition-colors hover:bg-accent/50', i.id == sel && 'bg-accent/60')}>
              <b className="mb-2 block truncate text-[13px]">{i.title}</b>
              <div className="flex gap-1.5">{INT.map((n, j) => <span key={j} className={cn('h-1.5 flex-1 rounded-full bg-muted-foreground/20', i.done[j] && 'bg-success', !i.done[j] && addDays(i.date, n) <= today() && 'bg-destructive')} />)}</div>
            </div></motion.div>))}
            {!loose.length && <p className="px-1 pb-1 text-xs text-muted-foreground">{tr('noRead')}</p>}
          </div>
        </Card>
      </div>
      <AnimatePresence mode="wait">
        {book ? (<motion.div key={book.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: .18 }}><Card className="p-6">
          <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="display truncate text-xl">{book.title}</h2>{!!book.author && <p className="mt-0.5 text-xs text-muted-foreground">{book.author}</p>}</div>
            <Button variant="destructive" size="sm" className="shrink-0" onClick={() => delBook(book.id)}><TrashIcon className="size-4" />{tr('delete')}</Button></div>
          {(() => { const st = bookStats(book, items, l => leafName(book, l, tr, nf))
            return (<>
              <div className="my-5 grid grid-cols-3 gap-2 sm:gap-3">{[[nf(Math.round(st.pct * 100)) + tr('pct'), tr('readPct')], [nf(Math.round(st.revPct * 100)) + tr('pct'), tr('revPct')], [nf(st.min) + ' ' + tr('minutes'), tr('timeSpent')]].map(([v, l]) => (
                <div key={l} className="min-w-0 rounded-2xl border border-border/70 bg-background/30 p-3 sm:p-4"><b className="block text-lg font-bold tabular-nums sm:text-xl">{v}</b><span className="mt-1 block text-[12px] leading-tight text-muted-foreground">{l}</span></div>))}</div>
              <div className="h-1.5 overflow-hidden rounded-full bg-foreground/10"><span className="block h-full rounded-full bg-primary" style={{ width: `${st.pct * 100}%` }} /></div>
              {!!st.low.length && <p className="mt-3 text-[12px] leading-relaxed text-muted-foreground">{tr('lagging')}: {st.low.slice(0, 4).map(x => x.title).join(' · ')}</p>}
              {!!ls.length && (<div className="mt-4 rounded-2xl border border-border/70 p-3">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <b className="text-sm tabular-nums">{nf(st.read)} / {nf(st.total)}</b>
                  <span className="text-[12px] text-muted-foreground">{tr('remaining')} {nf(Math.max(0, st.total - st.read))} · {tr(labelKey(book))}</span>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <UnitSelect book={book} value={uSel} onChange={setUSel} className="min-w-40" />
                  <DatePicker className="w-36" locale={S.cfg.lang} value={toDate(uDate)} onChange={dt => setUDate(toISO(dt))} />
                  <input value={uMin} onChange={e => setUMin(e.target.value.replace(/[^0-9]/g, ''))} placeholder={tr('minutes')} aria-label={tr('minutes')} inputMode="numeric"
                    className="h-8 w-16 rounded-lg border border-border/70 bg-input px-2 text-[12px] tabular-nums outline-none focus:border-primary/60" />
                  <Button onClick={() => logUnit()} disabled={!uSel} className="h-8 shrink-0 px-3 text-[12px]">{tr('logReading')}</Button>
                </div>
                <div className="mt-3 flex max-h-44 flex-wrap gap-1.5 overflow-auto">
                  {ls.map(l => { const i = loggedOf(l.key), name = leafName(book, l, tr, nf)
                    return (<button key={l.key} type="button" aria-pressed={!!i} onClick={() => (i ? setOpenSec(i.id) : logUnit(l.key))}
                      className={cn('max-w-full cursor-pointer truncate rounded-full border px-2.5 py-1 text-[12px] transition-colors', i ? 'border-success/40 bg-success/10 text-success' : 'border-border/70 text-muted-foreground hover:bg-accent/60 hover:text-foreground')}>{name}</button>) })}
                </div>
              </div>)}
              <div className="mt-5 space-y-2 border-t border-border/60 pt-4">
                {!ls.length && <div className="flex flex-wrap gap-2">
                  <input value={sec} onChange={e => setSec(e.target.value)} onKeyDown={e => e.key == 'Enter' && addSec()} placeholder={tr('sectionPh')}
                    className="h-10 min-w-40 flex-1 rounded-xl border border-border/70 bg-input px-3 text-[13px] outline-none focus:border-primary/60" />
                  <input value={page} onChange={e => setPage(e.target.value.replace(/[^0-9]/g, ''))} onKeyDown={e => e.key == 'Enter' && addSec()} placeholder={tr('page')} inputMode="numeric"
                    className="h-10 w-20 rounded-xl border border-border/70 bg-input px-3 text-[13px] outline-none focus:border-primary/60" />
                  <Button onClick={addSec} className="h-10 shrink-0 px-3.5"><PlusIcon className="size-4" /><span className="hidden sm:inline">{tr('add')}</span></Button>
                </div>}
                <div className="space-y-1.5">{sections.map(i => { const on = openSec == i.id
                  return (<div key={i.id} className={cn('rounded-2xl border transition-colors', on ? 'border-primary/50' : 'border-border/70')}>
                    <div className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                      <div role="button" tabIndex={0} onClick={() => setOpenSec(on ? null : i.id)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-[13px]">{i.title}</span>
                        {!!i.page && <span className="shrink-0 text-[12px] tabular-nums text-muted-foreground">{tr('page')} {nf(i.page)}</span>}
                        <span className="shrink-0 text-[12px] tabular-nums text-muted-foreground">{nf(i.min || 0)} {tr('minutes')}</span>
                      </div>
                      <div className="flex gap-1">{INT.map((n, j) => <span key={j} className={cn('h-1.5 w-4 rounded-full bg-muted-foreground/20', i.done[j] && 'bg-success', !i.done[j] && addDays(i.date, n) <= today() && 'bg-destructive')} />)}</div>
                      <button onClick={() => setItem(i.id, { min: (i.min || 0) + 15 })} className="cursor-pointer rounded-full border border-border/70 px-2 py-0.5 text-[12px] font-semibold tabular-nums text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground">{tr('add15')}</button>
                      <button onClick={() => del(i.id)} aria-label={tr('delete')} className="cursor-pointer rounded-full p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"><TrashIcon className="size-3.5" /></button>
                    </div>
                    {on && <div className="border-t border-border/60 p-3">
                      <Curve it={i} /><Marks it={i} onToggle={j => toggleStage(i.id, j)} />
                      <div className="mt-3 flex items-center gap-2"><span className="text-[12px] text-muted-foreground">{tr('timeSpent')}</span>
                        <input type="number" min="0" defaultValue={i.min || 0} onBlur={e => setItem(i.id, { min: Math.max(0, +e.target.value || 0) })} key={i.id + ':' + (i.min || 0)}
                          className="h-8 w-20 rounded-lg border border-border/70 bg-input px-2 text-[12px] tabular-nums outline-none focus:border-primary/60" />
                        <span className="text-[12px] text-muted-foreground">{tr('minutes')}</span></div>
                    </div>}
                  </div>) })}
                  {!sections.length && <p className="px-1 py-1 text-xs text-muted-foreground">{tr('noSections')}</p>}
                </div>
              </div></>) })()}
        </Card></motion.div>)
        : it ? (<motion.div key={it.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: .18 }}><Card className="p-6">
          <div className="flex items-start justify-between gap-3"><h2 className="display text-xl">{it.title}</h2><Button variant="destructive" size="sm" onClick={() => del(it.id)}><TrashIcon className="size-4" />{tr('delete')}</Button></div>
          <div className="my-5 grid grid-cols-3 gap-2 sm:gap-3">{[[nf(Math.round(R(INT.filter((n, i) => it.done[i]), days) * 100)) + tr('pct'), tr('ret')], [nf(it.done.filter(Boolean).length) + '/' + nf(INT.length), tr('revDone')], [nf(days), tr('since')]].map(([v, l]) => (
            <div key={l} className="min-w-0 rounded-2xl border border-border/70 bg-background/30 p-3 sm:p-4"><b className="block text-xl font-bold tabular-nums sm:text-2xl">{v}</b><span className="mt-1 block text-[12px] leading-tight text-muted-foreground">{l}</span></div>))}</div>
          <Curve it={it} /><Marks it={it} onToggle={j => toggleStage(it.id, j)} />
        </Card></motion.div>)
        : (<motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><Card className="p-4"><Empty className="p-2 md:p-4"><EmptyHeader><EmptyMedia variant="icon"><BookOpenIcon className="size-5" /></EmptyMedia><EmptyDescription>{tr('pickBook')}</EmptyDescription></EmptyHeader></Empty></Card></motion.div>)}
      </AnimatePresence>
    </div>
    </div>) : (<div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[320px_1fr]">
      <Card className="p-4">
        <b className="text-sm">{tr('newBook')}</b>
        <div className="mt-3 space-y-2">
          <input value={bt} onChange={e => setBt(e.target.value)} onKeyDown={e => e.key == 'Enter' && makeBook()} placeholder={tr('addBook')} aria-label={tr('addBook')}
            className="h-9 w-full rounded-xl border border-border/70 bg-input px-3 text-[13px] outline-none focus:border-primary/60" />
          <input value={au} onChange={e => setAu(e.target.value)} onKeyDown={e => e.key == 'Enter' && makeBook()} placeholder={tr('authorPh')}
            className="h-9 w-full rounded-xl border border-border/70 bg-input px-3 text-[13px] outline-none focus:border-primary/60" />
          <div className="grid grid-cols-2 gap-2">
            <Select value={lb} onValueChange={setLb}>
              <SelectTrigger aria-label={tr('label')} className="h-9 w-full rounded-xl border-border/70 bg-input text-[13px]"><SelectValue /></SelectTrigger>
              <SelectContent position="popper">{BOOK_LABELS.map(v => <SelectItem key={v} value={v}>{tr(labelKey({ label: v }))}</SelectItem>)}</SelectContent>
            </Select>
            <input value={count} onChange={e => setCount(e.target.value.replace(/[^0-9]/g, ''))} placeholder={tr('unitCount')} aria-label={tr('unitCount')} inputMode="numeric"
              className="h-9 w-full rounded-xl border border-border/70 bg-input px-3 text-[13px] tabular-nums outline-none focus:border-primary/60" />
            <input value={pages} onChange={e => setPages(e.target.value.replace(/[^0-9]/g, ''))} placeholder={tr('unitPages')} aria-label={tr('unitPages')} inputMode="numeric"
              className="h-9 w-full rounded-xl border border-border/70 bg-input px-3 text-[13px] tabular-nums outline-none focus:border-primary/60" />
            <input value={parts} onChange={e => setParts(e.target.value.replace(/[^0-9]/g, ''))} placeholder={tr('partsPer')} aria-label={tr('partsPer')} inputMode="numeric"
              className="h-9 w-full rounded-xl border border-border/70 bg-input px-3 text-[13px] tabular-nums outline-none focus:border-primary/60" />
          </div>
          <p className="text-[12px] leading-relaxed text-muted-foreground">{tr('compositeHint')}</p>
          <Button onClick={makeBook} disabled={!bt.trim()} className="h-9 w-full">{tr('build')}</Button>
        </div>
      </Card>
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <b className="text-sm">{tr('structure')}</b>
          <Select value={book ? book.id : ''} onValueChange={v => { setBookSel(v || null); setSel(null) }}>
            <SelectTrigger size="sm" aria-label={tr('studyBook')} className="h-8 max-w-56 rounded-lg border-border/60 bg-transparent px-2 text-[12px]"><SelectValue placeholder={tr('studyBook')} /></SelectTrigger>
            <SelectContent position="popper" className="min-w-44">{books.map(b => <SelectItem key={b.id} value={b.id}>{b.title}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        {!book ? <p className="mt-3 text-xs text-muted-foreground">{tr('pickBook')}</p> : (<>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Badge className="rounded-full text-[12px] tabular-nums">{nf(bookStats(book, items).read)} / {nf(ls.length)}</Badge>
            <span className="text-[12px] text-muted-foreground">{tr(labelKey(book))}</span>
            <Button variant="outline" size="sm" className="h-8 text-[12px]" onClick={() => upBook(book.id, b => { b.units = [...(b.units || []), ...genUnits(1, +pages || 0, 0, (b.units || []).length + 1)] })}><PlusIcon className="size-3.5" />{tr('addUnit')}</Button>
            <Button variant="destructive" size="sm" className="ms-auto h-8 text-[12px]" onClick={() => delBook(book.id)}><TrashIcon className="size-3.5" />{tr('delete')}</Button>
          </div>
          <div className="mt-3 max-h-[30rem] space-y-1 overflow-auto pe-1">
            {ls.map(l => { const i = loggedOf(l.key)
              return (<div key={l.key} className={cn('rounded-xl border px-2 py-1.5', i ? 'border-success/30 bg-success/5' : 'border-border/70')}>
                <div className="flex flex-wrap items-center gap-1.5">
                  {l.part && <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[12px] tabular-nums text-muted-foreground">{nf(l.unit.no)}.{nf(l.no)}</span>}
                  <span className="w-7 shrink-0 text-[12px] tabular-nums text-muted-foreground">{nf(l.no)}</span>
                  <input value={(l.part || l.unit).title || ''} onChange={e => setLeaf(l, { title: e.target.value })} placeholder={leafName(book, l, tr, nf)} aria-label={leafName(book, l, tr, nf)}
                    className="h-8 min-w-28 flex-1 rounded-lg border border-border/60 bg-transparent px-2 text-[12px] outline-none focus:border-primary/60" />
                  <input value={(l.part || l.unit).pages || ''} onChange={e => setLeaf(l, { pages: +e.target.value.replace(/[^0-9]/g, '') || 0 })} placeholder={tr('page')} aria-label={tr('unitPages')} inputMode="numeric"
                    className="h-8 w-16 rounded-lg border border-border/60 bg-transparent px-2 text-[12px] tabular-nums outline-none focus:border-primary/60" />
                  <button type="button" onClick={() => delLeaf(l)} aria-label={tr('delete')} className="cursor-pointer rounded-full p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"><TrashIcon className="size-3.5" /></button>
                </div>
              </div>) })}
            {!ls.length && <p className="py-2 text-xs text-muted-foreground">{tr('noStructure')}</p>}
          </div>
        </>)}
      </Card>
    </div>)}
    </Swap>
  </div>)
}
