// Active-recall helpers. These are deliberately pure so the session UI and tests
// can use the same deterministic interleaving rules.
export const RECALL_TIME_LIMITS = {
  'short-answer': 0,
  'free-recall': 0,
  'teach-back': 0,
  'timed-quiz': 90,
}

export const RECALL_KIND_LABEL_KEYS = {
  'short-answer': 'recallShortAnswer',
  'free-recall': 'recallFreeRecall',
  'teach-back': 'recallTeachBack',
  'timed-quiz': 'recallTimedQuiz',
}

export function recallTimeLimit(prompt) {
  return Number(RECALL_TIME_LIMITS[prompt?.kind]) || 0
}

export function shuffle(items, random = Math.random) {
  const copy = [...(items || [])]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

// Pick a small mixed session. The next item prefers a different kind or topic
// from the previous one, which is the basic interleaving rule.
export function pickInterleaved(prompts, { limit = 5, random = Math.random } = {}) {
  const pool = shuffle(prompts, random)
  const out = []
  while (out.length < limit && pool.length) {
    const previous = out[out.length - 1]
    const previousSignature = previous ? `${previous.kind}:${previous.tags?.[0] || ''}` : ''
    const index = pool.findIndex(candidate => `${candidate.kind}:${candidate.tags?.[0] || ''}` !== previousSignature)
    const picked = pool.splice(index >= 0 ? index : 0, 1)[0]
    if (picked) out.push(picked)
  }
  return out
}

export function recallStats(responses = []) {
  const list = responses.filter(response => response && response.selfScore != null)
  if (!list.length) return { count: 0, average: null }
  return {
    count: list.length,
    average: list.reduce((sum, response) => sum + (Number(response.selfScore) || 0), 0) / list.length,
  }
}

export default { recallTimeLimit, shuffle, pickInterleaved, recallStats, RECALL_TIME_LIMITS }
