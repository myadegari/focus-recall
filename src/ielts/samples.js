import { readingTest, listeningTest, writingPrompts, speakingPrompts, recallPrompts } from './fixtures/phase0.js'
import listeningAudioUrl from './fixtures/audio/phase0-listening.wav?url'
import { normalizeEntity } from './model'
import { ieltsRepository } from './repository'

// Synthetic Phase 0 content, imported only when the user asks for it. It is
// intentionally not shipped as a hidden database: real IELTS material should
// come from the user's own licensed sources.
export async function loadSampleContent() {
  const tests = [readingTest, listeningTest].map(test => normalizeEntity('tests', test))
  for (const test of tests) {
    const result = await ieltsRepository.put('tests', test.id, test)
    if (!result?.ok) return result || { ok: false, error: 'Could not import a sample test' }
  }
  for (const prompt of writingPrompts.map(prompt => normalizeEntity('writingPrompts', prompt))) {
    const result = await ieltsRepository.put('writingPrompts', prompt.id, prompt)
    if (!result?.ok) return result || { ok: false, error: 'Could not import a sample writing prompt' }
  }
  for (const prompt of speakingPrompts.map(prompt => normalizeEntity('speakingPrompts', prompt))) {
    const result = await ieltsRepository.put('speakingPrompts', prompt.id, prompt)
    if (!result?.ok) return result || { ok: false, error: 'Could not import a sample speaking prompt' }
  }
  for (const prompt of recallPrompts.map(prompt => normalizeEntity('recallPrompts', prompt))) {
    const result = await ieltsRepository.put('recallPrompts', prompt.id, prompt)
    if (!result?.ok) return result || { ok: false, error: 'Could not import a sample recall prompt' }
  }
  try {
    if (typeof fetch === 'function') {
      const response = await fetch(listeningAudioUrl)
      if (response.ok) {
        const bytes = new Uint8Array(await response.arrayBuffer())
        await ieltsRepository.assetImport({
          id: 'phase0-audio-listening', name: 'phase0-listening.wav', mime: 'audio/wav', bytes,
        })
      }
    }
  } catch { /* the sample text still works without audio */ }
  return {
    ok: true,
    tests: tests.length,
    writingPrompts: writingPrompts.length,
    speakingPrompts: speakingPrompts.length,
    recallPrompts: recallPrompts.length,
  }
}
