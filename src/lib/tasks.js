// A tasks surface after Box (pixeler/Box): one moving window (today, week, month, year, all)
// instead of one page per period. Everything here is pure, so the window maths stay testable.
import { addDays } from '../store'
import { weekStart } from './periods'

export const KINDS = ['today', 'week', 'month', 'year', 'all']

const isoDate = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
// The last day of a month: day 0 of the next one.
const lastOfMonth = day => { const [y, m] = day.slice(0, 7).split('-').map(Number); return isoDate(new Date(y, m, 0)) }

// The first and last day the window covers. `all` spans every date.
export function windowOf(kind, day) {
  if (kind == 'today') return [day, day]
  if (kind == 'week') { const s = weekStart(day); return [s, addDays(s, 6)] }
  if (kind == 'month') return [day.slice(0, 7) + '-01', lastOfMonth(day)]
  if (kind == 'year') return [day.slice(0, 4) + '-01-01', day.slice(0, 4) + '-12-31']
  return ['0000-01-01', '9999-12-31']
}

// Move the window by one step in its own unit.
export function shiftPeriod(kind, day, n) {
  if (kind == 'today') return addDays(day, n)
  if (kind == 'week') return addDays(day, 7 * n)
  if (kind == 'month') { const [y, m] = day.slice(0, 7).split('-').map(Number); return isoDate(new Date(y, m - 1 + n, 1)) }
  if (kind == 'year') return (+day.slice(0, 4) + n) + day.slice(4)
  return day
}

// The day a task belongs to: its due date, or the day it was finished. A task with no date
// stays visible while it is open, like an inbox item, so it never falls out of every period.
export const dateOf = t => t.due || t.doneAt || ''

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
  if (kind == 'month') return d(a).toLocaleDateString(loc, { month: 'long', year: 'numeric' })
  return d(a).toLocaleDateString(loc, { year: 'numeric' })
}
