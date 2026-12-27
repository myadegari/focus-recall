// A tasks surface after Box (pixeler/Box): one moving window (today, week, month, year, all)
// instead of one page per period. Everything here is pure, so the window maths stay testable.
import { addDays } from '../store'
import { weekStart, monthKey, yearKey, periodLabel } from './periods'
import { toJalali, toGregorian, jalaliMonthLength } from './jalali'
import { normText } from './features'
import { createdOf } from './taskdetail'

export const KINDS = ['today', 'week', 'month', 'year', 'all']

const isoDate = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
const jOf = day => toJalali(new Date(day + 'T00:00'))

// The first and last day the window covers. `all` spans every date.
export function windowOf(kind, day) {
  if (kind == 'today') return [day, day]
  if (kind == 'week') { const s = weekStart(day); return [s, addDays(s, 6)] }
  if (kind == 'month') { const { jy, jm } = jOf(day)
    return [isoDate(toGregorian(jy, jm, 1)), isoDate(toGregorian(jy, jm, jalaliMonthLength(jy, jm)))] }
  if (kind == 'year') { const jy = jOf(day).jy
    return [isoDate(toGregorian(jy, 1, 1)), isoDate(toGregorian(jy, 12, jalaliMonthLength(jy, 12)))] }
  return ['0000-01-01', '9999-12-31']
}

// Move the window by one step in its own unit.
export function shiftPeriod(kind, day, n) {
  if (kind == 'today') return addDays(day, n)
  if (kind == 'week') return addDays(day, 7 * n)
  if (kind == 'month') { const { jy, jm } = jOf(day); const total = jy * 12 + (jm - 1) + n
    return isoDate(toGregorian(Math.floor(total / 12), total % 12 + 1, 1)) }
  if (kind == 'year') return isoDate(toGregorian(jOf(day).jy + n, 1, 1))
  return day
}

// The day a task belongs to: its due date, or the day it was finished. A task with no date
// stays visible while it is open, like an inbox item, so it never falls out of every period.
export const dateOf = t => t.due || t.doneAt || ''

// Overdue in days (Box row: a task more than a week late gets the stronger warning).
export const overdueDays = (t, todayStr, statusOf) => {
  if (!t || !t.due || statusOf(t) == 'done') return 0
  const n = Math.round((new Date(todayStr + 'T00:00') - new Date(t.due + 'T00:00')) / 864e5)
  return n > 0 ? n : 0
}

export function inWindow(t, kind, day) {
  const [a, b] = windowOf(kind, day)
  const d = dateOf(t)
  if (!d) return !t.done
  return d >= a && d <= b
}

export const tasksInWindow = (tasks, kind, day) => (tasks || []).filter(t => inWindow(t, kind, day))

// The list view groups its rows by day, oldest first, undated rows last.
export function groupByDay(list) {
  const map = new Map()
  for (const t of list) { const k = dateOf(t); if (!map.has(k)) map.set(k, []); map.get(k).push(t) }
  return [...map.entries()].map(([day, items]) => ({ day, items }))
    .sort((x, y) => !x.day ? 1 : !y.day ? -1 : x.day < y.day ? -1 : 1)
}

// The period title in the middle of the header, in the app's own calendar.
export function windowTitle(kind, day, fa, allLabel) {
  if (kind == 'all') return allLabel
  const loc = fa ? 'fa-IR-u-ca-persian' : 'en-US', d = s => new Date(s + 'T00:00')
  const [a, b] = windowOf(kind, day)
  if (kind == 'today') return d(a).toLocaleDateString(loc, { weekday: 'long', month: 'short', day: 'numeric' })
  if (kind == 'week') return d(a).toLocaleDateString(loc, { month: 'short', day: 'numeric' }) + ' – ' + d(b).toLocaleDateString(loc, { month: 'short', day: 'numeric' })
  if (kind == 'month') return periodLabel(monthKey(day), fa)
  return periodLabel(yearKey(day), fa)
}

// ---- Box (pixeler/Box TodoView) after-this shape: status filter, search, sort ----
// The window above decides which period is on screen; these decide what inside it shows.

export const FILTERS = ['all', 'open', 'overdue', 'done']
export const SORTS = ['due', 'priority', 'title', 'newest']
const QORD = { do: 0, plan: 1, delegate: 2, drop: 3 }

// `todayStr` anchors overdue: an open task whose date has passed, undated tasks never count.
export function filterTasks(list, filter, todayStr) {
  const all = list || []
  if (filter == 'open') return all.filter(x => x.status != 'done' && !x.done)
  if (filter == 'done') return all.filter(x => x.status == 'done' || x.done)
  if (filter == 'overdue') return all.filter(x => x.status != 'done' && !x.done && x.due && x.due < todayStr)
  return all
}

// Persian/Arabic spellings must match, so the search normalizes like the app-wide one.
export function searchTasks(list, q, titleOf) {
  const needle = normText(q)
  if (!needle) return list || []
  return (list || []).filter(x => normText(titleOf ? titleOf(x) : x.title).includes(needle))
}

const byPriority = (a, b) => (QORD[a.q] ?? 9) - (QORD[b.q] ?? 9)
const byDue = (a, b) => ((a.due || '9') > (b.due || '9') ? 1 : (a.due || '9') < (b.due || '9') ? -1 : 0)
// Box puts pinned tasks first, so a pinned task stays on top of its day.
const byPin = (a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0)
// Newest first by creation day; two tasks made the same day keep array order (last pushed is newest).
const byNewest = (list) => { const idx = new Map(list.map((x, i) => [x.id, i]));
  return (a, b) => { const ca = createdOf(a), cb = createdOf(b)
    if (ca && cb && ca != cb) return ca < cb ? 1 : -1
    return (idx.get(b.id) ?? 0) - (idx.get(a.id) ?? 0) } }

// Copy, then order. 'newest' leans on insertion order reversed (tasks are appended, no created_at here).
export function sortTasks(list, sort, titleOf) {
  const out = [...(list || [])]
  const ttl = x => (titleOf ? titleOf(x) : x.title) || ''
  if (sort == 'priority') out.sort((a, b) => byPriority(a, b) || byDue(a, b))
  else if (sort == 'title') out.sort((a, b) => ttl(a).localeCompare(ttl(b), 'fa') || byDue(a, b))
  else if (sort == 'newest') out.sort((a, b) => byPin(a, b) || byNewest(list || [])(a, b))
  else out.sort((a, b) => byPin(a, b) || byDue(a, b) || byPriority(a, b))
  return out
}

// Counts for the header line: open, overdue, done (after the window, before filter/search).
export function taskCounts(list, todayStr) {
  const all = list || []
  const done = all.filter(x => x.status == 'done' || x.done).length
  const overdue = all.filter(x => x.status != 'done' && !x.done && x.due && x.due < todayStr).length
  return { total: all.length, open: all.length - done, done, overdue }
}

// The period heading pair (Box periodHeading): title in the middle, one quiet line under it.
export function periodHeading(kind, day, fa, openCount, openLabel) {
  if (kind == 'all') return { title: null, subtitle: `${openCount} ${openLabel}` }
  return { title: windowTitle(kind, day, fa, ''), subtitle: null }
}
