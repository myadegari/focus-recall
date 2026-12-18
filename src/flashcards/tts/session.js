// Plays a list of TTS items in order through any TtsEngine. Used by the review
// screen for auto-play, replay, and stop-on-next-card. All failures are swallowed
// and reported through onError so a broken voice never stops the session.
import { defaultEngine } from './engine.js'

export class TtsPlayer {
  constructor(engine = defaultEngine()) {
    this.engine = engine
    this.run = 0
    this.last = null
  }

  stop() {
    this.run++
    try { this.engine.stop() } catch {}
  }

  // items: [{ text, lang, rate }]; voice: selected voiceURI/name or ''.
  // Only the newest call plays; older calls stop at once.
  async play(items, { voice = '', onItem = null, onError = null } = {}) {
    const my = ++this.run
    try { this.engine.stop() } catch {}
    const list = (Array.isArray(items) ? items : []).filter(it => it && it.text)
    if (!list.length) return false
    this.last = list
    let played = false
    for (let i = 0; i < list.length; i++) {
      if (my !== this.run) return played
      const it = list[i]
      if (onItem) { try { onItem(i) } catch {} }
      let ok = false
      try {
        ok = await this.engine.speak(it.text, { lang: it.lang || 'en-US', rate: it.rate || 0.8, voice })
      } catch (e) {
        if (onError) { try { onError(e) } catch {} }
        ok = false
      }
      if (my !== this.run) return played
      if (ok) played = true
      else if (onError) { try { onError({ reason: 'speak-failed' }) } catch {} }
    }
    return played
  }

  replay(index = null, opts = {}) {
    const list = this.last || []
    if (!list.length) return Promise.resolve(false)
    const items = index == null || !list[index] ? list : [list[index]]
    return this.play(items, opts)
  }
}
