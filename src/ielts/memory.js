// Pure memory/review summaries for the IELTS dashboard. The actual scheduling
// remains the existing flashcard FSRS engine; this module only answers "what is
// due, what is fragile, and how much fits in today's time budget?".
import { allCounts, dueTotal } from '../flashcards/store/queue.js'

const isoDay = date => {
  const d = date instanceof Date ? date : new Date(date)
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}

const addDays = (date, days) => {
  const next = new Date(`${date}T00:00`)
  next.setDate(next.getDate() + days)
  return isoDay(next)
}

export function leechCards(fc, { minLapses = 3 } = {}) {
  const cards = Array.isArray(fc?.cards) ? fc.cards : []
  return cards.filter(card => Number(card?.lapses || 0) >= minLapses)
}

export function actualRetention(fc, windowSize = 200) {
  const logs = (fc?.reviewLogs || [])
    .filter(log => Number.isFinite(Number(log?.rating)))
    .slice(-windowSize)
  if (!logs.length) return null
  const recalled = logs.filter(log => Number(log.rating) >= 2).length
  return recalled / logs.length
}

export function estimatedReviewMinutes(counts, { newSeconds = 45, learningSeconds = 25, reviewSeconds = 20 } = {}) {
  const newCards = Number(counts?.new) || 0
  const learning = Number(counts?.learning) || 0
  const review = Number(counts?.review) || 0
  return Math.ceil((newCards * newSeconds + learning * learningSeconds + review * reviewSeconds) / 60)
}

export function recommendedCards(counts, minutes, secondsPerCard = 25) {
  const budget = Math.max(1, Number(minutes) || 0) * 60
  return Math.min(dueTotal(counts), Math.floor(budget / Math.max(1, secondsPerCard)))
}

export function forecastDays(fc, now = new Date(), days = 7) {
  const today = isoDay(now)
  const out = Array.from({ length: days }, (_, index) => ({ date: addDays(today, index), count: 0 }))
  const indexByDate = new Map(out.map((row, index) => [row.date, index]))
  for (const card of fc?.cards || []) {
    if (!card || card.suspended || card.buried) continue
    const due = card.dueAt ? isoDay(card.dueAt) : String(card.due || '').slice(0, 10)
    if (!due) continue
    const index = indexByDate.get(due)
    if (index != null) out[index].count += 1
  }
  return out
}

export function memorySummary(fc, now = new Date(), minutes = 15) {
  const counts = allCounts(fc, fc?.cfg, now)
  const due = dueTotal(counts)
  const leeches = leechCards(fc)
  return {
    counts,
    due,
    totalCards: Array.isArray(fc?.cards) ? fc.cards.length : 0,
    leechCount: leeches.length,
    leeches,
    retention: actualRetention(fc),
    forecast: forecastDays(fc, now),
    estimatedMinutes: estimatedReviewMinutes(counts),
    recommended: recommendedCards(counts, minutes),
    minutes,
  }
}

export function errorRetryQueue(errors, today = isoDay(new Date())) {
  return (Array.isArray(errors) ? errors : [])
    .filter(error => error && !error.resolved)
    .filter(error => !error.retryAt || String(error.retryAt).slice(0, 10) <= today)
    .sort((a, b) => String(a.retryAt || today).localeCompare(String(b.retryAt || today))
      || String(a.createdAt || '').localeCompare(String(b.createdAt || '')))
}
