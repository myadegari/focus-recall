// Scheduling bridge for Anki import/export: Anki card fields <-> FSRS state.
import { rebuildFsrsState, localDateOf, todayISO } from '../../lib/scheduler/index.js'
import { newFlashcardFields } from '../store/model.js'
import { LEARN_STEPS, RELEARN_STEPS } from '../store/scheduler.js'

// Anki's "days since collection creation" due dates and learning timestamps.
export function ankiDueDate(card, crt, now = new Date()) {
  const today = todayISO(now)
  const day = (sec) => {
    const d = new Date(sec * 1000)
    return isNaN(d) ? today : localDateOf(d)
  }
  const fromCrt = days => {
    const base = +crt > 0 ? +crt : Math.floor(Date.now() / 1000)
    const s = localDateOf(new Date((base + (+days || 0) * 86400) * 1000))
    return /^\d{4}-\d{2}-\d{2}$/.test(s) && s >= '2000-01-01' && s <= '2100-12-31' ? s : today
  }
  if (!card) return today
  if (+card.type === 2) return fromCrt(card.due)
  if (+card.type === 1 || +card.type === 3) {
    if (+card.due > 1e9) return day(+card.due)
    return fromCrt(card.due)
  }
  return today
}

// Exact due moment of an imported card. Learning cards store a unix timestamp.
export function ankiDueTime(card, crt, now = new Date()) {
  if (card && +card.due > 1e9) {
    const d = new Date(+card.due * 1000)
    if (!isNaN(d.getTime())) return d
  }
  const day = ankiDueDate(card, crt, now)
  const d = new Date(`${day}T00:00`)
  return isNaN(d.getTime()) ? new Date(now) : d
}

export function ankiLogsToFsrs(cardsId, revlog, noteId, deckId) {
  return (Array.isArray(revlog) ? revlog : [])
    .filter(r => r && +r.ease >= 1 && +r.ease <= 4 && Number.isFinite(+r.id))
    .slice().sort((a, b) => +a.id - +b.id)
    .map(r => ({
      id: +r.id, itemId: cardsId, cardId: cardsId, noteId, deckId,
      date: new Date(+r.id).toISOString(), rating: +r.ease,
      timeMs: Math.max(0, +r.time || 0), ankiType: +r.type || 0,
      ivl: +r.ivl || 0, lastIvl: +r.lastIvl || 0, factor: +r.factor || 2500, source: 'anki',
    }))
}

function approxState(card, dueDate, now) {
  const today = todayISO(now)
  const start = s => new Date(s + 'T00:00').toISOString()
  if (+card.type !== 2) {
    const st = +card.type === 1 ? 1 : +card.type === 3 ? 3 : 0
    const d = dueDate || today
    return {
      due: d, lastReviewedAt: st ? d : '', reps: +card.reps || 0, lapses: +card.lapses || 0,
      intervalDays: Math.max(0, +card.ivl || 0),
      fsrsState: {
        due: start(d), stability: 1, difficulty: 5, elapsed_days: 0,
        scheduled_days: Math.max(0, +card.ivl || 0), reps: +card.reps || 0, lapses: +card.lapses || 0,
        state: st, last_review: st ? new Date(Math.max(0, new Date(d + 'T00:00').getTime() - 86400000)).toISOString() : null,
        learning_steps: 0,
      },
    }
  }
  const ivl = Math.max(1, +card.ivl || 1)
  const due = dueDate || today
  const last = localDateOf(new Date(new Date(due + 'T00:00').getTime() - ivl * 86400000))
  return {
    due, lastReviewedAt: last, reps: +card.reps || 0, lapses: +card.lapses || 0, intervalDays: ivl,
    fsrsState: {
      due: start(due), stability: Math.max(0.1, ivl), difficulty: 5 + Math.min(3, (+card.lapses || 0) * 0.2),
      elapsed_days: 0, scheduled_days: ivl, reps: +card.reps || 1, lapses: +card.lapses || 0,
      state: 2, last_review: start(last), learning_steps: 0,
    },
  }
}

// Scheduling fields of one imported card. With preserve on: replay revlog into
// FSRS when present, otherwise approximate from type 2 + ivl/due. With it off:
// every card is new. Suspended/buried are handled by the caller.
export function importCardSchedule(card, revlog, crt, { preserve = true, now = new Date(), appCfg = {} } = {}) {
  if (!preserve) return { ...newFlashcardFields(now, appCfg), approx: false, logs: [] }
  const type = +card.type || 0
  const dueDate = ankiDueDate(card, crt, now)
  const logs = ankiLogsToFsrs(card.id, revlog, card.nid, card.did)
  // Learning and relearning cards keep their exact due minute and step left.
  if (type === 1 || type === 3) {
    const dueDateObj = ankiDueTime(card, crt, now)
    const dueAt = dueDateObj.toISOString()
    const steps = type === 1 ? LEARN_STEPS : RELEARN_STEPS
    const left = Math.max(1, Math.min(steps.length, Math.round(+card.left || 1)))
    const step = Math.max(0, steps.length - left)
    const day = localDateOf(dueDateObj)
    const base = approxState(card, day, now)
    const nowDate = now instanceof Date ? now : new Date(now)
    return {
      ...base,
      due: day,
      dueAt,
      lastReviewedAt: +card.reps > 0 ? localDateOf(nowDate) : '',
      intervalDays: 0,
      fsrsState: {
        ...base.fsrsState,
        due: dueAt,
        state: type,
        scheduled_days: 0,
        learning_steps: step,
        last_review: +card.reps > 0 ? nowDate.toISOString() : null,
      },
      approx: false,
      logs: logs.length ? logs : [],
    }
  }
  if (logs.length) {
    try {
      const state = rebuildFsrsState({ id: card.id, date: todayISO(now) }, logs, { ...appCfg, reviewMethod: 'fsrs' }, dueDate)
      const last = localDateOf(new Date(logs[logs.length - 1].date))
      const st = state.state
      return {
        due: dueDate, lastReviewedAt: last, reps: Math.max(+card.reps || 0, logs.length),
        lapses: Math.max(+card.lapses || 0, +state.lapses || 0), intervalDays: Math.max(0, +card.ivl || 0),
        fsrsState: { ...state, state: st == null ? 2 : st }, approx: false, logs,
      }
    } catch { /* fall through to approximation */ }
  }
  if (type === 0 || (type !== 2 && !dueDate)) {
    try { return { ...newFlashcardFields(now, appCfg), approx: false, logs: [] } }
    catch { return { ...approxState(card, todayISO(now), now), approx: false, logs: [] } }
  }
  return { ...approxState(card, dueDate, now), approx: !logs.length && type === 2, logs: [] }
}

// Anki's card columns from the internal FSRS card. Used by export.
export function exportCardSchedule(card, now = new Date(), idGen = null) {
  const st = card.fsrsState || {}
  const state = +st.state || 0
  const today = todayISO(now)
  const dueDay = card.due || today
  if (state === 0 && !card.lastReviewedAt && !(+card.reps > 0)) {
    // For a new card, Anki's due column is its position in the new queue.
    return { type: 0, queue: 0, due: Math.max(0, Math.round(+card.position || 0)), ivl: 0, factor: 0, reps: +card.reps || 0, lapses: +card.lapses || 0, left: 0 }
  }
  if (state === 1 || state === 3) {
    const steps = state === 1 ? LEARN_STEPS : RELEARN_STEPS
    const idx = Math.min(Math.max(0, Math.round(+st.learning_steps || 0)), steps.length - 1)
    const made = card.dueAt ? new Date(card.dueAt) : null
    const due = made && !isNaN(made.getTime())
      ? Math.floor(made.getTime() / 1000)
      : Math.floor(new Date(dueDay + 'T00:00').getTime() / 1000)
    return {
      type: state, queue: 1, due, ivl: 0, factor: 2500,
      reps: Math.max(0, +card.reps || 0), lapses: Math.max(0, +card.lapses || 0),
      left: Math.max(1, steps.length - idx), odue: 0, odid: 0, _idGen: idGen,
    }
  }
  const interval = Math.max(1, Math.round(+card.intervalDays || +st.scheduled_days || 1))
  const type = state === 2 ? 2 : 0
  const queue = type === 2 ? 2 : 0
  const dueTs = Math.floor(new Date(dueDay + 'T00:00').getTime() / 1000)
  return {
    type, queue, due: dueTs,
    ivl: type === 2 ? interval : 0,
    factor: 2500, reps: Math.max(0, +card.reps || 0), lapses: Math.max(0, +card.lapses || 0),
    left: 0, odue: 0, odid: 0, _idGen: idGen,
  }
}

export { localDateOf, todayISO }
