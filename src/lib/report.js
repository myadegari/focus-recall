// The two reports the views share: what a book gave us, and how focus minutes were spent.
import { addDays, QC } from '../store'
import { leaves } from './books'
import { hasReviews } from './scheduler'

export const bookItems = (items, id) => items.filter(i => i.book == id)
// A section counts as read the moment its reading is logged; the review curve starts afterwards,
// so none of the six review marks is the same thing as having read it.
export const sectionRead = i => !!i
export const sectionRev = i => !!i && hasReviews(i)

// Units read, units reviewed, and the minutes actually put into the book. The denominator is the
// whole structure of the book (145 units), not only the ones logged so far — otherwise the first
// reading would show 100% of a book nobody has finished.
export function bookStats(book, items, fmt) {
  const list = bookItems(items, book.id), ls = leaves(book)
  const by = new Map(list.map(i => [i.unit || i.id, i]))
  const total = ls.length || list.length, n = total || 1
  const at = l => by.get(l.key)
  const hit = test => ls.length ? ls.filter(l => test(at(l))).length : list.filter(test).length
  const read = hit(sectionRead), rev = hit(sectionRev)
  const min = list.reduce((a, i) => a + (+i.min || 0), 0)
  const named = l => ({ ...l, title: fmt ? fmt(l) : (l.title || String(l.no)) })
  return { list, read, rev, min, total, pct: read / n, revPct: rev / n,
    unread: (ls.length ? ls.filter(l => !sectionRead(at(l))) : []).map(named),
    low: (ls.length ? ls.filter(l => sectionRead(at(l)) && !sectionRev(at(l))) : list.filter(i => !sectionRev(i))).map(named) }
}

// Daily focus minutes split by task. A task that was deleted, or a minute logged without one,
// falls into the neutral "other" slice so the day's total still adds up.
export function focusByDay(log, tasks, days, today) {
  const days_ = []
  for (let i = days - 1; i >= 0; i--) days_.push(addDays(today, -i))
  const alive = new Set(tasks.map(t => t.id))
  const seen = new Map()
  for (const l of log) { if (!l?.d) continue
    const key = alive.has(l.task) ? l.task : '', k = l.d + '|' + key
    seen.set(k, (seen.get(k) || 0) + (+l.min || 0)) }
  const keys = [...alive].filter(id => seen.size && days_.some(d => seen.get(d + '|' + id)))
    .map(id => { const t = tasks.find(x => x.id == id); return { id, label: t?.title || '', q: t?.q || '', color: QC[t?.q] || 'var(--muted-foreground)' } })
  const hasOther = days_.some(d => (seen.get(d + '|') || 0) > 0)
  if (hasOther) keys.push({ id: '', label: '', q: '', color: 'var(--muted-foreground)' })
  const rows = days_.map(d => { const parts = keys.map(k => ({ ...k, min: seen.get(d + '|' + k.id) || 0 })).filter(p => p.min)
    return { d, total: parts.reduce((a, p) => a + p.min, 0), parts } })
  return { rows, keys, max: Math.max(1, ...rows.map(r => r.total)) }
}
