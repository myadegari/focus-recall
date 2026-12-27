// Pure helpers for the newer features: reviews due, the weekly review, search, and Anki fronts.
// Kept free of React so the tests can check the numbers directly.
import { addDays, today } from '../store'
import { periodOf, prevPeriod, itemsOf, periodLabel } from './periods'
import { dueReviewItems } from './scheduler'
import { fieldsOf, noteTypeOf } from '../flashcards/store/model.js'
import { t as fcT, noteTypeLabel } from '../flashcards/ui/strings.js'

// Reviews whose date has arrived and whose task is still open, oldest first.
export const dueReviews = (S, day) =>
  (S.tasks || []).filter(t => t.src == 'review' && !t.done && t.due && t.due <= day)
    .sort((a, b) => (a.due < b.due ? -1 : 1))

// Every review whose day has come and is still open, oldest first — today's included. The two
// screens split this list: late first, then the ones due today. Each item has one next due date.
export const openReviews = (S, day) => dueReviewItems(S, day, S.cfg || {})
  .map(r => ({ item: r.item, stage: r.stage, due: r.due, late: r.daysLate, ratio: r.ratio, retrievability: r.retrievability }))

// The backlog a user catches up on one review at a time: a review due today is not late yet.
export const missedReviews = (S, day) => openReviews(S, day).filter(r => r.due < day)

// Reviews due exactly today: on time, so they stay apart from the late backlog.
export const todayReviews = (S, day) => openReviews(S, day).filter(r => r.due == day)

// The last seven days including today: focus minutes, finished tasks, missed reviews,
// reading minutes, and this week's goals with last week's verdict.
export function weekStats(S, day) {
  const start = addDays(day, -6), inWeek = d => d && d >= start && d <= day
  const focusMin = (S.log || []).filter(l => inWeek(l.d)).reduce((a, l) => a + (+l.min || 0), 0)
  const finished = (S.tasks || []).filter(t => t.done && inWeek(t.doneAt))
  const readings = (S.items || []).filter(i => inWeek(i.date))
  const readingMin = readings.reduce((a, i) => a + (+i.min || 0), 0)
  const missed = []
  for (const it of S.items || []) {
    const due = it?.due || it?.dueDate
    if (due && inWeek(due) && due <= day) missed.push({ item: it, due })
  }
  const wk = periodOf('week', day), goals = itemsOf(S.goals, wk)
  const prev = S.goals?.[prevPeriod(wk)] || {}
  return { start, end: day, focusMin, finished, readings, readingMin, missed,
    goalsDone: goals.filter(g => g.done).length, goalsTotal: goals.length,
    prevDone: (prev.items || []).filter(g => g.done).length, prevTotal: (prev.items || []).length,
    prevVerdict: prev.verdict || '' }
}

// One search box over tasks, books, readings, and goals. Persian and Arabic spellings
// of the same word must match, so both sides pass through the same normalizing.
export const normText = s => String(s || '').toLowerCase().normalize('NFKC')
  .replace(/[أإآ]/g, 'ا').replace(/ؤ/g, 'و').replace(/ئ/g, 'ی')
  .replace(/ي/g, 'ی').replace(/ى/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ه')
  .replace(/‌/g, '').replace(/[\u064B-\u0652]/g, '').trim()

export function searchAll(S, q, taskTitle) {
  const needle = normText(q)
  if (!needle) return []
  const hit = s => normText(s).includes(needle), out = []
  for (const t of S.tasks || []) if (hit(taskTitle(t)))
    out.push({ kind: t.done ? 'done' : 'task', id: t.id, label: taskTitle(t), view: t.done ? 'history' : 'tasks', tab: t.done ? 'tasks' : '' })
  for (const b of S.books || []) if (hit(b.title) || hit(b.author))
    out.push({ kind: 'book', id: b.id, label: b.title, sub: b.author || '', view: 'read', tab: 'log' })
  for (const n of S.notes || []) if (hit(n.title) || hit(n.body))
    out.push({ kind: 'note', id: n.id, label: n.title || n.body || '', sub: n.body || '', view: 'tasks', tab: '' })
  for (const bx of S.boxes || []) if (hit(bx.title) || hit(bx.desc))
    out.push({ kind: 'box', id: bx.id, label: bx.title, sub: bx.desc || '', view: 'tasks', tab: '' })
  for (const i of S.items || []) if (hit(i.title))
    out.push({ kind: 'item', id: i.id, label: i.title, view: 'read', tab: 'log' })
  const goalTab = k => k.startsWith('w:') ? 'week' : k.startsWith('jm:') ? 'month' : k.startsWith('jy:') ? 'year' : ''
  for (const k of Object.keys(S.goals || {}))
    for (const g of itemsOf(S.goals, k)) if (hit(g.text))
      out.push({ kind: 'goal', id: g.id, label: g.text, sub: periodLabel(k, S.cfg?.lang == 'fa'),
        view: k === periodOf(goalTab(k), today()) ? 'goals' : 'history',
        tab: k === periodOf(goalTab(k), today()) ? goalTab(k) : 'goals', period: k })
  const fc = S.fc, lang = S.cfg?.lang == 'fa' ? 'fa' : 'en'
  for (const d of fc?.decks || []) if (hit(d.name))
    out.push({ kind: 'deck', id: d.id, label: d.name === 'Default' ? fcT(lang, 'defaultDeck') : d.name, sub: fcT(lang, 'decks'), view: 'review' })
  for (const n of fc?.notes || []) {
    const nt = noteTypeOf(fc, n)
    const names = nt ? fieldsOf(nt) : []
    const fields = names.map((_, i) => stripHtml(n.fields?.[i] || ''))
    const label = fields.find(Boolean) || stripHtml(n.fields?.[0] || '') || n.guid || ''
    if (hit([label, ...fields, ...(n.tags || [])].join(' ')))
      out.push({ kind: 'fcn', id: n.id, label, sub: noteTypeLabel(nt?.name, lang), view: 'review' })
  }
  return out
}

// An Anki front is a small piece of HTML. Keep the words, drop the tags and the entities.
export function stripHtml(s) {
  let out = '', tag = false
  for (const c of String(s || '')) { if (c == '<') tag = true; else if (c == '>') tag = false; else if (!tag) out += c }
  return out.replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/\s+/g, ' ').trim()
}

// A day stream, after Box (pixeler/Box): one timeline of the loose ends of a day. The frog,
// the three tasks and the routines already have their own cards on Today, so they stay out of
// the stream and it never shows the same line twice.
export function dayStream(S, day) {
  const out = [], seen = new Set(), tasks = S.tasks || [], plan = S.plan?.[day] || {}
  const add = e => { const k = e.kind + ':' + e.id; if (seen.has(k)) return; seen.add(k); out.push(e) }
  const of = id => tasks.find(t => t.id == id)
  const entry = (t, cat) => ({ kind: t.src == 'review' ? 'review' : 'task', id: t.id, cat, task: t, done: !!t.done })
  const picks = [plan.frog, ...(plan.mits || [])].filter(Boolean)
  for (const t of tasks) if (t.id != plan.frog && !picks.includes(t.id)) {
    // Reviews never fill the stream: two short lines carry their counts, late apart from today's.
    if (t.src == 'review' && !t.done && t.due && t.due <= day) continue
    if (!t.done && t.due && t.due < day) add(entry(t, 'due'))
    else if (t.due == day) add(entry(t, t.done ? 'done' : 'today'))
  }
  const late = missedReviews(S, day).length, now = todayReviews(S, day).length
  if (now) out.unshift({ kind: 'today', id: 'today', cat: 'due', n: now })
  if (late) out.unshift({ kind: 'late', id: 'late', cat: 'due', n: late })
  ;(S.log || []).forEach((l, i) => {
    if (l?.d != day || !(+l.min > 0)) return
    add({ kind: 'focus', id: 'log' + i, cat: 'done', min: +l.min, task: l.task ? of(l.task) : null })
  })
  return out
}
