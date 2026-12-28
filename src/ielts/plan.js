// Pure IELTS study-plan engine. No React, no storage: the UI supplies a goal and
// a date, and gets a deterministic plan that can be recreated after every edit.
// Keeping the arithmetic pure makes date/time changes and diagnostic updates
// testable without rendering the whole app.

export const SKILL_KEYS = ['reading', 'listening', 'writing', 'speaking']
export const PHASE_KEYS = ['diagnostic', 'foundation', 'practice', 'mock', 'final']
export const MIN_SESSION = 15

const isObj = x => !!x && typeof x == 'object' && !Array.isArray(x)
const num = (v, fallback = 0) => (Number.isFinite(+v) ? +v : fallback)
const clamp = (value, min, max) => Math.max(min, Math.min(max, value))

export function isoDate(value = new Date()) {
  const d = value instanceof Date ? value : new Date(value)
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}

export function addDaysISO(date, days) {
  const d = new Date(`${date}T00:00`)
  d.setDate(d.getDate() + Number(days || 0))
  return isoDate(d)
}

export function daysBetween(from, to) {
  if (!from || !to) return 0
  return Math.round((new Date(`${to}T00:00`) - new Date(`${from}T00:00`)) / 86400000)
}

function dayOfYear(date) {
  const d = new Date(`${date}T00:00`)
  return Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000)
}

function targetBand(goal) {
  return clamp(num(goal?.target, 7), 0, 9)
}

function currentBands(goal) {
  const current = clamp(num(goal?.current, 0), 0, 9)
  const source = isObj(goal?.skillBands) ? goal.skillBands : {}
  return Object.fromEntries(SKILL_KEYS.map(skill => [
    skill,
    clamp(num(source[skill], current), 0, 9),
  ]))
}

// Give every skill a floor (no skill is abandoned) and a ceiling (one weak skill
// cannot swallow the whole week). Reading a low band moves time toward it, but
// Writing and Speaking always keep a real share.
export function skillWeights(goal) {
  const target = targetBand(goal)
  const bands = currentBands(goal)
  const raw = {}
  for (const skill of SKILL_KEYS) raw[skill] = 0.15 + Math.max(0, target - bands[skill])
  const total = SKILL_KEYS.reduce((sum, skill) => sum + raw[skill], 0) || 1
  const weights = {}
  for (const skill of SKILL_KEYS) weights[skill] = raw[skill] / total
  // Project the raw shares back onto the simplex [0.18, 0.35] without ever
  // renormalizing a capped skill above the ceiling.
  for (let pass = 0; pass < 20; pass++) {
    for (const skill of SKILL_KEYS) weights[skill] = clamp(weights[skill], 0.18, 0.35)
    const sum = SKILL_KEYS.reduce((acc, skill) => acc + weights[skill], 0)
    const diff = 1 - sum
    if (Math.abs(diff) < 1e-9) break
    const candidates = SKILL_KEYS.filter(skill =>
      diff > 0 ? weights[skill] < 0.35 - 1e-9 : weights[skill] > 0.18 + 1e-9)
    if (!candidates.length) break
    const share = diff / candidates.length
    for (const skill of candidates) {
      weights[skill] = clamp(weights[skill] + share, 0.18, 0.35)
    }
  }
  return weights
}

export function weeklyAllocation(goal) {
  const total = Math.max(1, Math.round(num(goal?.dailyMinutes, 45) * 7))
  const weights = skillWeights(goal)
  const exact = Object.fromEntries(SKILL_KEYS.map(skill => [skill, weights[skill] * total]))
  const minutes = Object.fromEntries(SKILL_KEYS.map(skill => [skill, Math.floor(exact[skill])]))
  let left = total - SKILL_KEYS.reduce((sum, skill) => sum + minutes[skill], 0)
  const order = [...SKILL_KEYS].sort((a, b) => (exact[b] - minutes[b]) - (exact[a] - minutes[a]))
  for (const skill of order) {
    if (left <= 0) break
    minutes[skill] += 1
    left -= 1
  }
  return minutes
}

function phaseRanges(days, start, deadline) {
  const totalDays = Math.max(1, days + 1)
  if (days <= 7) {
    return [{ key: 'final', start, end: deadline, days: totalDays }]
  }
  const specs = days <= 30
    ? [['foundation', 0.3], ['practice', 0.4], ['mock', 0.2], ['final', 0.1]]
    : [['diagnostic', 0.08], ['foundation', 0.22], ['practice', 0.42], ['mock', 0.16], ['final', 0.12]]
  const out = []
  let cursor = start
  let remaining = totalDays
  for (let index = 0; index < specs.length; index++) {
    const [key, share] = specs[index]
    const last = index === specs.length - 1
    let span = last ? remaining : Math.max(1, Math.round(totalDays * share))
    span = Math.max(1, Math.min(span, remaining))
    if (remaining <= 0) break
    out.push({ key, start: cursor, end: addDaysISO(cursor, span - 1), days: span })
    cursor = addDaysISO(cursor, span)
    remaining -= span
  }
  return out
}

function mockDatesFor(goal, start, deadline, days) {
  const dates = []
  const add = date => {
    if (!date || date < start || date > deadline) return
    if (!dates.includes(date)) dates.push(date)
  }
  const cadence = days > 120 ? 14 : 10
  if (days >= 10) {
    let cursor = addDaysISO(start, cadence)
    let count = 0
    while (cursor < addDaysISO(deadline, -2) && count < 12) {
      add(cursor)
      cursor = addDaysISO(cursor, cadence)
      count += 1
    }
  }
  if (days >= 4) add(addDaysISO(deadline, -3))
  return dates.sort()
}

export function buildStudyPlan(goal, { today = isoDate() } = {}) {
  const start = today
  const deadline = goal?.deadline || addDaysISO(start, 30)
  const days = Math.max(0, daysBetween(start, deadline))
  const phases = phaseRanges(days, start, deadline)
  const weights = skillWeights(goal)
  const allocation = weeklyAllocation(goal)
  return {
    goalId: goal?.id || '',
    generatedAt: new Date().toISOString(),
    start,
    deadline,
    daysLeft: days,
    phases,
    weeklyMinutes: Object.values(allocation).reduce((sum, n) => sum + n, 0),
    weeklyAllocation: allocation,
    weights,
    mockDates: mockDatesFor(goal, start, deadline, days),
    minimumMinutes: MIN_SESSION,
    dailyMinutes: Math.max(1, Math.round(num(goal?.dailyMinutes, 45))),
  }
}

function roundMinutes(value) {
  return Math.max(5, Math.round(value))
}

function splitMinutes(total, skills, weights) {
  const selected = skills.filter(skill => weights[skill] > 0)
  if (!selected.length || total <= 0) return []
  const exact = selected.map(skill => ({ skill, value: total * weights[skill] }))
  const rounded = exact.map(item => ({ skill: item.skill, minutes: Math.max(0, Math.floor(item.value)) }))
  let left = total - rounded.reduce((sum, item) => sum + item.minutes, 0)
  const order = [...exact].sort((a, b) => (b.value % 1) - (a.value % 1))
  let index = 0
  while (left > 0 && order.length) {
    const target = rounded.find(item => item.skill === order[index % order.length].skill)
    if (target) { target.minutes += 1; left -= 1 }
    index += 1
    if (index > 1000) break
  }
  return rounded.filter(item => item.minutes > 0)
}

function pickSkills(weights, date, count) {
  const sorted = [...SKILL_KEYS].sort((a, b) => weights[b] - weights[a])
  const offset = dayOfYear(date) % sorted.length
  const rotated = [...sorted.slice(offset), ...sorted.slice(0, offset)]
  return rotated.slice(0, Math.max(1, Math.min(count, rotated.length)))
}

function kindForSkill(skill) {
  if (skill === 'writing') return 'writing'
  if (skill === 'speaking') return 'speaking'
  return 'practice'
}

function titleKeyForSkill(skill) {
  return `plan${skill[0].toUpperCase()}${skill.slice(1)}`
}

export function planItemId(date, kind, skill = 'mixed') {
  return `plan-${date}-${kind}-${skill}`
}

// Deterministic daily session. The same goal/date/minutes always gives the same
// ids and order, so a refreshed page or a restarted app can merge saved status
// without creating duplicate items.
export function buildDailyPlan(goal, plan, date, { minutes, isMock } = {}) {
  const session = clamp(Math.round(num(minutes, plan?.dailyMinutes || goal?.dailyMinutes || 45)), 5, 300)
  const mock = isMock ?? (plan?.mockDates || []).includes(date)
  if (mock) {
    return [
      {
        id: planItemId(date, 'mock'),
        date, skill: 'mixed', kind: 'mock', titleKey: 'planMock', reasonKey: 'planReasonMock',
        minutes: Math.max(session, 60), status: 'pending', priority: 0,
      },
      {
        id: planItemId(date, 'analysis'),
        date, skill: 'mixed', kind: 'analysis', titleKey: 'planAnalysis', reasonKey: 'planReasonMockAnalysis',
        minutes: Math.max(15, Math.round(session * 0.25 / 5) * 5), status: 'pending', priority: 1,
      },
    ]
  }
  const weights = plan?.weights || skillWeights(goal)
  const reviewMinutes = roundMinutes(session * 0.2)
  const remaining = Math.max(0, session - reviewMinutes)
  const count = remaining >= 20 ? 2 : remaining > 0 ? 1 : 0
  const selected = count ? pickSkills(weights, date, count) : []
  const parts = splitMinutes(remaining, selected, weights)
  const items = [{
    id: planItemId(date, 'review'),
    date, skill: 'mixed', kind: 'review', titleKey: 'planReview', reasonKey: 'planReasonReview',
    minutes: reviewMinutes, status: 'pending', priority: 0,
  }]
  for (const part of parts) {
    const kind = kindForSkill(part.skill)
    items.push({
      id: planItemId(date, kind, part.skill),
      date, skill: part.skill, kind,
      titleKey: titleKeyForSkill(part.skill),
      reasonKey: 'planReasonFocus',
      minutes: part.minutes, status: 'pending',
      priority: 1,
    })
  }
  return items
}

export function sessionTotal(items) {
  return items.reduce((sum, item) => sum + Math.max(0, num(item.minutes, 0)), 0)
}

export function nextMockDate(plan, after = isoDate()) {
  return (plan?.mockDates || []).find(date => date > after) || ''
}

export function phaseForDate(plan, date) {
  return (plan?.phases || []).find(phase => date >= phase.start && date <= phase.end) || null
}

export function planSummary(goal, plan, { today = isoDate() } = {}) {
  const phase = phaseForDate(plan, today)
  return {
    daysLeft: plan.daysLeft,
    phase: phase?.key || '',
    weeklyMinutes: plan.weeklyMinutes,
    nextMock: nextMockDate(plan, today),
    deadline: plan.deadline,
    target: goal?.target,
    current: goal?.current,
  }
}

export default {
  isoDate, addDaysISO, daysBetween, skillWeights, weeklyAllocation, buildStudyPlan,
  buildDailyPlan, sessionTotal, nextMockDate, phaseForDate, planSummary, planItemId,
}
