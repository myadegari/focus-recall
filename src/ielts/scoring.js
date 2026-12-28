// Reading/Listening scoring. The conversion tables are the commonly published
// approximate IELTS raw-to-band tables; short or custom tests are scaled to 40
// first and the UI marks the result as an estimate.

export const RAW_TOTAL = 40

const THRESHOLDS = {
  listening: [
    [39, 9], [37, 8.5], [35, 8], [32, 7.5], [30, 7], [26, 6.5], [23, 6],
    [18, 5.5], [16, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5],
    [2, 2], [1, 1.5], [0, 0],
  ],
  readingAcademic: [
    [39, 9], [37, 8.5], [35, 8], [33, 7.5], [30, 7], [27, 6.5], [23, 6],
    [19, 5.5], [15, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5],
    [2, 2], [1, 1.5], [0, 0],
  ],
  readingGeneral: [
    [40, 9], [39, 8.5], [38, 8], [37, 7.5], [36, 7], [34, 6.5], [32, 6],
    [30, 5.5], [27, 5], [24, 4.5], [19, 4], [15, 3.5], [12, 3], [8, 2.5],
    [5, 2], [2, 1.5], [1, 1], [0, 0],
  ],
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value))

export function normalizeAnswerText(value) {
  return String(value ?? '')
    .replace(/[۰-۹]/g, digit => '۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))
    .replace(/[٠-٩]/g, digit => '٠١٢٣٤٥٦٧٨٩'.indexOf(digit))
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

const TRUTH_VARIANTS = {
  true: ['true', 't', 'yes', 'y'],
  false: ['false', 'f', 'no', 'n'],
  'not given': ['not given', 'notgiven', 'ng', 'not mentioned'],
  yes: ['yes', 'y', 'true', 't'],
  no: ['no', 'n', 'false', 'f'],
}

export function isAnswerCorrect(question, value) {
  if (value == null) return false
  const given = Array.isArray(value) ? value.map(normalizeAnswerText) : normalizeAnswerText(value)
  if (Array.isArray(given) ? !given.length || given.every(v => !v) : !given) return false
  const answers = [question?.answer, ...(question?.acceptedAnswers || [])]
    .filter(item => item != null && item !== '')
    .map(item => Array.isArray(item) ? item.map(normalizeAnswerText) : normalizeAnswerText(item))
  if (Array.isArray(given)) {
    return answers.some(expected => Array.isArray(expected) && expected.length === given.length
      && expected.every((item, index) => item === given[index]))
  }
  if (answers.includes(given)) return true
  const variant = TRUTH_VARIANTS[given]
  if (variant) return answers.some(expected => variant.includes(expected))
  // A completion answer may be written with an optional article; keep the
  // comparison strict enough that a different content word never passes.
  const withoutArticle = given.replace(/^(a|an|the)\s+/, '')
  return answers.some(expected => !Array.isArray(expected)
    && (expected === given || expected.replace(/^(a|an|the)\s+/, '') === withoutArticle))
}

function tableFor({ skill, format }) {
  if (skill === 'listening') return THRESHOLDS.listening
  return format === 'general' ? THRESHOLDS.readingGeneral : THRESHOLDS.readingAcademic
}

export function bandForRaw(skill, raw, total = RAW_TOTAL, format = 'academic') {
  const safeTotal = Math.max(0, Number(total) || 0)
  const safeRaw = clamp(Number(raw) || 0, 0, safeTotal)
  const scaled = safeTotal > 0 ? clamp(Math.round(safeRaw / safeTotal * RAW_TOTAL), 0, RAW_TOTAL) : 0
  const table = tableFor({ skill, format })
  for (const [minimum, band] of table) {
    if (scaled >= minimum) return band
  }
  return 0
}

export function rawBandTable(skill, format = 'academic') {
  return Array.from({ length: RAW_TOTAL + 1 }, (_, raw) => ({ raw, band: bandForRaw(skill, raw, RAW_TOTAL, format) }))
}

export function flattenQuestions(test) {
  const out = []
  for (const section of test?.sections || []) {
    for (const question of section.questions || []) {
      out.push({ ...question, sectionId: section.id, sectionPart: section.part })
    }
  }
  return out
}

export function answerValue(answer) {
  if (answer == null) return ''
  if (typeof answer === 'object' && !Array.isArray(answer) && 'value' in answer) return answer.value
  return answer
}

export function gradeAttempt(test, answerMap = {}) {
  const questions = flattenQuestions(test)
  const byType = {}
  let rawScore = 0
  let totalPoints = 0
  const answers = []
  for (const question of questions) {
    const questionId = question.id
    const value = answerValue(answerMap[questionId] ?? '')
    const correct = isAnswerCorrect(question, value)
    const points = Number(question.points) > 0 ? Number(question.points) : 1
    totalPoints += points
    if (correct) rawScore += points
    const bucket = byType[question.type] || (byType[question.type] = { correct: 0, total: 0, points: 0, maxPoints: 0 })
    bucket.total += 1
    bucket.maxPoints += points
    if (correct) { bucket.correct += 1; bucket.points += points }
    answers.push({
      questionId,
      value,
      correct,
      timeSec: Number(answerMap[questionId]?.timeSec) || 0,
      flagged: !!answerMap[questionId]?.flagged,
      errorReason: '',
    })
  }
  const totalQuestions = questions.length
  const band = totalQuestions ? bandForRaw(test?.skill === 'listening' ? 'listening' : 'reading', rawScore, totalPoints, test?.format) : 0
  return {
    rawScore,
    totalPoints,
    totalQuestions,
    band,
    scoredRaw: totalPoints ? clamp(Math.round(rawScore / totalPoints * RAW_TOTAL), 0, RAW_TOTAL) : 0,
    scaled: totalPoints !== RAW_TOTAL,
    byType,
    answers,
  }
}

export function attemptSummary(test, attemptOrResult) {
  const result = attemptOrResult?.byType ? attemptOrResult : gradeAttempt(test, attemptOrResult?.answers || {})
  return {
    ...result,
    testId: test?.id,
    title: test?.title,
    skill: test?.skill,
  }
}
