// A period key is dated by its start: 'w:2026-12-05', 'm:2026-12', 'y:2026'.
// Both the current and the previous period can be named from it, so no date library is needed.
import { addDays } from '../store'

export const PERIODS = ['week', 'month', 'year']
export const weekStart = d => addDays(d, -((new Date(d + 'T00:00').getDay() + 1) % 7))
export const periodOf = (kind, d) => kind == 'week' ? 'w:' + weekStart(d) : kind == 'month' ? 'm:' + d.slice(0, 7) : 'y:' + d.slice(0, 4)
export const prevPeriod = k => { const v = k.slice(2)
  if (k[0] == 'w') return 'w:' + addDays(v, -7)
  if (k[0] == 'm') { const y = +v.slice(0, 4), m = +v.slice(5, 7)
    return 'm:' + (m == 1 ? y - 1 : y) + '-' + String(m == 1 ? 12 : m - 1).padStart(2, '0') }
  return 'y:' + (+v - 1) }
export const pastPeriods = (kind, n, from) => { const out = []; let k = prevPeriod(periodOf(kind, from))
  for (let i = 0; i < n; i++) { out.push(k); k = prevPeriod(k) } return out }
// Where a goal points: a week belongs to the month it starts in, a month to its year, a year to nothing above.
export const parentOf = k => !k ? '' : k[0] == 'w' ? 'm:' + k.slice(2, 9) : k[0] == 'm' ? 'y:' + k.slice(2, 6) : ''
export const periodLabel = (k, fa) => { if (!k) return ''; const loc = fa ? 'fa-IR-u-ca-persian' : 'en-US', v = k.slice(2)
  if (k[0] == 'w') return new Date(v + 'T00:00').toLocaleDateString(loc, { month: 'short', day: 'numeric' })
  if (k[0] == 'm') return new Date(v + '-01T00:00').toLocaleDateString(loc, { month: 'long', year: 'numeric' })
  return new Date(v + '-01-01T00:00').toLocaleDateString(loc, { year: 'numeric' }) }
// The goals of one period, guarded, since a period may never have been opened.
export const itemsOf = (goals, k) => goals?.[k]?.items || []
export const VERDICTS = ['hit', 'part', 'miss']
