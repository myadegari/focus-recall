// A period key names the calendar period it belongs to. Weeks start on Saturday;
// months and years follow the Persian calendar used everywhere else in the app.
//   'w:2026-12-05'  Saturday start
//   'jm:1405-09'    Jalali month
//   'jy:1405'       Jalali year
// Storage stays date strings (YYYY-MM-DD) for tasks; only these bucket keys are
// calendar-specific. Older 'm:' and 'y:' keys are migrated in migrateGoalKeys.
import { toJalali, toGregorian, jalaliMonthLength } from './jalali'
const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
const dateOf = s => new Date(s + 'T00:00')
const addDays = (s, n) => { const d = dateOf(s); d.setDate(d.getDate() + n); return iso(d) }
const pad = n => String(n).padStart(2, '0')
const jOf = s => toJalali(dateOf(s))
export const monthKey = s => { const j = jOf(s); return `jm:${j.jy}-${pad(j.jm)}` }
export const yearKey = s => `jy:${jOf(s).jy}`

export const PERIODS = ['week', 'month', 'year']
export const periodKind = k => !k ? '' : k.startsWith('w:') ? 'week'
  : k.startsWith('jm:') || k[0] == 'm' ? 'month'
  : k.startsWith('jy:') || k[0] == 'y' ? 'year' : ''
export const weekStart = d => addDays(d, -((dateOf(d).getDay() + 1) % 7))
export const periodOf = (kind, d) => kind == 'week' ? 'w:' + weekStart(d) : kind == 'month' ? monthKey(d) : yearKey(d)
export const prevPeriod = k => {
  if (k[0] == 'w') return 'w:' + addDays(k.slice(2), -7)
  if (k.startsWith('jm:')) { const y = +k.slice(3, 7), m = +k.slice(8, 10)
    return m == 1 ? `jm:${y - 1}-12` : `jm:${y}-${pad(m - 1)}` }
  if (k.startsWith('jy:')) return 'jy:' + (+k.slice(3) - 1)
  // Already-migrated data never reaches these branches; keeping them makes old
  // localStorage values readable while the migration runs.
  if (k[0] == 'm') { const y = +k.slice(2, 6), m = +k.slice(7, 9)
    return 'm:' + (m == 1 ? y - 1 : y) + '-' + pad(m == 1 ? 12 : m - 1) }
  return 'y:' + (+k.slice(2) - 1) }
export const pastPeriods = (kind, n, from) => { const out = []; let k = prevPeriod(periodOf(kind, from))
  for (let i = 0; i < n; i++) { out.push(k); k = prevPeriod(k) } return out }
// A week belongs to the Jalali month its Saturday starts in; a month belongs to
// its Jalali year.
export const parentOf = k => !k ? '' : k[0] == 'w' ? monthKey(k.slice(2))
  : k.startsWith('jm:') ? 'jy:' + k.slice(3, 7)
  : k.startsWith('jy:') ? ''
  : k[0] == 'm' ? 'y:' + k.slice(2, 6) : ''
const enRange = (a, b) => {
  const f = (d, y) => d.toLocaleDateString('en-US', y ? { month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' })
  return `${f(a)} – ${f(b, true)}`
}
export const periodLabel = (k, fa) => { if (!k) return ''
  const loc = fa ? 'fa-IR-u-ca-persian' : 'en-US', v = k.slice(2)
  if (k[0] == 'w') return dateOf(v).toLocaleDateString(loc, { month: 'short', day: 'numeric' })
  if (k.startsWith('jm:')) { const jy = +k.slice(3, 7), jm = +k.slice(8, 10)
    const start = toGregorian(jy, jm, 1), end = toGregorian(jy, jm, jalaliMonthLength(jy, jm))
    return fa ? start.toLocaleDateString('fa-IR-u-ca-persian', { month: 'long', year: 'numeric' }) : enRange(start, end) }
  if (k.startsWith('jy:')) { const jy = +k.slice(3)
    const start = toGregorian(jy, 1, 1), end = toGregorian(jy, 12, jalaliMonthLength(jy, 12))
    return fa ? start.toLocaleDateString('fa-IR-u-ca-persian', { year: 'numeric' }) : enRange(start, end) }
  if (k[0] == 'm') return dateOf(v + '-01').toLocaleDateString(loc, { month: 'long', year: 'numeric' })
  return dateOf(v + '-01-01').toLocaleDateString(loc, { year: 'numeric' }) }
// The goals of one period, guarded, since a period may never have been opened.
export const itemsOf = (goals, k) => goals?.[k]?.items || []
export const VERDICTS = ['hit', 'part', 'miss']
// Convert stored Gregorian month/year buckets from earlier versions to the
// Jalali keys above. The label the user saw for an old bucket was the Persian
// month containing its first day, so that is the bucket the goals move to.
export function migrateGoalKeys(goals) {
  const src = goals && typeof goals == 'object' && !Array.isArray(goals) ? goals : {}
  const out = {}
  const merge = (a, b) => {
    if (!a) return b
    if (!b) return a
    const items = [...(a.items || [])]
    for (const it of b.items || []) if (!items.some(x => x.id == it.id || (x.text && x.text == it.text))) items.push(it)
    return { ...b, ...a, items,
      review: a.review || b.review || '', verdict: a.verdict || b.verdict || '', reviewedAt: a.reviewedAt || b.reviewedAt || '' }
  }
  for (const [k, g] of Object.entries(src)) {
    if (!g || typeof g != 'object' || Array.isArray(g)) continue
    let nk = k
    let first = ''
    if (k.startsWith('m:')) { const y = +k.slice(2, 6), m = +k.slice(7, 9); if (y > 0 && m > 0) first = `${y}-${pad(m)}-01` }
    else if (k.startsWith('y:')) { const y = +k.slice(2); if (y > 0) first = `${y}-01-01` }
    if (first) {
      try { nk = k[0] == 'm' ? monthKey(first) : yearKey(first) } catch { nk = k }
    }
    out[nk] = merge(out[nk], { ...g, items: Array.isArray(g.items) ? g.items : [] })
  }
  return out
}
