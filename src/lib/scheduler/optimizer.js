// FSRS parameter training with the official optimizer from the ts-fsrs project
// (@open-spaced-repetition/binding, the fsrs-rs code compiled to WASM).
// The review log is the input: one sequence per card, oldest review first.
// Our scheduler is FSRS-6 with day-based reviews and no short-term steps, so the
// trainer runs with modelVersion 'FSRS-6' and enableShortTerm false.
const DAY_MS = 86400000
export const WEIGHTS_LEN = 21

// Is this a usable FSRS-6 weight list? A bad list is ignored, never applied.
export const validWeights = w => Array.isArray(w) && w.length === WEIGHTS_LEN && w.every(x => Number.isFinite(+x))

const logTime = l => {
  const at = Date.parse(l?.review || l?.date || '')
  return Number.isFinite(at) ? at : 0
}

// Group the stored reviews by card and turn each card into one sequence of
// { rating, deltaT } steps. deltaT is the whole number of days since the review
// before it; the first one is 0, as the optimizer requires. Two reviews on the
// same day would give delta 0, which FSRS-6 without short-term steps cannot
// learn from, so the later one is dropped.
export function optimizerSequences(reviewLog) {
  const byCard = new Map()
  for (const l of Array.isArray(reviewLog) ? reviewLog : []) {
    const id = l?.itemId ?? l?.item
    const rating = Math.round(+l?.rating || 0)
    const at = logTime(l)
    if (id == null || !at || rating < 1 || rating > 4) continue
    if (!byCard.has(id)) byCard.set(id, [])
    byCard.get(id).push({ at, rating })
  }
  const sequences = []
  let reviews = 0
  for (const rows of byCard.values()) {
    rows.sort((a, b) => a.at - b.at)
    const seq = []
    let prevAt = 0
    for (const r of rows) {
      const days = prevAt ? Math.round((r.at - prevAt) / DAY_MS) : 0
      if (prevAt && days < 1) continue
      seq.push({ rating: r.rating, deltaT: days })
      prevAt = r.at
    }
    if (seq.length < 2) continue
    sequences.push(seq)
    reviews += seq.length
  }
  return { sequences, cards: sequences.length, reviews }
}

// Every review of a card after the first becomes one training item that carries
// the reviews before it, which is the shape the optimizer expects.
export function trainingItems(sequences) {
  const out = []
  for (const seq of sequences) {
    for (let k = 1; k < seq.length; k++) out.push(seq.slice(0, k + 1))
  }
  return out
}

// Load the WASM optimizer once. The module creates a shared memory (a few hundred
// megabytes) and worker threads, so it is only fetched when the user asks for
// training and it is torn down again right after the run.
const DISPOSE = Symbol.for('napi.rs.wasi.dispose')
let bindingPromise = null
const loadBinding = async () => {
  if (!bindingPromise) bindingPromise = (async () => {
    const [{ initOptimizer }, wasm, worker] = await Promise.all([
      import('@open-spaced-repetition/binding/dynamic-wasi'),
      import('@open-spaced-repetition/binding-wasm32-wasi/fsrs-binding.wasm32-wasi.wasm?url'),
      import('@open-spaced-repetition/binding-wasm32-wasi/wasi-worker-browser.mjs?worker'),
    ])
    return initOptimizer({ wasm: wasm.default, worker: () => new worker.default() })
  })().catch(e => { bindingPromise = null; throw e })
  return bindingPromise
}

// Train FSRS-6 weights from prepared sequences. onProgress gets (done, total).
export async function optimizeFsrs(sequences, { onProgress } = {}) {
  const binding = await loadBinding()
  try {
    const items = trainingItems(sequences).map(seq => new binding.FSRSBindingItem(
      seq.map(r => new binding.FSRSBindingReview(r.rating, r.deltaT))))
    const weights = await binding.computeParameters(items, {
      modelVersion: 'FSRS-6',
      enableShortTerm: false,
      numRelearningSteps: 0,
      progress: (done, total) => { onProgress?.(done, total) },
    })
    const out = Array.from(weights, Number)
    if (!validWeights(out)) throw new Error('The optimizer returned an unusable weight list.')
    return out
  } finally {
    // Give the workers and the shared memory back; the next run builds it again.
    bindingPromise = null
    try { await binding?.[DISPOSE]?.() } catch { /* nothing left to free */ }
  }
}
