import { Fragment, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Swap, shown, swapContent, vt } from '../components/swap'
import { PlusIcon } from '../components/icons/plus'
import { TrashIcon } from '../components/icons/trash'
import { CircleCheckIcon } from '../components/icons/circle-check'
import { CircleIcon } from '../components/icons/circle'
import { AlertIcon } from '../components/icons/alert'
import { SearchIcon } from '../components/icons/search'
import { BookOpenIcon } from '../components/icons/book-open'
import { useApp, R, today, addDays, diff, uid, toDate, toISO } from '../store'
import { bookStats } from '../lib/report'
import { DEFAULT_CATCH_CAP, normCfg, normLadder, stepOf, catchupQueue, todayQueue, planCatchup, newItemFields, retrievabilityOf, reviewStats } from '../lib/scheduler'
import GradeButtons from '../components/GradeButtons'
import Modal from '../components/Modal'
import { BOOK_LABELS, labelKey, leaves, leafOf, leafName, genUnits } from '../lib/books'
import { Button, Card, Badge, Input, PageHeader, Section, Stat, Bar, Divider, Tabs, TabsList, TabsTrigger, cn } from '../ui'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../components/ui/select'
import { UnitSelect } from '../components/StudyPick'
import { InputGroup, InputGroupInput, InputGroupAddon, InputGroupButton } from '../components/ui/input-group'
import { DatePicker } from '../components/ui/date-picker'
import { Empty, EmptyHeader, EmptyMedia, EmptyDescription } from '../components/ui/empty'
import { en } from '../lib/utils'
const onlyDigits = v => en(String(v)).replace(/[^0-9]/g, '')
function Curve({ it }) {
  const { S, tr, nf } = useApp(), ladder = normLadder(S.cfg.ladder), maxT = Math.max(65, ladder[ladder.length - 1] || 65)
  const W = 640, H = 250, p = 34, x = t => p + t / maxT * (W - 2 * p), y = r => H - p - r * (H - 2 * p)
  const path = revs => { let d = ''; const stepT = maxT / 130; for (let t = 0; t <= maxT; t += stepT) d += (t ? 'L' : 'M') + x(t).toFixed(1) + ',' + y(R(revs, t)).toFixed(1); return d }, now = Math.min(maxT, Math.max(0, diff(today(), it.date)))
  const ticks = [0, .25, .5, .75, 1].map(v => Math.round(v * maxT))
  return (<div><svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ direction: 'ltr' }}>
    {[0, .25, .5, .75, 1].map(v => <g key={v}><line x1={p} x2={W - p} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeDasharray="2 6" /><text x="2" y={y(v) + 4} fontSize="12" fill="var(--muted-foreground)">{nf(v * 100)}%</text></g>)}
    {ticks.map(t => <text key={t} x={x(t) - 8} y={H - 10} fontSize="12" fill="var(--muted-foreground)">{nf(t)}</text>)}
    <path d={path([])} fill="none" stroke="var(--destructive)" strokeWidth="2" strokeDasharray="5 5" opacity=".7" />
    <motion.path key={it.id} d={path(ladder)} fill="none" stroke="var(--primary)" strokeWidth="3.5" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, ease: 'easeOut' }} />
    {ladder.map(n => <circle key={n} cx={x(n)} cy={y(R(ladder, n))} r="4" fill="var(--primary)" />)}
    <line x1={x(now)} x2={x(now)} y1={p - 10} y2={H - p} stroke="var(--warm)" strokeDasharray="3 4" /></svg>
    <div className="mt-2 flex flex-wrap gap-4 text-[0.75rem] text-muted-foreground">
      <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-0 w-5 border-t-2 border-dashed border-destructive/70" />{tr('noRev')}</span>
      <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-[2px] w-5 rounded-full bg-primary" />{tr('withRev')}</span>
      <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-3 w-[2px] rounded-full bg-warm" />{tr('today')}</span>
    </div></div>)
}
function Marks({ it, onToggle }) {
  const { S, tr, nf, fd } = useApp(), ladder = normLadder(S.cfg.ladder), step = stepOf(it, ladder)
  return (<div className="mt-4 flex flex-wrap gap-2">{ladder.map((n, i) => { const done = i < step, next = i == step, d = next && it.due ? it.due : addDays(it.date, n)
    const st = done ? 'd' : next && it.due && it.due <= today() ? 'due' : ''
    const face = <>{st == 'd' ? <CircleCheckIcon className="size-3.5" /> : st ? <AlertIcon className="size-3.5" /> : <CircleIcon className="size-3.5" />}{tr('day')} {nf(n)}{next && it.due ? ' · ' + fd(d) : ''}</>
    const skin = cn('gap-1.5 rounded-full px-3 py-1.5 text-[0.75rem]', st == 'd' && 'bg-success/15 text-success', st == 'due' && 'border-destructive/40 bg-destructive/10 text-destructive')
    // Clicking a mark is how a review you already did (before using the app) gets recorded.
    return onToggle
      ? <Button key={n} type="button" size="xs" variant="secondary" disabled={!next} onClick={() => onToggle(i)} aria-pressed={done} title={next ? tr('markRev') : undefined} className={cn('h-auto rounded-full px-3 py-1.5 font-normal transition-opacity hover:opacity-80 disabled:cursor-default disabled:opacity-70', skin)}>{face}</Button>
      : <Badge key={n} className={skin}>{face}</Badge> })}</div>)
}
// The review marks of one reading across the ladder: done, due, or still ahead.
function Stages({ it, bar, className }) {
  const { S } = useApp(), ladder = normLadder(S.cfg.ladder), step = stepOf(it, ladder)
  return (<div className={className}>{ladder.map((n, j) => <span key={j} className={cn(bar, 'rounded-full bg-[color-mix(in_srgb,var(--foreground)_12%,transparent)]', j < step && 'bg-success', j == step && it.due && it.due <= today() && 'bg-destructive')} />)}</div>)
}

// One study circle and six review circles for one row of the book table.
function StudyDot({ item, name, onLog, onOpen }) {
  const { tr } = useApp(), done = !!item
  const label = `${name} — ${tr(done ? 'readDone' : 'readNotRead')}`
  return (<Button type="button" variant="ghost" size="icon-xs" aria-pressed={done} aria-label={label} title={label} onClick={() => done ? onOpen?.() : onLog?.()}
    className="size-6 rounded-full hover:bg-transparent hover:scale-110">
    <span aria-hidden className={cn('block size-3.5 rounded-full', done ? 'bg-primary' : 'border-2 border-[color-mix(in_srgb,var(--foreground)_25%,transparent)]')} />
  </Button>)
}
function RevDot({ item, name, j }) {
  const { S, tr, nf, toggleStage } = useApp(), ladder = normLadder(S.cfg.ladder)
  const hollow = 'border-2 border-[color-mix(in_srgb,var(--foreground)_18%,transparent)]'
  if (!item) return (<span aria-hidden className="grid size-6 place-items-center"><span className={cn('block size-3.5 rounded-full', hollow)} /></span>)
  const step = stepOf(item, ladder)
  const n = ladder[j] ?? 0, done = j < step, due = j == step && !!item.due && item.due <= today()
  const label = `${name} — ${tr('recall')} ${tr('day')} ${nf(n)}${done ? ' · ' + tr('revDone') : ''}`
  return (<Button type="button" variant="ghost" size="icon-xs" disabled={j !== step} aria-pressed={done} aria-label={label} title={label} onClick={() => toggleStage(item.id, j)}
    className="size-6 rounded-full hover:bg-transparent hover:scale-110">
    <span aria-hidden className={cn('block size-3.5 rounded-full', done && 'bg-success', due && 'bg-destructive', !done && !due && hollow)} />
  </Button>)
}
function FsrsInfo({ it }) {
  const { S, tr, nf, fd } = useApp(), ret = retrievabilityOf(it, S.cfg)
  return (<div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[0.75rem] text-muted-foreground">
    <span>{tr('ret')} <b className="tabular-nums text-foreground">{ret == null ? '—' : nf(Math.round(ret * 100)) + tr('pct')}</b></span>
    <span>{tr('nextDue')} <b className="text-foreground">{it.due ? fd(it.due) : '—'}</b></span>
    <span>{tr('revDone')} <b className="tabular-nums text-foreground">{nf(it.reps || 0)}</b></span>
  </div>)
}
// The book as a table: one row per leaf of its structure, grouped under its unit.
// Done in green, due in red; the study circle logs an unread leaf with the panel above.
function BookTable({ book, itemOf, orphans = [], openSec, setOpenSec, onLogLeaf, onSetItem, onDel }) {
  const { S, tr, nf, fd, toggleStage } = useApp(), cfg = normCfg(S.cfg), fsrs = cfg.reviewMethod == 'fsrs', ladder = normLadder(cfg.ladder)
  const cols = fsrs ? 6 : ladder.length + 5
  // A long book (145 lessons) is searchable and shows 20 rows at a time.
  const PAGE = 20
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [badMin, setBadMin] = useState(null)
  // Minutes must be a number of zero or more. A bad value is not saved and the field shows the old one.
  const saveMin = (it, e) => {
    const raw = e.target.value.trim(), n = Number(raw)
    if (raw === '' || !Number.isFinite(n) || n < 0) { e.target.value = String(it.min || 0); setBadMin(it.id); return }
    if (badMin == it.id) setBadMin(null)
    onSetItem(it.id, { min: n })
  }
  const norm = s => String(s ?? '').toLowerCase()
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').trim()
  const needle = norm(query)
  const allLeaves = leaves(book)
  const groups = (book.units || []).map(u => ({ unit: u, all: allLeaves.filter(l => l.unit && l.unit.id == u.id) }))
    .map(g => {
      const unitName = norm(g.unit.title) + ' ' + norm(tr('unitWord')) + ' ' + nf(g.unit.no)
      const kept = !needle || unitName.includes(needle) ? g.all : g.all.filter(l =>
        (norm(leafName(book, l, tr, nf)) + ' ' + norm(l.title) + ' ' + norm(l.pages)).includes(needle))
      return { ...g, leaves: kept }
    })
    .filter(g => g.leaves.length)
  const shownOrphans = !needle ? orphans : orphans.filter(i => norm((i.title || '') + ' ' + (i.page || '')).includes(needle))
  const totalRows = groups.reduce((n, g) => n + g.leaves.length, 0) + shownOrphans.length
  useEffect(() => { setLimit(PAGE) }, [needle])
  // A lesson opened from the picker or a row must be on screen and not filtered out.
  useEffect(() => {
    if (openSec == null) return
    const leafIdx = allLeaves.findIndex(l => itemOf(l)?.id == openSec)
    const orphanIdx = leafIdx < 0 ? orphans.findIndex(o => o.id == openSec) : -1
    if (leafIdx < 0 && orphanIdx < 0) return
    let before = 0, visible = false
    for (const g of groups) {
      const pos = g.leaves.findIndex(l => itemOf(l)?.id == openSec)
      if (pos >= 0) { before += pos; visible = true; break }
      before += g.leaves.length
    }
    if (!visible && orphanIdx < 0) { setQuery(''); setLimit(leafIdx + 1); return }
    if (orphanIdx >= 0) before = groups.reduce((n, g) => n + g.leaves.length, 0) + orphanIdx
    setLimit(n => Math.max(n, before + 1))
  }, [openSec])
  const shown = []
  let left = Math.max(0, limit)
  for (const g of groups) {
    if (left <= 0) break
    const part = g.leaves.slice(0, left)
    left -= part.length
    shown.push({ ...g, shown: part })
  }
  const shownOrphanRows = shownOrphans.slice(0, left)
  const shownCount = shown.reduce((n, g) => n + g.shown.length, 0) + shownOrphanRows.length
  const leafRow = (name, pages, i, key) => {
    const on = !!i && openSec == i.id
    return (<Fragment key={key}>
      <tr className={cn('border-b border-border/40', on && 'bg-[color-mix(in_srgb,var(--foreground)_3%,transparent)]')}>
        <td className="px-2 py-1.5">
          <Button type="button" variant="ghost" onClick={() => i ? setOpenSec(on ? null : i.id) : onLogLeaf(key)} title={name}
            className="h-auto cursor-pointer justify-start bg-transparent p-0 text-start text-[0.8125rem] font-normal hover:bg-transparent">{name}</Button>
        </td>
        <td className="whitespace-nowrap px-1 py-1.5 text-[0.75rem] tabular-nums text-muted-foreground">{pages ? nf(pages) : '—'}</td>
        <td className="px-1 py-1.5 text-center"><StudyDot item={i} name={name} onLog={() => onLogLeaf(key)} onOpen={() => setOpenSec(on ? null : i.id)} /></td>
        {fsrs ? (<>
          <td className="whitespace-nowrap px-2 py-1.5 text-center text-[0.75rem]">{i?.due ? fd(i.due) : '—'}</td>
          <td className="whitespace-nowrap px-2 py-1.5 text-center text-[0.75rem] tabular-nums text-muted-foreground">{nf(i?.reps || 0)}</td>
        </>) : ladder.map((n, j) => <td key={j} className="px-0.5 py-1.5 text-center"><RevDot item={i} name={name} j={j} /></td>)}
        {!fsrs && <td className="whitespace-nowrap px-2 py-1.5 text-center text-[0.75rem] tabular-nums text-muted-foreground">{nf(i ? stepOf(i, ladder) : 0)}/{nf(ladder.length)}</td>}
        <td className="whitespace-nowrap px-2 py-1.5 text-center text-[0.75rem] tabular-nums">{nf(i?.min || 0)} {tr('minutes')}</td>
      </tr>
      <AnimatePresence initial={false}>{!!on && <tr><td colSpan={cols} className="border-b border-border/60 bg-[color-mix(in_srgb,var(--foreground)_2%,transparent)] px-4 py-3">
        <motion.div key={i.id} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
          transition={{ height: { duration: .32, ease: [0.4, 0, 0.2, 1] }, opacity: { duration: .22 } }} className="overflow-hidden">
        {fsrs ? <FsrsInfo it={i} /> : <><Curve it={i} /><Marks it={i} onToggle={j => toggleStage(i.id, j)} /></>}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[0.75rem] text-muted-foreground">{tr('timeSpent')}</span>
          <div className="flex flex-col gap-1">
            <Input type="number" min="0" defaultValue={i.min || 0} onBlur={e => saveMin(i, e)} key={i.id + ':' + (i.min || 0)} aria-label={tr('timeSpent')} className="h-8 w-20 rounded-[8px] px-2 text-[0.75rem] tabular-nums" />
            {badMin == i.id && <span role="status" className="text-[0.6875rem] leading-snug text-destructive">{tr('badField')}</span>}
          </div>
          <span className="text-[0.75rem] text-muted-foreground">{tr('minutes')}</span>
          <Button variant="outline" size="xs" onClick={() => onSetItem(i.id, { min: (i.min || 0) + 15 })} className="rounded-full px-2 font-semibold tabular-nums text-muted-foreground">{tr('add15')}</Button>
          <Button variant="ghost" size="icon-xs" onClick={() => onDel(i.id)} aria-label={tr('delete')} className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><TrashIcon className="size-3.5" /></Button>
        </div>
        </motion.div>
      </td></tr>}</AnimatePresence>
    </Fragment>)
  }
  return (<div className="space-y-2">
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-48 flex-1 sm:max-w-72">
        <SearchIcon className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input value={query} onChange={e => setQuery(e.target.value)} placeholder={tr('searchBookUnits')} aria-label={tr('searchBookUnits')} className="h-9 rounded-[10px] ps-8 text-[0.8125rem]" />
      </div>
      <span className="ms-auto text-[0.75rem] tabular-nums text-muted-foreground">{nf(shownCount)} / {nf(totalRows)}</span>
    </div>
    <div className="rounded-[12px] ring-1 ring-border/60">
    <table className="w-full border-collapse">
      <caption className="sr-only">{book.title}</caption>
      <thead>
        {fsrs ? (<tr className="text-[0.75rem] text-muted-foreground">
          <th scope="col" className="border-b border-border/60 px-2 py-2 text-start font-medium">{tr('itemCol')}</th>
          <th scope="col" className="border-b border-border/60 px-1 py-2 text-start font-medium">{tr('page')}</th>
          <th scope="col" className="border-b border-border/60 px-1 py-2 text-center font-medium">{tr('studyCol')}</th>
          <th scope="col" className="border-b border-border/60 px-2 py-2 text-center font-medium">{tr('nextDue')}</th>
          <th scope="col" className="border-b border-border/60 px-2 py-2 text-center font-medium">{tr('revDone')}</th>
          <th scope="col" className="border-b border-border/60 px-2 py-2 text-center font-medium">{tr('minutes')}</th>
        </tr>) : (<>
        <tr className="text-[0.75rem] text-muted-foreground">
          <th scope="col" rowSpan={2} className="border-b border-border/60 px-2 py-2 text-start font-medium">{tr('itemCol')}</th>
          <th scope="col" rowSpan={2} className="border-b border-border/60 px-1 py-2 text-start font-medium">{tr('page')}</th>
          <th scope="col" rowSpan={2} className="border-b border-border/60 px-1 py-2 text-center font-medium">{tr('studyCol')}</th>
          <th colSpan={ladder.length} className="px-1 pb-0.5 pt-2 text-center font-medium">{tr('recall')}</th>
          <th scope="col" rowSpan={2} className="border-b border-border/60 px-2 py-2 text-center font-medium">{tr('revDone')}</th>
          <th scope="col" rowSpan={2} className="border-b border-border/60 px-2 py-2 text-center font-medium">{tr('minutes')}</th>
        </tr>
        <tr className="text-[0.75rem] text-muted-foreground">{ladder.map(n => <th key={n} scope="col" className="border-b border-border/60 px-0.5 pb-2 text-center font-medium tabular-nums">{nf(n)}</th>)}</tr>
        </>)}
      </thead>
      <tbody>
        {shown.map(g => { const withParts = !!(g.unit.parts && g.unit.parts.length)
          const rs = g.all.filter(l => itemOf(l)).length, mins = g.all.reduce((a, l) => a + (+itemOf(l)?.min || 0), 0)
          const uname = g.unit.title || `${tr('unitWord')} ${nf(g.unit.no)}`
          return (<Fragment key={g.unit.id}>
            {withParts && (<tr className="bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)]">
              <td colSpan={cols} className="px-2 py-2">
                <span className="text-[0.8125rem] font-medium">{uname}</span>
                <span className="ms-2 text-[0.75rem] tabular-nums text-muted-foreground">{nf(rs)}/{nf(g.all.length)} · {nf(mins)} {tr('minutes')}</span>
              </td></tr>)}
            {g.shown.map(l => leafRow(leafName(book, l, tr, nf), l.pages, itemOf(l), l.key))}
          </Fragment>) })}
        {shownOrphanRows.map(i => leafRow(i.title, i.page, i, i.id))}
        {!totalRows && <tr><td colSpan={cols} className="px-4 py-8 text-center text-[0.8125rem] text-muted-foreground">{tr('noUnitFound')}</td></tr>}
      </tbody>
    </table>
    </div>
    {shownCount < totalRows && (
      <div className="flex items-center justify-center">
        <Button type="button" variant="outline" size="sm" onClick={() => setLimit(n => n + 40)} className="px-4">{tr('showMore')}</Button>
      </div>
    )}
  </div>)
}
const TABS = { log: 'tabLog', lib: 'tabLib' }
// Daily caps on offer: a short sitting for a light backlog, a longer one for a heavy week.
const CAPS = [5, 10, 15, 20, 30, 40, 50]
// Small review stats: today's count, 30-day success rate and the 7-day load forecast
// (the forecast is FSRS only, so it stays hidden in ladder mode).
function ReviewStats() {
  const { S, tr, nf } = useApp()
  const d = today(), st = reviewStats(S, d)
  const rate = st.successRate == null ? '—' : nf(Math.round(st.successRate * 100)) + tr('pct')
  const total = st.forecast ? st.forecast.reduce((a, x) => a + x.count, 0) : 0
  return (<Section title={tr('statsTitle')} bodyClassName="p-4">
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      <Stat value={nf(st.todayCount)} label={tr('statsToday')} />
      <Stat value={rate} label={tr('statsSuccess')} />
      {st.forecast && <Stat value={nf(total)} label={tr('statsForecast')} />}
    </div>
    {st.forecast && <div className="mt-3 flex flex-wrap items-center gap-1.5">{st.forecast.map(x =>
      <span key={x.day} className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--foreground)_5%,transparent)] px-2 py-0.5 text-[0.6875rem] tabular-nums text-muted-foreground">
        <span>{nf(Number(x.day.slice(8, 10)))}</span><b className="text-foreground">{nf(x.count)}</b>
      </span>)}</div>}
  </Section>)
}
// The overdue queue: first by lapses, then by lateness, then oldest due. Today's share is
// capped; the rest is spread over the next days (return mode can spread it evenly). Nothing
// is dropped, and none of it is reset.
function CatchUp() {
  const { S, up, tr, nf, fd, gradeReview, syncNow } = useApp()
  const [idx, setIdx] = useState(0)
  const d = today(), cfg = normCfg(S.cfg), fsrs = cfg.reviewMethod == 'fsrs'
  const cap = cfg.catchCap
  const cu = S.catchup || { day: '', n: 0 }, done = cu.day == d ? (+cu.n || 0) : 0
  const queue = catchupQueue(S, d, S.cfg)
  if (!queue.length) return null
  const returnEnd = S.cfg.returnAt && +S.cfg.returnDays > 0 ? addDays(S.cfg.returnAt, +S.cfg.returnDays) : ''
  const spreadDays = returnEnd && S.cfg.returnAt <= d && d < returnEnd ? Math.max(1, diff(returnEnd, d)) : 0
  const capOptions = [...new Set([...CAPS, cap])].sort((a, b) => a - b)
  const planned = planCatchup(queue, d, { cap, doneToday: done, spreadDays })
  const todayList = planned.filter(r => r.day == d)
  const rest = planned.length - todayList.length
  const cur = todayList[Math.min(idx, todayList.length - 1)]
  const bookName = cur?.item.book ? ((S.books || []).find(b => b.id == cur.item.book) || {}).title : ''
  const step = cur ? stepOf(cur.item, cfg.ladder) : 0
  const ret = fsrs && cur ? retrievabilityOf(cur.item, S.cfg) : null
  return (<Section title={tr('lateRev')} hint={tr('lateHint')} bodyClassName="p-4" action={<Badge className="tabular-nums">{nf(queue.length)}</Badge>}>
    <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
      <span className="text-[0.75rem] text-muted-foreground">{tr('catchCap')}</span>
      <Select value={String(cap)} onValueChange={v => { up(s => { s.cfg.catchCap = Math.min(200, Math.max(1, +v || DEFAULT_CATCH_CAP)) }); syncNow() }}>
        <SelectTrigger size="sm" aria-label={tr('catchCap')} className="h-8 w-16 rounded-[8px] border-border/60 bg-transparent px-2 text-[0.75rem] tabular-nums"><SelectValue /></SelectTrigger>
        <SelectContent position="popper">{capOptions.map(n => <SelectItem key={n} value={String(n)}>{nf(n)}</SelectItem>)}</SelectContent>
      </Select>
      <span className="ms-auto text-[0.75rem] tabular-nums text-muted-foreground">{tr('today')} {nf(done)}/{nf(cap)}</span>
    </div>
    <Bar value={cap ? Math.min(100, done / cap * 100) : 0} className="mt-2 h-1.5" />
    {!todayList.length ? (<p className="mt-3 text-[0.75rem] leading-relaxed text-muted-foreground">{tr('catchFull')}{rest ? ` · ${nf(rest)} ${tr('catchRest')}` : ''}</p>)
      : cur && (<div className="mt-3 rounded-[12px] bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] p-3">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <b className="min-w-0 flex-1 truncate text-[0.875rem]">{cur.item.title}</b>
          {!!bookName && <span className="shrink-0 text-[0.75rem] text-muted-foreground">{bookName}</span>}
          {fsrs && cur.item.fsrsState?.state === 3 && <Badge className="bg-destructive/10 text-destructive">{tr('relearn')}</Badge>}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.75rem] text-muted-foreground">
          {fsrs ? <span>{tr('ret')} {nf(Math.round((ret ?? 0) * 100))}{tr('pct')}</span> : <span>{tr('revStep')} {nf(step + 1)}</span>}
          <span>{tr('lateOn')} {fd(cur.due)}</span>
          <span className="tabular-nums text-destructive">{nf(cur.daysLate)} {tr('lateDays')}</span>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <GradeButtons item={cur.item} onGrade={g => gradeReview(cur.item.id, g)} />
          {todayList.length > 1 && <Button variant="outline" size="sm" className="h-8 px-3 text-[0.75rem]" onClick={() => setIdx(i => (i + 1) % todayList.length)}>{tr('catchNext')}</Button>}
        </div>
        {!!rest && <p className="mt-2 text-[0.75rem] text-muted-foreground">{nf(rest)} {tr('catchRest')}</p>}
      </div>)}
  </Section>)
}
// Reviews due today are on time, so they stay out of the backlog: no daily cap, just a short list
// with the four grade buttons. Today's page shows their count as its own line.
function DueToday() {
  const { S, tr, nf, gradeReview } = useApp()
  const d = today(), cfg = normCfg(S.cfg), fsrs = cfg.reviewMethod == 'fsrs'
  const list = todayQueue(S, d, S.cfg).map(r => r.item)
  if (!list.length) return (<Section title={tr('dueToday')} hint={tr('dueTodaySub')} bodyClassName="p-3">
    <p className="px-1 text-[0.8125rem] text-muted-foreground">{tr('noDueToday')}</p>
  </Section>)
  return (<Section title={tr('dueToday')} hint={tr('dueTodaySub')} bodyClassName="p-2.5" action={<Badge className="tabular-nums">{nf(list.length)}</Badge>}>
    <div className="space-y-0.5">{list.map(it => { const bookName = it.book ? ((S.books || []).find(b => b.id == it.book) || {}).title : ''
      const ret = fsrs ? retrievabilityOf(it, S.cfg) : null
      return (<div key={it.id} className="flex flex-wrap items-center gap-2 rounded-[10px] px-2 py-1.5 transition-colors hover:bg-accent/50">
        <div className="min-w-0 flex-1">
          <b className="block truncate text-[0.8125rem]">{it.title}</b>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-x-3 text-[0.75rem] text-muted-foreground">
            {fsrs
              ? <span>{tr('ret')} {nf(Math.round((ret ?? 0) * 100))}{tr('pct')}</span>
              : <span>{tr('revStep')} {nf(stepOf(it, cfg.ladder) + 1)}</span>}
            {fsrs && it.fsrsState?.state === 3 && <span className="font-medium text-destructive">{tr('relearn')}</span>}
            {!!bookName && <span className="min-w-0 truncate">{bookName}</span>}
          </div>
        </div>
        <GradeButtons item={it} onGrade={g => gradeReview(it.id, g)} />
      </div>) })}
    </div>
  </Section>)
}
export default function Reading({ tab: given, onTab, focus, clearFocus }) {
  const { S, up, tr, nf, syncNow, toggleStage, day, ask } = useApp()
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
  // Keep the quick-log dates on "today" after midnight unless the user picked
  // an explicit date of their own.
  const prevDay = useRef(day)
  useEffect(() => { if (prevDay.current === day) return
    const last = prevDay.current; prevDay.current = day
    setDate(d => d === last ? day : d); setUDate(d => d === last ? day : d) }, [day])
  useEffect(() => {
    if (!focus?.id) return
    if (focus.kind === 'book') { setTab('log'); setBookSel(focus.id); setSel(null); clearFocus?.(); return }
    if (focus.kind === 'item') {
      const it = S.items.find(i => i.id == focus.id)
      if (it) {
        setTab('log')
        if (it.book) { setBookSel(it.book); setSel(null); setOpenSec(it.id) }
        else { setBookSel(null); setSel(it.id) }
      }
    }
    clearFocus?.()
  }, [focus])
  const books = S.books || [], items = S.items, book = books.find(b => b.id == bookSel), it = items.find(i => i.id == sel)
  const fsrs = normCfg(S.cfg).reviewMethod == 'fsrs'
  const loose = items.filter(i => !i.book), sections = bookSel ? items.filter(i => i.book == bookSel) : [], days = it ? diff(today(), it.date) : 0
  // Kept exactly as before: an item with no book, so the quick flow and its test still work.
  const add = () => { if (!title.trim()) return; const id = uid(); up(s => { const when = date || today(); s.items.push({ id, title: title.trim(), date: when, ...newItemFields(when, s.cfg) }) }); syncNow(); setSel(id); setBookSel(null); setTitle('') }
  const addBook = () => { if (!bt.trim()) return; const id = uid(); up(s => { s.books = [...(s.books || []), { id, title: bt.trim(), author: au.trim(), created: today() }] }); syncNow(); setBookSel(id); setSel(null); setBt(''); setAu('') }
  const addSec = () => { if (!sec.trim() || !bookSel) return; const id = uid(); up(s => { const when = today(); s.items.push({ id, book: bookSel, title: sec.trim(), page: page ? +page || '' : '', date: when, min: 0, ...newItemFields(when, s.cfg) }) }); syncNow(); setSec(''); setPage(''); setOpenSec(id) }
  const [askDel, setAskDel] = useState(null)
  const [badMin, setBadMin] = useState(null)
  // Minutes must be a number of zero or more. A bad value is not saved and the field shows the old one.
  const saveMin = (it, e) => {
    const raw = e.target.value.trim(), n = Number(raw)
    if (raw === '' || !Number.isFinite(n) || n < 0) { e.target.value = String(it.min || 0); setBadMin(it.id); return }
    if (badMin == it.id) setBadMin(null)
    setItem(it.id, { min: n })
  }
  const del = id => { up(s => {
    s.items = s.items.filter(i => i.id != id)
    s.tasks = s.tasks.filter(t => t.item != id)
    s.reviewLog = (s.reviewLog || []).filter(l => l.itemId != id)
  }); setSel(null); setOpenSec(null) }
  const delBook = id => { up(s => {
    const gone = new Set((s.items || []).filter(i => i.book == id).map(i => i.id))
    s.books = (s.books || []).filter(b => b.id != id)
    s.items = (s.items || []).filter(i => i.book != id)
    s.tasks = (s.tasks || []).filter(t => !gone.has(t.item))
    s.reviewLog = (s.reviewLog || []).filter(l => !gone.has(l.itemId))
  }); setBookSel(null); setSel(null) }
  const confirmDel = () => { if (!askDel) return; if (askDel.kind == 'book') delBook(askDel.id); else del(askDel.id); setAskDel(null) }
  const setItem = (id, patch) => up(s => { const x = s.items.find(i => i.id == id); if (x) Object.assign(x, patch) })
  const ls = book ? leaves(book) : [], loggedOf = k => sections.find(i => i.unit == k)
  const upBook = (id, fn) => up(s => { const b = (s.books || []).find(x => x.id == id); if (b) fn(b) })
  // Rename or re-page one unit (or one of its parts) from the structure tab.
  const setLeaf = (l, patch) => upBook(book.id, b => { const u = (b.units || []).find(x => x.id == (l.part ? l.unit.id : l.key)); if (!u) return
    if (l.part) { const p = (u.parts || []).find(x => x.id == l.key); if (p) Object.assign(p, patch) } else Object.assign(u, patch) })
  const setUnit = (u, patch) => upBook(book.id, b => { const x = (b.units || []).find(y => y.id == u.id); if (x) Object.assign(x, patch) })
  const delLeaf = async l => { if (!await ask({ title: tr('delete'), body: tr('delNamed').replace('{name}', leafName(book, l, tr, nf)), ok: tr('delete') })) return
    upBook(book.id, b => { if (l.part) { const u = (b.units || []).find(x => x.id == l.unit.id); if (u) u.parts = (u.parts || []).filter(x => x.id != l.key) }
      else b.units = (b.units || []).filter(x => x.id != l.key) }) }
  // The full book form: how many units, how many pages each, and whether a unit holds several parts.
  const makeBook = () => { if (!bt.trim()) return; const id = uid()
    up(s => { s.books = [...(s.books || []), { id, title: bt.trim(), author: au.trim(), created: today(), label: lb,
      units: genUnits(+count || 0, +pages || 0, +parts || 0) }] })
    syncNow(); setBookSel(id); setSel(null); setBt(''); setAu(''); setCount(''); setPages(''); setParts('') }
  // Log one unit of the book, on the date it actually happened, so past readings can be tracked too.
  const logUnit = (key = uSel) => { const l = leafOf(book, key); if (!l) return
    const had = sections.find(i => i.unit == l.key); if (had) return setOpenSec(had.id)
    const id = uid()
    up(s => { const when = uDate || today(); s.items.push({ id, book: book.id, unit: l.key, title: leafName(book, l, tr, nf), page: l.pages || '', date: when, min: +uMin || 0, ...newItemFields(when, s.cfg) }) })
    syncNow(); setOpenSec(id); setUSel(''); setUMin('') }
  return (<div>
    <PageHeader title={tr('reading')} sub={tr('readSub')} />
    <Tabs value={tab} onValueChange={setTab}><TabsList className="mb-5 grid w-full grid-cols-2 sm:inline-flex sm:w-auto">
      {Object.entries(TABS).map(([v, k]) => <TabsTrigger key={v} value={v}>{tr(k)}</TabsTrigger>)}
    </TabsList></Tabs>
    <Swap key={tab} still={vt()} data-tab-panel>
    {tab == 'log' ? (<div className="space-y-4">
    <ReviewStats />
    <CatchUp />
    <DueToday />
    <Card className="flex flex-wrap items-center gap-2 p-2.5">
      <InputGroup className="h-11 min-w-56 flex-1 rounded-[12px] bg-input">
        <InputGroupInput data-new-input="" placeholder={tr('readPh')} value={title} onChange={e => setTitle(e.target.value)} onKeyDown={e => e.key == 'Enter' && add()} />
        <InputGroupAddon align="inline-end" className="pe-1.5"><InputGroupButton variant="default" className="h-8 rounded-[9px] px-3.5" onClick={add}><PlusIcon className="size-4" />{tr('track')}</InputGroupButton></InputGroupAddon>
      </InputGroup>
      <DatePicker className="w-full sm:w-52" placeholder={tr('pickDate')} locale={S.cfg.lang} max={toDate(today())} value={toDate(date)} onChange={dt => setDate(toISO(dt))} /></Card>
    <div className={cn('grid grid-cols-1 items-start gap-4', (books.length || items.length) > 0 && 'lg:grid-cols-[19rem_minmax(0,1fr)]')}>
      <div className="space-y-4">
        <Section title={tr('books')} action={<Badge>{nf(books.length)}</Badge>} bodyClassName="p-2.5">
          <div className="space-y-0.5">{books.map(b => { const st = bookStats(b, items, l => leafName(b, l, tr, nf))
            return (<button key={b.id} type="button" onClick={() => { setBookSel(b.id); setSel(null) }} aria-pressed={b.id == bookSel}
              className={cn('block w-full cursor-pointer rounded-[10px] px-2.5 py-2 text-start outline-none transition-colors hover:bg-accent/70 focus-visible:ring-[2px] focus-visible:ring-ring/40', b.id == bookSel && 'bg-accent')}>
              <span className="flex items-center justify-between gap-2"><span className="min-w-0 flex-1 truncate text-[0.8125rem] font-medium">{b.title}</span><span className="shrink-0 text-[0.75rem] tabular-nums text-muted-foreground">{nf(Math.round(st.pct * 100))}%</span></span>
              <span className="mt-1.5 flex items-center gap-2"><Bar value={st.pct * 100} className="flex-1" /><span className="shrink-0 text-[0.75rem] tabular-nums text-muted-foreground">{nf(st.read)}/{nf(st.total)}</span></span>
            </button>) })}</div>
          {!books.length && <p className="px-1.5 pb-2 pt-1 text-[0.75rem] leading-relaxed text-muted-foreground">{tr('noBooks')}</p>}
          <Divider className="my-2.5" />
          <div className="space-y-2">
            <Input value={bt} onChange={e => setBt(e.target.value)} onKeyDown={e => e.key == 'Enter' && addBook()} placeholder={tr('addBook')} aria-label={tr('addBook')} className="h-9 rounded-[10px] text-[0.8125rem]" />
            <div className="flex gap-2"><Input value={au} onChange={e => setAu(e.target.value)} onKeyDown={e => e.key == 'Enter' && addBook()} placeholder={tr('authorPh')} aria-label={tr('authorPh')} className="h-9 min-w-0 flex-1 rounded-[10px] text-[0.8125rem]" />
              <Button onClick={addBook} aria-label={tr('addBookAria')} className="h-9 shrink-0 px-3"><PlusIcon className="size-4" /></Button></div>
          </div>
        </Section>
        <Section title={tr('allReadings')} action={<Badge>{nf(loose.length)}</Badge>} bodyClassName="p-2.5">
          <div className="space-y-0.5">{loose.map(i => (<motion.div key={i.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <button type="button" onClick={() => { setSel(i.id); setBookSel(null) }} aria-pressed={i.id == sel}
              className={cn('block w-full cursor-pointer rounded-[10px] px-2.5 py-2 text-start outline-none transition-colors hover:bg-accent/70 focus-visible:ring-[2px] focus-visible:ring-ring/40', i.id == sel && 'bg-accent')}>
              <b className="mb-2 block truncate text-[0.8125rem]">{i.title}</b>
              {!fsrs && <Stages it={i} className="flex gap-1.5" bar="h-1 flex-1" />}
            </button></motion.div>))}
            {!loose.length && <p className="px-1.5 py-1 text-[0.75rem] text-muted-foreground">{tr('noRead')}</p>}
          </div>
        </Section>
      </div>
      <AnimatePresence mode="wait">
        {book ? (<motion.div key={book.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: .18 }}>
          <Section title={book.title} hint={book.author} bodyClassName="p-5 md:p-6"
            action={<Button variant="ghost" size="sm" className="shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setAskDel({ kind: 'book', id: book.id, title: book.title })}><TrashIcon className="size-4" />{tr('delete')}</Button>}>
          {(() => { const st = bookStats(book, items, l => leafName(book, l, tr, nf))
            return (<>
              <div className="grid grid-cols-3 gap-2">
                <Stat value={nf(Math.round(st.pct * 100)) + tr('pct')} label={tr('readPct')} />
                <Stat value={nf(Math.round(st.revPct * 100)) + tr('pct')} label={tr('revPct')} />
                <Stat value={nf(st.min)} label={tr('timeSpent')} />
              </div>
              <Bar value={st.pct * 100} className="mt-3 h-1.5" />
              {!!st.low.length && <p className="mt-3 text-[0.75rem] leading-relaxed text-muted-foreground">{tr('lagging')}: {st.low.slice(0, 4).map(x => x.title).join(' · ')}</p>}
              {!!ls.length && (<div className="mt-4 rounded-[12px] bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] p-3">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <b className="text-[0.875rem] tabular-nums">{nf(st.read)} / {nf(st.total)}</b>
                  <span className="text-[0.75rem] text-muted-foreground">{tr('remaining')} {nf(Math.max(0, st.total - st.read))} · {tr(labelKey(book))}</span>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <UnitSelect book={book} value={uSel} onChange={setUSel} className="min-w-0 flex-1 basis-44" />
                  <DatePicker className="w-48 shrink-0" locale={S.cfg.lang} max={toDate(today())} value={toDate(uDate)} onChange={dt => setUDate(toISO(dt))} />
                  <Input value={uMin} onChange={e => setUMin(onlyDigits(e.target.value))} placeholder={tr('minutes')} aria-label={tr('minutes')} inputMode="numeric" className="h-8 w-20 shrink-0 rounded-[8px] px-2 text-[0.75rem] tabular-nums" />
                  <Button onClick={() => logUnit()} disabled={!uSel} className="h-8 shrink-0 px-3 text-[0.75rem]">{tr('logReading')}</Button>
                </div>
              </div>)}
              <div className="mt-5 space-y-1">
                {!ls.length && (<>
                {!ls.length && <div className="flex flex-wrap gap-2">
                  <Input value={sec} onChange={e => setSec(e.target.value)} onKeyDown={e => e.key == 'Enter' && addSec()} placeholder={tr('sectionPh')} aria-label={tr('sectionPh')} className="h-10 min-w-40 flex-1 rounded-[10px] text-[0.8125rem]" />
                  <Input value={page} onChange={e => setPage(onlyDigits(e.target.value))} onKeyDown={e => e.key == 'Enter' && addSec()} placeholder={tr('page')} aria-label={tr('page')} inputMode="numeric" className="h-10 w-20 rounded-[10px] text-[0.8125rem]" />
                  <Button onClick={addSec} className="h-10 shrink-0 px-3.5"><PlusIcon className="size-4" /><span className="hidden sm:inline">{tr('add')}</span></Button>
                </div>}
                {!!sections.length && <p className="eyebrow pb-1">{tr('structure')}</p>}
                <div>{sections.map((i, idx) => { const on = openSec == i.id
                  return (<div key={i.id}>
                    {!!idx && <Divider />}
                    <div className={cn('rounded-[10px] transition-colors', on && 'bg-[color-mix(in_srgb,var(--foreground)_3%,transparent)]')}>
                    <div className="flex flex-wrap items-center gap-2 px-2 py-2.5">
                      <button type="button" onClick={() => setOpenSec(on ? null : i.id)} aria-expanded={on} className="flex min-w-0 flex-1 basis-56 cursor-pointer items-center gap-2 rounded-[6px] text-start outline-none focus-visible:ring-[2px] focus-visible:ring-ring/40">
                        <span className="min-w-0 flex-1 truncate text-[0.8125rem]">{i.title}</span>
                        {!!i.page && <span className="shrink-0 text-[0.75rem] tabular-nums text-muted-foreground">{tr('page')} {nf(i.page)}</span>}
                        <span className="shrink-0 text-[0.75rem] tabular-nums text-muted-foreground">{nf(i.min || 0)} {tr('minutes')}</span>
                      </button>
                      {!fsrs && <Stages it={i} className="flex shrink-0 gap-1" bar="h-1.5 w-4" />}
                      <Button variant="outline" size="xs" onClick={() => setItem(i.id, { min: (i.min || 0) + 15 })} className="shrink-0 rounded-full px-2 font-semibold tabular-nums text-muted-foreground">{tr('add15')}</Button>
                      <Button variant="ghost" size="icon-xs" onClick={() => setAskDel({ kind: 'item', id: i.id, title: i.title })} aria-label={tr('delete')} className="shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><TrashIcon className="size-3.5" /></Button>
                    </div>
                    {on && <div className="border-t border-border/60 p-3">
                      {fsrs ? <FsrsInfo it={i} /> : <><Curve it={i} /><Marks it={i} onToggle={j => toggleStage(i.id, j)} /></>}
                      <div className="mt-3 flex items-center gap-2"><span className="text-[0.75rem] text-muted-foreground">{tr('timeSpent')}</span>
                        <Input type="number" min="0" defaultValue={i.min || 0} onBlur={e => saveMin(i, e)} key={i.id + ':' + (i.min || 0)} aria-label={tr('timeSpent')} className="h-8 w-20 rounded-[8px] px-2 text-[0.75rem] tabular-nums" />
                        <span className="text-[0.75rem] text-muted-foreground">{tr('minutes')}</span>
                        {badMin == i.id && <span role="status" className="text-[0.6875rem] leading-snug text-destructive">{tr('badField')}</span>}</div>
                    </div>}
                    </div>
                  </div>) })}
                  {!sections.length && <p className="px-2 py-1 text-[0.75rem] text-muted-foreground">{tr('noSections')}</p>}
                </div>
                </>)}
                {!!ls.length && <BookTable book={book} itemOf={l => loggedOf(l.key)} orphans={sections.filter(i => !ls.some(l => l.key == i.unit))} openSec={openSec} setOpenSec={setOpenSec} onLogLeaf={logUnit} onSetItem={setItem} onDel={id => setAskDel({ kind: 'item', id, title: (items.find(x => x.id == id) || {}).title || '' })} />}
              </div></>) })()}
          </Section></motion.div>)
        : it ? (<motion.div key={it.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: .18 }}>
          <Section title={it.title} bodyClassName="p-5 md:p-6"
            action={<Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setAskDel({ kind: 'item', id: it.id, title: it.title })}><TrashIcon className="size-4" />{tr('delete')}</Button>}>
          <div className="grid grid-cols-3 gap-2">
            {fsrs ? (<>
              <Stat value={nf(Math.round((retrievabilityOf(it, S.cfg) ?? 0) * 100)) + tr('pct')} label={tr('ret')} />
              <Stat value={nf(it.reps || 0)} label={tr('revDone')} />
              <Stat value={nf(days)} label={tr('since')} hint={tr('day')} />
            </>) : (<>
              <Stat value={nf(Math.round(R(normLadder(S.cfg.ladder).slice(0, stepOf(it, S.cfg.ladder)), days) * 100)) + tr('pct')} label={tr('ret')} />
              <Stat value={nf(stepOf(it, S.cfg.ladder)) + '/' + nf(normLadder(S.cfg.ladder).length)} label={tr('revDone')} />
              <Stat value={nf(days)} label={tr('since')} hint={tr('day')} />
            </>)}
          </div>
          {fsrs ? <div className="mt-3"><FsrsInfo it={it} /></div> : <><Curve it={it} /><Marks it={it} onToggle={j => toggleStage(it.id, j)} /></>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-[0.75rem] text-muted-foreground">{tr('timeSpent')}</span>
            <Input type="number" min="0" defaultValue={it.min || 0} onBlur={e => saveMin(it, e)}
              key={it.id + ':' + (it.min || 0)} aria-label={tr('timeSpent')} className="h-8 w-20 rounded-[8px] px-2 text-[0.75rem] tabular-nums" />
            <span className="text-[0.75rem] text-muted-foreground">{tr('minutes')}</span>
            <Button variant="outline" size="xs" onClick={() => setItem(it.id, { min: (it.min || 0) + 15 })} className="rounded-full px-2 font-semibold tabular-nums text-muted-foreground">{tr('add15')}</Button>
            {badMin == it.id && <span role="status" className="text-[0.6875rem] leading-snug text-destructive">{tr('badField')}</span>}
          </div>
          </Section></motion.div>)
        : (<motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><Card className="p-4"><Empty className="p-2 md:p-4"><EmptyHeader><EmptyMedia variant="icon"><BookOpenIcon className="size-5" /></EmptyMedia><EmptyDescription>{tr('pickBook')}</EmptyDescription></EmptyHeader></Empty></Card></motion.div>)}
      </AnimatePresence>
    </div>
    </div>) : (<div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <Section title={tr('newBook')} bodyClassName="p-4">
        <div className="space-y-2">
          <Input value={bt} onChange={e => setBt(e.target.value)} onKeyDown={e => e.key == 'Enter' && makeBook()} placeholder={tr('addBook')} aria-label={tr('addBook')} className="h-9 rounded-[10px] text-[0.8125rem]" />
          <Input value={au} onChange={e => setAu(e.target.value)} onKeyDown={e => e.key == 'Enter' && makeBook()} placeholder={tr('authorPh')} aria-label={tr('authorPh')} className="h-9 rounded-[10px] text-[0.8125rem]" />
          <div className="grid grid-cols-2 gap-2">
            <Select value={lb} onValueChange={setLb}>
              <SelectTrigger aria-label={tr('label')} className="h-9 w-full rounded-[10px] border-border/70 bg-input text-[0.8125rem]"><SelectValue /></SelectTrigger>
              <SelectContent position="popper">{BOOK_LABELS.map(v => <SelectItem key={v} value={v}>{tr(labelKey({ label: v }))}</SelectItem>)}</SelectContent>
            </Select>
            <Input value={count} onChange={e => setCount(onlyDigits(e.target.value))} placeholder={tr('unitCount')} aria-label={tr('unitCount')} inputMode="numeric" className="h-9 rounded-[10px] text-[0.8125rem] tabular-nums" />
            <Input value={pages} onChange={e => setPages(onlyDigits(e.target.value))} placeholder={tr('unitPages')} aria-label={tr('unitPages')} inputMode="numeric" className="h-9 rounded-[10px] text-[0.8125rem] tabular-nums" />
            <Input value={parts} onChange={e => setParts(onlyDigits(e.target.value))} placeholder={tr('partsPer')} aria-label={tr('partsPer')} inputMode="numeric" className="h-9 rounded-[10px] text-[0.8125rem] tabular-nums" />
          </div>
          <p className="text-[0.75rem] leading-relaxed text-muted-foreground">{tr('compositeHint')}</p>
          <Button onClick={makeBook} disabled={!bt.trim()} className="h-9 w-full">{tr('build')}</Button>
        </div>
      </Section>
      <Section title={tr('structure')} bodyClassName="p-4"
        action={<Select value={book ? book.id : ''} onValueChange={v => { setBookSel(v || null); setSel(null) }}>
          <SelectTrigger size="sm" aria-label={tr('studyBook')} className="h-8 max-w-56 rounded-[8px] border-border/60 bg-transparent px-2 text-[0.75rem]"><SelectValue placeholder={tr('studyBook')} /></SelectTrigger>
          <SelectContent position="popper" className="min-w-44">{books.map(b => <SelectItem key={b.id} value={b.id}>{b.title}</SelectItem>)}</SelectContent>
        </Select>}>
        {!book ? <p className="py-1 text-[0.8125rem] text-muted-foreground">{tr('pickBook')}</p> : (<>
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="tabular-nums">{nf(bookStats(book, items).read)} / {nf(ls.length)}</Badge>
            <span className="text-[0.75rem] text-muted-foreground">{tr(labelKey(book))}</span>
            <Button variant="outline" size="sm" className="h-8 text-[0.75rem]" onClick={() => upBook(book.id, b => { b.units = [...(b.units || []), ...genUnits(1, +pages || 0, 0, (b.units || []).length + 1)] })}><PlusIcon className="size-3.5" />{tr('addUnit')}</Button>
            <Button variant="ghost" size="sm" className="ms-auto h-8 text-[0.75rem] text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setAskDel({ kind: 'book', id: book.id, title: book.title })}><TrashIcon className="size-3.5" />{tr('delete')}</Button>
          </div>
          {(book.units || []).some(u => (u.parts || []).length) && (
            <div className="mt-3 space-y-1.5 rounded-[10px] bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] p-2">
              <p className="px-1 text-[0.6875rem] font-medium text-muted-foreground">{tr('unitWord')}</p>
              {(book.units || []).filter(u => (u.parts || []).length).map(u => (
                <div key={u.id} className="flex items-center gap-1.5">
                  <span className="w-7 shrink-0 text-center text-[0.6875rem] tabular-nums text-muted-foreground">{nf(u.no)}</span>
                  <Input value={u.title || ''} onChange={e => setUnit(u, { title: e.target.value })}
                    placeholder={`${tr('unitWord')} ${nf(u.no)}`} aria-label={`${tr('unitWord')} ${nf(u.no)}`}
                    className="h-8 min-w-0 flex-1 rounded-[8px] border-border/60 bg-transparent px-2 text-[0.75rem]" />
                  <Input value={u.pages || ''} onChange={e => setUnit(u, { pages: +onlyDigits(e.target.value) || 0 })}
                    placeholder={tr('unitPages')} aria-label={`${tr('unitPages')} ${nf(u.no)}`} inputMode="numeric"
                    className="h-8 w-16 rounded-[8px] border-border/60 bg-transparent px-2 text-[0.75rem] tabular-nums" />
                </div>))}
            </div>)}
          <div className="mt-3 max-h-[30rem] overflow-auto">{ls.map((l, idx) => { const i = loggedOf(l.key)
            return (<div key={l.key}>
              {!!idx && <Divider />}
              <div className={cn('flex flex-wrap items-center gap-1.5 px-1 py-1.5', i && 'text-success')}>
                {l.part && <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[0.6875rem] tabular-nums text-muted-foreground">{nf(l.unit.no)}.{nf(l.no)}</span>}
                <span className="w-7 shrink-0 text-[0.75rem] tabular-nums text-muted-foreground">{nf(l.no)}</span>
                <Input value={(l.part || l.unit).title || ''} onChange={e => setLeaf(l, { title: e.target.value })} placeholder={leafName(book, l, tr, nf)} aria-label={leafName(book, l, tr, nf)} className="h-8 min-w-28 flex-1 rounded-[8px] border-border/60 bg-transparent px-2 text-[0.75rem]" />
                <Input value={(l.part || l.unit).pages || ''} onChange={e => setLeaf(l, { pages: +onlyDigits(e.target.value) || 0 })} placeholder={tr('page')} aria-label={tr('unitPages')} inputMode="numeric" className="h-8 w-16 rounded-[8px] border-border/60 bg-transparent px-2 text-[0.75rem] tabular-nums" />
                <Button type="button" variant="ghost" size="icon-xs" onClick={() => delLeaf(l)} aria-label={tr('delete')} className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><TrashIcon className="size-3.5" /></Button>
              </div>
            </div>) })}
            {!ls.length && <p className="py-2 text-[0.8125rem] text-muted-foreground">{tr('noStructure')}</p>}
          </div>
        </>)}
      </Section>
    </div>)}
    </Swap>
    <Modal open={!!askDel} onOpenChange={o => !o && setAskDel(null)}
      title={tr(askDel?.kind == 'book' ? 'delBookTitle' : 'delItemTitle')}
      description={tr(askDel?.kind == 'book' ? 'delBookSub' : 'delItemSub').replace('{name}', askDel?.title || '')}>
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" size="sm" onClick={() => setAskDel(null)} className="px-4">{tr('cancel')}</Button>
        <Button variant="destructive" size="sm" onClick={confirmDel} className="px-4">{tr('deleteBtn')}</Button>
      </div>
    </Modal>
  </div>)
}
