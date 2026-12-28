// Pure readiness and progress calculations. The Progress page supplies the
// attempt/writing/speaking/error data; this module never touches storage.
export const SKILLS = ['reading', 'listening', 'writing', 'speaking']

const clampBand = value => Math.max(0, Math.min(9, Number(value) || 0))
const average = values => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null
const timeOf = item => String(item?.finishedAt || item?.updatedAt || item?.createdAt || '')

function sorted(items) {
  return [...items].sort((a, b) => timeOf(a).localeCompare(timeOf(b)))
}

function scoreBand(attempt, keys) {
  const scores = attempt?.selfScores
  if (!scores || !keys.every(key => Number.isFinite(Number(scores[key])) && Number(scores[key]) > 0)) return null
  return Math.round(clampBand(average(keys.map(key => Number(scores[key])))) * 2) / 2
}

export function overallBand(bands) {
  if (!SKILLS.every(skill => Number.isFinite(bands?.[skill]))) return null
  return Math.round(average(SKILLS.map(skill => bands[skill])) * 2) / 2
}

export function skillSnapshots({ attempts = [], tests = [], writingAttempts = [], speakingAttempts = [] } = {}) {
  const testById = new Map(tests.map(test => [test.id, test]))
  const finished = sorted(attempts.filter(attempt => attempt?.status === 'finished'))
  const objective = skill => {
    const candidates = finished.filter(attempt => testById.get(attempt.testId)?.skill === skill && Number.isFinite(Number(attempt.band)))
    const mocks = candidates.filter(attempt => attempt.mode === 'mock')
    const pool = mocks.length ? mocks : candidates
    const latest = pool.at(-1)
    return {
      skill,
      band: latest ? clampBand(latest.band) : null,
      attempts: candidates.length,
      lastAt: latest ? timeOf(latest) : '',
      source: mocks.length ? 'mock' : 'practice',
    }
  }
  const latestWriting = sorted(writingAttempts).at(-1)
  const latestSpeaking = sorted(speakingAttempts).at(-1)
  const writingBand = scoreBand(latestWriting, ['task', 'coherence', 'lexical', 'grammar'])
  const speakingBand = scoreBand(latestSpeaking, ['fluency', 'lexical', 'grammar', 'pronunciation'])
  return {
    reading: objective('reading'),
    listening: objective('listening'),
    writing: {
      skill: 'writing', band: writingBand, attempts: writingAttempts.length,
      lastAt: latestWriting ? timeOf(latestWriting) : '', source: 'self',
    },
    speaking: {
      skill: 'speaking', band: speakingBand, attempts: speakingAttempts.length,
      lastAt: latestSpeaking ? timeOf(latestSpeaking) : '', source: 'self',
    },
  }
}

export function skillGaps(snapshots, target = 7) {
  return Object.fromEntries(SKILLS.map(skill => [
    skill,
    snapshots?.[skill]?.band == null ? null : clampBand(target) - snapshots[skill].band,
  ]))
}

export function readiness({ attempts = [], tests = [], writingAttempts = [], speakingAttempts = [], goal = {} } = {}) {
  const snapshots = skillSnapshots({ attempts, tests, writingAttempts, speakingAttempts })
  const bands = Object.fromEntries(SKILLS.map(skill => [skill, snapshots[skill].band]))
  const present = SKILLS.filter(skill => Number.isFinite(bands[skill]))
  const missing = SKILLS.filter(skill => !Number.isFinite(bands[skill]))
  const objectiveAttempts = finishedCount(attempts)
  const overall = overallBand(bands)
  const target = clampBand(goal.target) || 7
  const evidence = present.length + (objectiveAttempts >= 2 ? 1 : 0) + (writingAttempts.length >= 2 ? 1 : 0) + (speakingAttempts.length >= 2 ? 1 : 0)
  const confidence = evidence >= 6 ? 'high' : evidence >= 3 ? 'medium' : 'low'
  const width = present.length === 4 && objectiveAttempts >= 2 ? 0.5 : 1
  const range = overall == null ? null : {
    low: Math.max(0, Math.round((overall - width) * 2) / 2),
    high: Math.min(9, Math.round((overall + width) * 2) / 2),
  }
  let nextAction
  if (!present.length) nextAction = { key: 'diagnostic' }
  else if (missing.length) nextAction = { key: 'missing', skill: missing[0] }
  else {
    const weakest = [...SKILLS].sort((a, b) => bands[a] - bands[b])[0]
    nextAction = { key: 'weakest', skill: weakest }
  }
  return {
    snapshots, bands, target, overall, range, confidence,
    missing, nextAction,
    gaps: skillGaps(snapshots, target),
    objectiveAttempts,
  }
}

// A full-mock record is assembled from the latest completed parts. Reading and
// Listening must be mock attempts; Writing and Speaking need all four rubric
// criteria. This prevents a practice drill from being presented as a full mock.
export function fullMockCandidate({ attempts = [], tests = [], writingAttempts = [], speakingAttempts = [] } = {}) {
  const testById = new Map(tests.map(test => [test.id, test]))
  const finished = sorted(attempts.filter(attempt => attempt?.status === 'finished'))
  const latestObjective = skill => finished
    .filter(attempt => attempt.mode === 'mock' && testById.get(attempt.testId)?.skill === skill && Number.isFinite(Number(attempt.band)))
    .at(-1) || null
  const reading = latestObjective('reading')
  const listening = latestObjective('listening')
  const writing = sorted(writingAttempts).find(attempt => scoreBand(attempt, ['task', 'coherence', 'lexical', 'grammar']) != null) || null
  const speaking = sorted(speakingAttempts).find(attempt => scoreBand(attempt, ['fluency', 'lexical', 'grammar', 'pronunciation']) != null) || null
  const bands = {
    reading: reading ? clampBand(reading.band) : null,
    listening: listening ? clampBand(listening.band) : null,
    writing: writing ? scoreBand(writing, ['task', 'coherence', 'lexical', 'grammar']) : null,
    speaking: speaking ? scoreBand(speaking, ['fluency', 'lexical', 'grammar', 'pronunciation']) : null,
  }
  const missing = SKILLS.filter(skill => !Number.isFinite(bands[skill]))
  return {
    attempts: { reading, listening, writing, speaking },
    bands,
    overall: overallBand(bands),
    missing,
    ready: missing.length === 0,
  }
}

export function latestCriterionScores({ writingAttempts = [], speakingAttempts = [] } = {}) {
  const writing = sorted(writingAttempts).filter(attempt => scoreBand(attempt, ['task', 'coherence', 'lexical', 'grammar']) != null).at(-1) || null
  const speaking = sorted(speakingAttempts).filter(attempt => scoreBand(attempt, ['fluency', 'lexical', 'grammar', 'pronunciation']) != null).at(-1) || null
  return {
    writing: writing ? { ...writing.selfScores, at: timeOf(writing), id: writing.id } : null,
    speaking: speaking ? { ...speaking.selfScores, at: timeOf(speaking), id: speaking.id } : null,
  }
}

function finishedCount(attempts) {
  return attempts.filter(attempt => attempt?.status === 'finished').length
}

export function mockHistory({ attempts = [], tests = [], limit = 8 } = {}) {
  const testById = new Map(tests.map(test => [test.id, test]))
  return attempts
    .filter(attempt => attempt?.status === 'finished' && (attempt.mode === 'mock' || attempt.mode === 'practice'))
    .map(attempt => {
      const test = testById.get(attempt.testId)
      return {
        id: attempt.id,
        testId: attempt.testId,
        title: test?.title || 'Test',
        skill: test?.skill || 'mixed',
        mode: attempt.mode || 'practice',
        band: attempt.band == null ? null : clampBand(attempt.band),
        rawScore: attempt.rawScore,
        totalPoints: attempt.totalPoints,
        finishedAt: timeOf(attempt),
      }
    })
    .filter(item => item.mode === 'mock')
    .sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))
    .slice(0, limit)
}

export function questionTypeStats(attempts = []) {
  const out = {}
  for (const attempt of attempts) {
    if (!attempt || attempt.status !== 'finished' || !attempt.byType) continue
    for (const [type, stats] of Object.entries(attempt.byType)) {
      const row = out[type] || (out[type] = { correct: 0, total: 0, attempts: 0 })
      row.correct += Number(stats.correct) || 0
      row.total += Number(stats.total) || 0
      row.attempts += 1
    }
  }
  return out
}

export function errorBreakdown(errors = []) {
  const categories = {}
  const skills = {}
  let unresolved = 0
  for (const error of errors) {
    const category = error?.category || 'other'
    categories[category] = (categories[category] || 0) + 1
    const skill = error?.skill || 'mixed'
    skills[skill] = (skills[skill] || 0) + 1
    if (!error?.resolved) unresolved += 1
  }
  return { categories, skills, total: errors.length, unresolved }
}

export function weeklyLoad({ plan, memory } = {}) {
  if (!plan) return null
  return {
    weeklyMinutes: plan.weeklyMinutes,
    allocation: plan.weeklyAllocation,
    dueNow: memory?.due ?? 0,
    estimatedMinutes: memory?.estimatedMinutes ?? 0,
    nextMock: plan.mockDates?.find(date => date >= (plan.start || '')) || '',
    mockDates: plan.mockDates || [],
  }
}
