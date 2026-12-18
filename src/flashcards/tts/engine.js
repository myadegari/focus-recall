// TTS layer behind one small interface:
//   speak(text, { lang, rate, voice }) -> Promise<boolean>
//   stop()
//   listVoices() -> [{ name, lang, voiceURI, localService, default }]
// The first engine uses Web Speech (speechSynthesis). A future offline neural
// engine (for example Piper) only has to implement the same three methods and
// be returned by createEngine(kind) below.

const norm = l => String(l || '').replace(/_/g, '-').toLowerCase()

// Pick the best installed voice for a language. Exact en-US wins; then a local
// voice (works offline), then natural/neural names, then the system default.
export function pickVoice(voices, lang = 'en-US') {
  const want = norm(lang)
  const list = (Array.isArray(voices) ? voices : []).filter(v => v && v.lang)
  if (!list.length) return null
  const base = want.split('-')[0]
  const score = v => {
    const l = norm(v.lang)
    let s = 0
    if (l === want) s += 100
    else if (l.startsWith(base + '-')) s += 40
    else if (l === base) s += 20
    else return -1
    if (v.localService) s += 12
    if (/natural|neural|premium|enhanced|aria|jenny|guy/i.test(v.name || '')) s += 8
    if (v.default) s += 2
    return s
  }
  let best = null, bs = -1
  for (const v of list) {
    const s = score(v)
    if (s > bs) { best = v; bs = s }
  }
  return bs >= 0 ? best : null
}

export const hasLanguageVoice = (voices, lang = 'en-US') => !!pickVoice(voices, lang)

export class WebSpeechEngine {
  constructor({ synth = null, Utterance = null } = {}) {
    this.kind = 'web-speech'
    this.synth = synth || (typeof window !== 'undefined' ? window.speechSynthesis : null)
    this.Utterance = Utterance || (typeof window !== 'undefined' ? window.SpeechSynthesisUtterance : null)
    this.token = 0
  }

  available() { return !!(this.synth && this.Utterance) }

  listVoices() {
    try { return this.synth ? (this.synth.getVoices() || []) : [] } catch { return [] }
  }

  stop() {
    this.token++
    try { this.synth?.cancel?.() } catch {}
  }

  // Resolve true when the utterance finished, false when it failed or was stopped.
  // Errors never reject: TTS must never break a review session.
  speak(text, { lang = 'en-US', rate = 0.8, voice = null } = {}) {
    const clean = String(text == null ? '' : text).trim()
    if (!clean || !this.available()) return Promise.resolve(false)
    const my = ++this.token
    return new Promise(resolve => {
      try {
        const u = new this.Utterance(clean)
        u.lang = String(lang || 'en-US').replace(/_/g, '-')
        if (Number.isFinite(+rate) && +rate > 0) u.rate = Math.min(3, Math.max(0.25, +rate))
        const voices = this.listVoices()
        const chosen = voice ? (voices.find(v => v.voiceURI === voice || v.name === voice) || pickVoice(voices, u.lang)) : pickVoice(voices, u.lang)
        if (chosen) u.voice = chosen
        let done = false
        const end = ok => { if (done) return; done = true; resolve(ok && my === this.token) }
        u.onend = () => end(true)
        u.onerror = () => end(false)
        this.synth.speak(u)
      } catch { resolve(false) }
    })
  }
}

// Placeholder for a future offline neural engine (Piper): same interface, not implemented yet.
export class PiperEngine {
  constructor() { this.kind = 'piper' }
  available() { return false }
  listVoices() { return [] }
  stop() {}
  speak() { return Promise.resolve(false) }
}

export function createEngine(kind = 'web-speech', opts = {}) {
  return kind === 'piper' ? new PiperEngine(opts) : new WebSpeechEngine(opts)
}

let shared = null
export const defaultEngine = () => (shared || (shared = createEngine('web-speech')))
