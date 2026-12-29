// Client for the optional local speech engines:
//   - Pokka (text to speech), a separate Apache-2.0 helper process
//   - TinyASR (speech to text), a separate GPL-3.0 helper process
// The app only talks to them through window.api.speech, so the browser preview
// keeps working and the desktop build has no hard dependency on their models.
import { base64ToBytes, bytesToBase64 } from './repository'

export const SPEECH_DEFAULTS = {
  ttsEngine: 'browser',
  asrEnabled: false,
  pokkaHelper: '', pokkaBundle: '', pokkaVoice: 'en-us-f', pokkaBackend: 'cpu', pokkaQ8Flow: false,
  asrHelper: '', asrModel: '', asrVad: '', asrLang: 'en',
}

export const POKKA_VOICES = [
  { id: 'en-us-f', label: 'English (US) — Female' },
  { id: 'en-us-f2', label: 'English (US) — Female 2' },
  { id: 'en-us-m', label: 'English (US) — Male' },
  { id: 'en-gb-f', label: 'English (GB) — Female' },
  { id: 'en-gb-m', label: 'English (GB) — Male' },
  { id: 'en-au-m', label: 'English (AU) — Male' },
  { id: 'fa', label: 'Persian — Female' },
]

export function speechConfig(cfg) {
  return { ...SPEECH_DEFAULTS, ...(cfg && typeof cfg == 'object' ? cfg : {}) }
}

export function speechBridge() {
  return typeof window != 'undefined' ? window.api?.speech : null
}

export function speechClientAvailable() {
  return !!speechBridge()
}

export function ttsReady(config) {
  const cfg = speechConfig(config)
  return cfg.ttsEngine === 'pokka' && !!cfg.pokkaHelper && !!cfg.pokkaBundle && !!speechBridge()
}

export function asrReady(config) {
  const cfg = speechConfig(config)
  return !!cfg.asrEnabled && !!cfg.asrHelper && !!cfg.asrModel && !!cfg.asrVad && !!speechBridge()
}

// f32 samples to base64 little-endian bytes, the shape speech_run_asr expects.
export function float32ToBase64(samples) {
  const input = samples instanceof Float32Array ? samples : new Float32Array(samples || [])
  const bytes = new Uint8Array(input.length * 4)
  const view = new DataView(bytes.buffer)
  for (let i = 0; i < input.length; i++) view.setFloat32(i * 4, input[i], true)
  return bytesToBase64(bytes)
}

// Average any number of channels into one mono track.
export function mixToMono(channels) {
  const list = (channels || []).filter(Boolean)
  if (!list.length) return new Float32Array(0)
  const length = Math.max(...list.map(channel => channel.length))
  const out = new Float32Array(length)
  for (let i = 0; i < length; i++) {
    let sum = 0
    for (const channel of list) sum += channel[i] || 0
    out[i] = sum / list.length
  }
  return out
}

// Decode a recorded blob and render it as 16 kHz mono float samples, which is
// what TinyASR accepts.
export async function decodeMono16k(blob) {
  const Ctx = typeof window != 'undefined' && (window.AudioContext || window.webkitAudioContext)
  const Offline = typeof window != 'undefined' && (window.OfflineAudioContext || window.webkitOfflineAudioContext)
  if (!Ctx || !Offline) throw new Error('audio decoding is not available in this environment')
  const buffer = await blob.arrayBuffer()
  const context = new Ctx()
  let decoded
  try {
    decoded = await new Promise((resolve, reject) => context.decodeAudioData(buffer, resolve, reject))
  } finally {
    context.close?.()
  }
  const mono = mixToMono(Array.from({ length: decoded.numberOfChannels }, (_, index) => decoded.getChannelData(index)))
  const length = Math.max(1, Math.ceil(decoded.duration * 16000))
  const offline = new Offline(1, length, 16000)
  const source = offline.createBufferSource()
  const target = offline.createBuffer(1, mono.length, decoded.sampleRate)
  target.copyToChannel(mono, 0)
  source.buffer = target
  source.connect(offline.destination)
  source.start(0)
  const rendered = await offline.startRendering()
  return rendered.getChannelData(0).slice()
}

export async function transcribeAudio(blob, config) {
  const cfg = speechConfig(config)
  if (!asrReady(cfg)) throw new Error('enable local transcription and set the engine files first')
  const samples = await decodeMono16k(blob)
  const result = await speechBridge().runAsr({
    helper: cfg.asrHelper, model: cfg.asrModel, vad: cfg.asrVad,
    language: cfg.asrLang || 'en', samples: float32ToBase64(samples), beam: 4, threads: 2,
  })
  if (!result?.ok) throw new Error(result?.error || 'transcription failed')
  return result
}

export async function synthesizeSpeech(text, config) {
  const cfg = speechConfig(config)
  if (!ttsReady(cfg)) throw new Error('the local text-to-speech engine is not configured')
  const result = await speechBridge().runTts({
    helper: cfg.pokkaHelper, bundle: cfg.pokkaBundle, text: String(text || ''),
    language: cfg.pokkaVoice === 'fa' ? 'fa' : 'en',
    voice: cfg.pokkaVoice || '', backend: cfg.pokkaBackend || 'cpu', q8Flow: !!cfg.pokkaQ8Flow,
  })
  if (!result?.ok) throw new Error(result?.error || 'synthesis failed')
  const bytes = base64ToBytes(result.data)
  return { url: URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' })), mime: 'audio/wav' }
}

// Light, explainable speaking metrics: word count, speaking rate and pauses.
// These describe the transcript timings; they are not a pronunciation score.
export function speechSummary(words = [], durationSec = 0) {
  const list = (words || []).filter(word => word && Number.isFinite(word.start) && Number.isFinite(word.end))
  if (!list.length) {
    return { words: 0, durationSec: Number(durationSec) || 0, wordsPerMinute: 0, pauseSec: 0, longestPauseSec: 0 }
  }
  let pauseSec = 0
  let longestPauseSec = 0
  for (let index = 1; index < list.length; index++) {
    const gap = list[index].start - list[index - 1].end
    if (gap > 0.15) {
      pauseSec += gap
      longestPauseSec = Math.max(longestPauseSec, gap)
    }
  }
  const total = Number(durationSec) || list[list.length - 1].end || 0
  return {
    words: list.length,
    durationSec: Math.round(total * 10) / 10,
    wordsPerMinute: total > 0 ? Math.round((list.length / total) * 60) : 0,
    pauseSec: Math.round(pauseSec * 10) / 10,
    longestPauseSec: Math.round(longestPauseSec * 10) / 10,
  }
}
