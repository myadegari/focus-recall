// Pure normalization and validation for the IELTS domain. These functions are
// deliberately free of React, Tauri and storage: the repository, importers and
// tests all share the same rules.

export const SKILLS = ['reading', 'listening', 'writing', 'speaking', 'vocabulary', 'grammar', 'mixed']
export const QUESTION_TYPES = [
  'multiple-choice', 'true-false-not-given', 'yes-no-not-given', 'matching-headings',
  'matching-information', 'sentence-completion', 'summary-completion', 'table-completion',
  'map-plan-labelling', 'short-answer',
]
export const OBJECTIVE_TYPES = new Set([
  'multiple-choice', 'true-false-not-given', 'yes-no-not-given', 'matching-headings',
  'matching-information', 'map-plan-labelling',
])
export const ATTEMPT_MODES = ['practice', 'mock', 'drill']
export const ATTEMPT_STATUSES = ['in_progress', 'finished', 'abandoned']
export const RESOURCE_TYPES = ['test', 'passage', 'audio', 'pdf', 'epub', 'link', 'prompt', 'vocab', 'text']
export const MEMORY_KINDS = ['vocab', 'paraphrase', 'collocation', 'word-family', 'grammar', 'strategy', 'fact']
export const RECALL_KINDS = ['short-answer', 'free-recall', 'teach-back', 'timed-quiz']
export const ERROR_CATEGORIES = [
  'vocab', 'paraphrase', 'question_misread', 'trap', 'time', 'spelling', 'grammar',
  'understanding', 'fluency', 'structure', 'pronunciation', 'careless', 'other',
]
export const PLAN_KINDS = ['practice', 'review', 'writing', 'speaking', 'mock', 'analysis', 'reading']
export const PLAN_STATUSES = ['pending', 'doing', 'done', 'skipped']
export const GOAL_KINDS = ['exam', 'course', 'skill', 'custom']
export const RECALL_SOURCE_TYPES = ['test', 'question', 'writing', 'speaking', 'error', 'card']

const isObj = x => !!x && typeof x == 'object' && !Array.isArray(x)
const str = (v, fallback = '') => (v == null ? fallback : String(v))
const num = (v, fallback = 0) => (Number.isFinite(+v) ? +v : fallback)
const int = (v, fallback = 0) => (Number.isFinite(+v) ? Math.trunc(+v) : fallback)
const rows = v => (Array.isArray(v) ? v.filter(isObj) : [])
const strings = v => (Array.isArray(v) ? v.filter(x => x != null).map(String) : [])
const bool = v => !!v
const pick = (v, allowed, fallback) => (allowed.includes(v) ? v : fallback)
const isoNow = () => new Date().toISOString()
const isoDay = v => (/^\d{4}-\d{2}-\d{2}$/.test(str(v)) ? str(v) : '')
const keep = (value, base) => ({ ...(isObj(value) ? value : {}), ...base })

export function newId(prefix = 'id') {
  const random = typeof crypto != 'undefined' && crypto.randomUUID
    ? crypto.randomUUID().slice(0, 12)
    : Math.random().toString(36).slice(2, 14)
  return `${prefix}-${Date.now().toString(36)}-${random}`
}

export function normalizeStudyGoal(value) {
  const g = isObj(value) ? value : {}
  const skillBands = isObj(g.skillBands)
    ? Object.fromEntries(SKILLS.filter(skill => ['reading', 'listening', 'writing', 'speaking'].includes(skill)).map(skill => [
      skill, Math.max(0, Math.min(9, num(g.skillBands[skill], num(g.current, 0)))),
    ]))
    : null
  return keep(g, {
    id: str(g.id) || newId('goal'),
    title: str(g.title),
    kind: pick(g.kind, GOAL_KINDS, 'custom'),
    examType: g.examType === 'general' ? 'general' : 'academic',
    deadline: isoDay(g.deadline),
    target: num(g.target, 0),
    current: num(g.current, 0),
    dailyMinutes: Math.max(1, int(g.dailyMinutes, 45)),
    testMode: g.testMode === 'paper' ? 'paper' : 'computer',
    topics: strings(g.topics),
    skillBands,
    createdAt: str(g.createdAt) || isoNow(),
    updatedAt: str(g.updatedAt) || isoNow(),
  })
}

export function normalizeResource(value) {
  const r = isObj(value) ? value : {}
  return keep(r, {
    id: str(r.id) || newId('res'),
    type: pick(r.type, RESOURCE_TYPES, 'text'),
    title: str(r.title),
    author: str(r.author),
    source: str(r.source),
    license: str(r.license),
    tags: strings(r.tags),
    content: str(r.content),
    url: str(r.url),
    assetId: str(r.assetId),
    mime: str(r.mime),
    chapters: rows(r.chapters).map(chapter => ({
      ...chapter,
      title: str(chapter.title),
      text: str(chapter.text),
    })),
    createdAt: str(r.createdAt) || isoNow(),
    updatedAt: str(r.updatedAt) || isoNow(),
  })
}

export function normalizeAnnotation(value) {
  const a = isObj(value) ? value : {}
  return keep(a, {
    id: str(a.id) || newId('ann'),
    resourceId: str(a.resourceId),
    text: str(a.text),
    note: str(a.note),
    page: a.page == null ? null : int(a.page, 0),
    chapter: str(a.chapter),
    para: a.para == null ? null : int(a.para, 0),
    start: a.start == null ? null : int(a.start, 0),
    end: a.end == null ? null : int(a.end, 0),
    cardId: str(a.cardId),
    createdAt: str(a.createdAt) || isoNow(),
    updatedAt: str(a.updatedAt) || isoNow(),
  })
}

export function normalizeAsset(value) {
  const a = isObj(value) ? value : {}
  return keep(a, {
    id: str(a.id),
    name: str(a.name),
    mime: str(a.mime),
    size: Math.max(0, int(a.size, 0)),
    file: str(a.file),
    createdAt: str(a.createdAt) || isoNow(),
    updatedAt: str(a.updatedAt) || isoNow(),
  })
}

export function normalizeQuestion(value) {
  const q = isObj(value) ? value : {}
  const options = rows(q.options).map((o, index) => ({
    ...o,
    id: str(o.id, String.fromCharCode(65 + (index % 26))),
    text: str(o.text),
  }))
  return keep(q, {
    id: str(q.id) || newId('q'),
    order: int(q.order, 0),
    type: pick(q.type, QUESTION_TYPES, 'multiple-choice'),
    skill: pick(q.skill, SKILLS, 'reading'),
    subskill: str(q.subskill),
    prompt: str(q.prompt),
    options,
    answer: str(q.answer),
    acceptedAnswers: strings(q.acceptedAnswers),
    explanation: str(q.explanation),
    keywords: strings(q.keywords),
    paraphrase: strings(q.paraphrase),
    trapType: str(q.trapType),
    difficulty: str(q.difficulty) || 'medium',
    points: Math.max(0, num(q.points, 1)),
    wordLimit: q.wordLimit == null ? null : Math.max(1, int(q.wordLimit, 1)),
    assets: strings(q.assets),
    sourceRef: str(q.sourceRef),
  })
}

export function normalizeAnswer(value) {
  const a = isObj(value) ? value : {}
  return keep(a, {
    questionId: str(a.questionId),
    value: Array.isArray(a.value) ? a.value : str(a.value),
    correct: bool(a.correct),
    timeSec: Math.max(0, num(a.timeSec, 0)),
    flagged: bool(a.flagged),
    errorReason: str(a.errorReason),
    reviewedAt: str(a.reviewedAt),
  })
}

export function normalizeSection(value) {
  const s = isObj(value) ? value : {}
  return keep(s, {
    id: str(s.id) || newId('sec'),
    testId: str(s.testId),
    order: int(s.order, 0),
    part: int(s.part, 1),
    title: str(s.title),
    instructions: str(s.instructions),
    timeLimitSec: Math.max(0, int(s.timeLimitSec, 0)),
    audioAssetId: str(s.audioAssetId),
    passage: str(s.passage),
    transcript: str(s.transcript),
    questions: rows(s.questions).map(normalizeQuestion),
    createdAt: str(s.createdAt) || isoNow(),
  })
}

export function normalizeTest(value) {
  const t = isObj(value) ? value : {}
  return keep(t, {
    id: str(t.id) || newId('test'),
    resourceId: str(t.resourceId),
    title: str(t.title),
    skill: pick(t.skill, SKILLS, 'reading'),
    format: str(t.format) || 'academic',
    durationSec: Math.max(0, int(t.durationSec, 0)),
    source: str(t.source),
    license: str(t.license),
    tags: strings(t.tags),
    createdAt: str(t.createdAt) || isoNow(),
    updatedAt: str(t.updatedAt) || isoNow(),
    sections: rows(t.sections).map(normalizeSection),
  })
}

export function normalizeAttempt(value) {
  const a = isObj(value) ? value : {}
  return keep(a, {
    id: str(a.id) || newId('attempt'),
    testId: str(a.testId),
    mode: pick(a.mode, ATTEMPT_MODES, 'practice'),
    startedAt: str(a.startedAt) || isoNow(),
    finishedAt: str(a.finishedAt),
    status: pick(a.status, ATTEMPT_STATUSES, 'in_progress'),
    durationSec: Math.max(0, int(a.durationSec, 0)),
    timePerSection: Array.isArray(a.timePerSection) ? a.timePerSection : (isObj(a.timePerSection) ? a.timePerSection : {}),
    answers: rows(a.answers).map(normalizeAnswer),
    rawScore: a.rawScore == null ? null : num(a.rawScore, 0),
    band: a.band == null ? null : num(a.band, 0),
    notes: str(a.notes),
    createdAt: str(a.createdAt) || isoNow(),
    updatedAt: str(a.updatedAt) || isoNow(),
  })
}

export function normalizeWritingPrompt(value) {
  const p = isObj(value) ? value : {}
  return keep(p, {
    id: str(p.id) || newId('wprompt'),
    task: p.task === 'task2' ? 'task2' : 'task1',
    taskType: str(p.taskType),
    title: str(p.title),
    prompt: str(p.prompt),
    timeLimitSec: Math.max(0, int(p.timeLimitSec, 0)),
    minWords: Math.max(0, int(p.minWords, 0)),
    modelAnswer: str(p.modelAnswer),
    source: str(p.source),
    license: str(p.license),
    createdAt: str(p.createdAt) || isoNow(),
  })
}

export function normalizeSpeakingPrompt(value) {
  const p = isObj(value) ? value : {}
  return keep(p, {
    id: str(p.id) || newId('sprompt'),
    part: [1, 2, 3].includes(+p.part) ? +p.part : 1,
    prompt: str(p.prompt),
    cueCard: str(p.cueCard),
    prepTimeSec: Math.max(0, int(p.prepTimeSec, 0)),
    speakTimeSec: Math.max(0, int(p.speakTimeSec, 0)),
    modelAnswer: str(p.modelAnswer),
    source: str(p.source),
    license: str(p.license),
    createdAt: str(p.createdAt) || isoNow(),
  })
}

export function normalizeWritingAttempt(value) {
  const a = isObj(value) ? value : {}
  const selfScores = isObj(a.selfScores) ? a.selfScores : {}
  return keep(a, {
    id: str(a.id) || newId('wattempt'),
    promptId: str(a.promptId),
    text: str(a.text),
    wordCount: Math.max(0, int(a.wordCount, 0)),
    durationSec: Math.max(0, int(a.durationSec, 0)),
    draftOf: str(a.draftOf),
    selfScores: {
      task: num(selfScores.task, 0),
      coherence: num(selfScores.coherence, 0),
      lexical: num(selfScores.lexical, 0),
      grammar: num(selfScores.grammar, 0),
    },
    feedbackEntries: rows(a.feedbackEntries),
    errors: rows(a.errors),
    createdAt: str(a.createdAt) || isoNow(),
    updatedAt: str(a.updatedAt) || isoNow(),
  })
}

export function normalizeSpeakingAttempt(value) {
  const a = isObj(value) ? value : {}
  const selfScores = isObj(a.selfScores) ? a.selfScores : {}
  return keep(a, {
    id: str(a.id) || newId('sattempt'),
    promptId: str(a.promptId),
    audioAssetId: str(a.audioAssetId),
    durationSec: Math.max(0, int(a.durationSec, 0)),
    transcript: str(a.transcript),
    selfScores: {
      fluency: num(selfScores.fluency, 0),
      lexical: num(selfScores.lexical, 0),
      grammar: num(selfScores.grammar, 0),
      pronunciation: num(selfScores.pronunciation, 0),
    },
    feedbackEntries: rows(a.feedbackEntries),
    notes: str(a.notes),
    createdAt: str(a.createdAt) || isoNow(),
    updatedAt: str(a.updatedAt) || isoNow(),
  })
}

export function normalizeRecallPrompt(value) {
  const p = isObj(value) ? value : {}
  return keep(p, {
    id: str(p.id) || newId('recall'),
    kind: pick(p.kind, RECALL_KINDS, 'short-answer'),
    prompt: str(p.prompt),
    expectedPoints: strings(p.expectedPoints),
    sourceRef: str(p.sourceRef),
    tags: strings(p.tags),
    createdAt: str(p.createdAt) || isoNow(),
  })
}

export function normalizeRecallResponse(value) {
  const r = isObj(value) ? value : {}
  return keep(r, {
    id: str(r.id) || newId('rresp'),
    promptId: str(r.promptId),
    text: str(r.text),
    timeSec: Math.max(0, num(r.timeSec, 0)),
    selfScore: Math.max(0, num(r.selfScore, 0)),
    aiFeedback: str(r.aiFeedback),
    createdAt: str(r.createdAt) || isoNow(),
  })
}

export function normalizeErrorEntry(value) {
  const e = isObj(value) ? value : {}
  return keep(e, {
    id: str(e.id) || newId('err'),
    sourceType: pick(e.sourceType, RECALL_SOURCE_TYPES, 'question'),
    sourceId: str(e.sourceId),
    attemptId: str(e.attemptId),
    questionId: str(e.questionId),
    skill: pick(e.skill, SKILLS, 'reading'),
    category: pick(e.category, ERROR_CATEGORIES, 'other'),
    note: str(e.note),
    createdAt: str(e.createdAt) || isoNow(),
    resolved: bool(e.resolved),
    retryAt: str(e.retryAt),
  })
}

export function normalizePlanItem(value) {
  const p = isObj(value) ? value : {}
  return keep(p, {
    id: str(p.id) || newId('plan'),
    date: isoDay(p.date),
    skill: pick(p.skill, SKILLS, 'mixed'),
    kind: pick(p.kind, PLAN_KINDS, 'practice'),
    refId: str(p.refId),
    title: str(p.title),
    minutes: Math.max(0, int(p.minutes, 0)),
    status: pick(p.status, PLAN_STATUSES, 'pending'),
    reason: str(p.reason),
    priority: int(p.priority, 0),
    createdAt: str(p.createdAt) || isoNow(),
  })
}

export function normalizeSessionLog(value) {
  const s = isObj(value) ? value : {}
  return keep(s, {
    id: str(s.id) || newId('session'),
    date: isoDay(s.date) || str(s.date).slice(0, 10),
    startedAt: str(s.startedAt),
    endedAt: str(s.endedAt),
    minutes: Math.max(0, int(s.minutes, 0)),
    items: rows(s.items),
    summary: str(s.summary),
  })
}

export function normalizeCard(value) {
  const c = isObj(value) ? value : {}
  return keep(c, {
    id: str(c.id) || newId('card'),
    skill: pick(c.skill, SKILLS, 'vocabulary'),
    kind: pick(c.kind, MEMORY_KINDS, 'vocab'),
    front: str(c.front),
    back: str(c.back),
    example: str(c.example),
    ieltsTopic: str(c.ieltsTopic),
    sourceRef: str(c.sourceRef),
    tags: strings(c.tags),
    createdAt: str(c.createdAt) || isoNow(),
  })
}

export function normalizeMockSession(value) {
  const s = isObj(value) ? value : {}
  const parts = isObj(s.parts) ? s.parts : {}
  const part = (key, idKey) => {
    const source = isObj(parts[key]) ? parts[key] : {}
    return {
      ...source,
      [idKey]: str(source[idKey]),
      attemptId: str(source.attemptId),
    }
  }
  return keep(s, {
    id: str(s.id) || newId('mock'),
    title: str(s.title),
    status: s.status === 'finished' ? 'finished' : 'in_progress',
    startedAt: str(s.startedAt) || isoNow(),
    finishedAt: str(s.finishedAt),
    parts: {
      reading: part('reading', 'testId'),
      listening: part('listening', 'testId'),
      writing: part('writing', 'promptId'),
      speaking: part('speaking', 'promptId'),
    },
    overallBand: s.overallBand == null ? null : num(s.overallBand, 0),
    createdAt: str(s.createdAt) || isoNow(),
    updatedAt: str(s.updatedAt) || isoNow(),
  })
}

const NORMALIZERS = {
  studyGoals: normalizeStudyGoal,
  resources: normalizeResource,
  annotations: normalizeAnnotation,
  tests: normalizeTest,
  sections: normalizeSection,
  questions: normalizeQuestion,
  attempts: normalizeAttempt,
  answers: normalizeAnswer,
  writingPrompts: normalizeWritingPrompt,
  speakingPrompts: normalizeSpeakingPrompt,
  writingAttempts: normalizeWritingAttempt,
  speakingAttempts: normalizeSpeakingAttempt,
  recallPrompts: normalizeRecallPrompt,
  recallResponses: normalizeRecallResponse,
  errors: normalizeErrorEntry,
  planItems: normalizePlanItem,
  sessions: normalizeSessionLog,
  cards: normalizeCard,
  mockSessions: normalizeMockSession,
}

export const ENTITY_KINDS = Object.keys(NORMALIZERS)

export function normalizeEntity(kind, value) {
  const normalize = NORMALIZERS[kind]
  if (!normalize) throw new Error(`unknown IELTS kind: ${kind}`)
  return normalize(value)
}

function isDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`))
}

function validateQuestion(q, path = 'question', errors = []) {
  if (!q.id) errors.push(`${path}: id is required`)
  if (!QUESTION_TYPES.includes(q.type)) errors.push(`${path}: unknown question type`)
  if (!SKILLS.includes(q.skill)) errors.push(`${path}: unknown skill`)
  if (!q.prompt) errors.push(`${path}: prompt is required`)
  if (!(q.points > 0)) errors.push(`${path}: points must be positive`)
  if (OBJECTIVE_TYPES.has(q.type)) {
    const options = Array.isArray(q.options) ? q.options : []
    if (options.length === 0) errors.push(`${path}: options are required`)
    const optionIds = options.map(o => o.id)
    if (!q.answer || !optionIds.includes(q.answer)) errors.push(`${path}: answer must be one of the options`)
  }
  if (q.type.includes('completion') || q.type === 'short-answer') {
    if (!q.answer) errors.push(`${path}: answer is required`)
    if (q.wordLimit != null && !(q.wordLimit >= 1)) errors.push(`${path}: wordLimit must be positive`)
  }
  return errors
}

function validateAttempt(a, errors = []) {
  if (!a.id) errors.push('attempt: id is required')
  if (!a.testId) errors.push('attempt: testId is required')
  if (!ATTEMPT_STATUSES.includes(a.status)) errors.push('attempt: unknown status')
  if (!Array.isArray(a.answers)) errors.push('attempt: answers must be an array')
  if (Array.isArray(a.answers)) {
    for (const [index, answer] of a.answers.entries()) {
      if (!answer.questionId) errors.push(`attempt.answers[${index}]: questionId is required`)
    }
  }
  return errors
}

export function validateEntity(kind, value) {
  if (!isObj(value)) return { ok: false, errors: ['entity must be an object'] }
  const errors = []
  if (!value.id) errors.push('id is required')
  switch (kind) {
    case 'questions':
      validateQuestion(value, 'question', errors)
      break
    case 'tests':
      if (!value.title) errors.push('test: title is required')
      for (const [index, section] of (Array.isArray(value.sections) ? value.sections : []).entries()) {
        if (!section.id) errors.push(`test.sections[${index}]: id is required`)
        if (!Array.isArray(section.questions)) errors.push(`test.sections[${index}]: questions must be an array`)
        for (const [qIndex, question] of (Array.isArray(section.questions) ? section.questions : []).entries()) {
          validateQuestion(question, `test.sections[${index}].questions[${qIndex}]`, errors)
        }
      }
      break
    case 'attempts':
      validateAttempt(value, errors)
      break
    case 'studyGoals':
      if (!GOAL_KINDS.includes(value.kind)) errors.push('goal: unknown kind')
      if (!isDate(value.deadline)) errors.push('goal: deadline must be YYYY-MM-DD')
      if (!(value.dailyMinutes > 0)) errors.push('goal: dailyMinutes must be positive')
      if (value.target < 0 || value.target > 9) errors.push('goal: target must be between 0 and 9')
      if (value.current < 0 || value.current > 9) errors.push('goal: current must be between 0 and 9')
      if (value.skillBands != null) {
        if (!isObj(value.skillBands)) errors.push('goal: skillBands must be an object')
        else {
          for (const skill of ['reading', 'listening', 'writing', 'speaking']) {
            const band = value.skillBands[skill]
            if (band != null && (band < 0 || band > 9)) errors.push(`goal: ${skill} band must be between 0 and 9`)
          }
        }
      }
      break
    case 'resources':
      if (!RESOURCE_TYPES.includes(value.type)) errors.push('resource: unknown type')
      if (!value.title) errors.push('resource: title is required')
      break
    case 'annotations':
      if (!value.resourceId) errors.push('annotation: resourceId is required')
      if (!value.text) errors.push('annotation: text is required')
      break
    case 'sections':
      if (!Array.isArray(value.questions)) errors.push('section: questions must be an array')
      for (const [index, question] of (Array.isArray(value.questions) ? value.questions : []).entries()) {
        validateQuestion(question, `section.questions[${index}]`, errors)
      }
      break
    case 'writingPrompts':
      if (!value.prompt) errors.push('writing prompt: prompt is required')
      if (!(value.minWords >= 0)) errors.push('writing prompt: minWords must not be negative')
      break
    case 'speakingPrompts':
      if (![1, 2, 3].includes(value.part)) errors.push('speaking prompt: part must be 1, 2 or 3')
      if (!value.prompt) errors.push('speaking prompt: prompt is required')
      break
    case 'writingAttempts':
      if (!value.promptId) errors.push('writing attempt: promptId is required')
      if (!(value.wordCount >= 0)) errors.push('writing attempt: wordCount must not be negative')
      break
    case 'speakingAttempts':
      if (!value.promptId) errors.push('speaking attempt: promptId is required')
      break
    case 'recallPrompts':
      if (!RECALL_KINDS.includes(value.kind)) errors.push('recall prompt: unknown kind')
      if (!value.prompt) errors.push('recall prompt: prompt is required')
      break
    case 'recallResponses':
      if (!value.promptId) errors.push('recall response: promptId is required')
      break
    case 'errors':
      if (!RECALL_SOURCE_TYPES.includes(value.sourceType)) errors.push('error: unknown source type')
      if (!ERROR_CATEGORIES.includes(value.category)) errors.push('error: unknown category')
      break
    case 'planItems':
      if (!isDate(value.date) && value.date !== '') errors.push('plan item: date must be YYYY-MM-DD')
      if (!SKILLS.includes(value.skill)) errors.push('plan item: unknown skill')
      if (!PLAN_KINDS.includes(value.kind)) errors.push('plan item: unknown kind')
      break
    case 'sessions':
      if (!(value.minutes >= 0)) errors.push('session: minutes must not be negative')
      break
    case 'answers':
      if (!value.questionId) errors.push('answer: questionId is required')
      break
    case 'cards':
      if (!MEMORY_KINDS.includes(value.kind)) errors.push('card: unknown kind')
      if (!value.front) errors.push('card: front is required')
      break
    case 'mockSessions':
      if (!['in_progress', 'finished'].includes(value.status)) errors.push('mock session: unknown status')
      if (!isObj(value.parts)) errors.push('mock session: parts must be an object')
      break
    default:
      break
  }
  return { ok: errors.length === 0, errors }
}

export class IeltsValidationError extends Error {
  constructor(kind, errors) {
    super(`${kind}: ${errors.join('; ')}`)
    this.name = 'IeltsValidationError'
    this.kind = kind
    this.errors = errors
  }
}

export function assertValidEntity(kind, value) {
  const result = validateEntity(kind, value)
  if (!result.ok) throw new IeltsValidationError(kind, result.errors)
  return value
}

export function normalizeAndValidate(kind, value) {
  return assertValidEntity(kind, normalizeEntity(kind, value))
}

// A compact shape check used by importers before a bulk write. It rejects
// incomplete questions instead of silently storing half a test.
export function validateTestForImport(test) {
  const normalized = normalizeTest(test)
  const result = validateEntity('tests', normalized)
  return { ok: result.ok, errors: result.errors, test: normalized }
}
