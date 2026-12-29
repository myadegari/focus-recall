import { describe, it, expect } from 'vitest'
import { base64ToBytes } from './repository.js'
import {
  POKKA_VOICES, asrReady, float32ToBase64, mixToMono, speechConfig, speechSummary,
  synthesizeSpeech, transcribeAudio, ttsReady,
} from './speech.js'

describe('local speech engines client', () => {
  it('fills missing settings with safe defaults', () => {
    expect(speechConfig({})).toMatchObject({ ttsEngine: 'browser', asrEnabled: false, asrLang: 'en' })
    expect(POKKA_VOICES.some(voice => voice.id === 'fa')).toBe(true)
  })

  it('serializes f32 samples as little-endian base64', () => {
    const encoded = float32ToBase64(new Float32Array([0.5, -0.25, 1]))
    const bytes = base64ToBytes(encoded)
    expect(bytes).toHaveLength(12)
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    expect(view.getFloat32(0, true)).toBeCloseTo(0.5)
    expect(view.getFloat32(4, true)).toBeCloseTo(-0.25)
    expect(view.getFloat32(8, true)).toBeCloseTo(1)
  })

  it('mixes channels into mono', () => {
    const mono = mixToMono([new Float32Array([1, 0]), new Float32Array([0, 1, 1])])
    expect(Array.from(mono)).toEqual([0.5, 0.5, 0.5])
  })

  it('summarizes word timings into speaking metrics', () => {
    const summary = speechSummary([
      { text: 'Hello', start: 0, end: 0.5 },
      { text: 'there', start: 1.0, end: 1.5 },
      { text: 'now', start: 1.6, end: 2.0 },
    ], 2)
    expect(summary).toMatchObject({ words: 3, wordsPerMinute: 90, pauseSec: 0.5, longestPauseSec: 0.5 })
    expect(speechSummary([], 5)).toMatchObject({ words: 0, wordsPerMinute: 0 })
  })

  it('only reports an engine ready when it is fully configured', () => {
    const config = {
      ttsEngine: 'pokka', pokkaHelper: 'C:/bin/pokka-tts.exe', pokkaBundle: 'C:/models/pokka',
      asrEnabled: true, asrHelper: 'C:/bin/tinyasr-cli.exe', asrModel: 'C:/models/en-fa.tzf', asrVad: 'C:/models/silero_vad.onnx',
    }
    expect(ttsReady(config)).toBe(false) // no desktop bridge in this test environment
    expect(asrReady(config)).toBe(false)
    const previous = window.api
    window.api = { speech: {} }
    try {
      expect(ttsReady(config)).toBe(true)
      expect(asrReady(config)).toBe(true)
      expect(ttsReady({ ...config, pokkaBundle: '' })).toBe(false)
      expect(asrReady({ ...config, asrEnabled: false })).toBe(false)
    } finally {
      window.api = previous
    }
  })

  it('refuses to call the bridge when the engine is not configured', async () => {
    await expect(transcribeAudio(new Blob(['x']), { asrEnabled: false })).rejects.toThrow('enable local transcription')
    await expect(synthesizeSpeech('hello', { ttsEngine: 'browser' })).rejects.toThrow('not configured')
  })
})
