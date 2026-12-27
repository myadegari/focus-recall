// One card face. The HTML and the note type's CSS live in a shadow root, so the
// card looks the way its Anki model says and never changes the app's own style.
// The card content is always left-to-right (English), even inside the RTL app.
// In dark mode the card gets Anki's `nightMode` class and a matching dark
// override, so a deck with a white background does not stay white.
import { useEffect, useRef } from 'react'
import { resolveMedia } from '../anki-format/media.js'

const BASE_CSS = `
:host { display: block; text-align: start; }
.card { margin: 0; }
.card img { max-width: 100%; height: auto; }
.fc-tts { cursor: pointer; border: 1px solid color-mix(in srgb, currentColor 22%, transparent); background: transparent; color: inherit; border-radius: 999px; padding: 1px 7px; font-size: 0.8em; line-height: 1.5; margin-inline: 3px; vertical-align: middle; }
.fc-tts:hover { background: color-mix(in srgb, currentColor 10%, transparent); }
.fc-tts.playing { background: color-mix(in srgb, currentColor 18%, transparent); }
.fc-hint { opacity: 0.85; margin: 4px 0; }
.fc-type { font: inherit; padding: 4px 8px; border-radius: 6px; border: 1px solid color-mix(in srgb, currentColor 30%, transparent); background: transparent; color: inherit; }
.fc-type-result.ok { color: #16803c; }
.fc-type-result.bad { color: #b42318; }
.cloze { font-weight: bold; color: #2563eb; }
.fc-media-audio { max-width: 100%; }
`

// Appended after the note type's own CSS: `.card.nightMode` has a higher
// specificity than `.card`, so a white background from the deck yields to the
// app theme. Zero-specificity defaults only fill in when the deck has none.
const DARK_CSS = `
.card.nightMode { color: #ececf0; background-color: transparent; }
.card.nightMode a { color: #7cb8ff; }
:where(.card.nightMode) .cloze { color: #8ab4f8; }
:where(.card.nightMode) hr { border-color: rgba(255, 255, 255, 0.18); }
:where(.card.nightMode) .fc-type-result.ok { color: #4ade80; }
:where(.card.nightMode) .fc-type-result.bad { color: #f87171; }
`

export default function CardView({ html = '', css = '', media = [], playing = -1, onTts, onTyped, autoPlayMedia = false, dark = false, className = '' }) {
  const host = useRef(null)
  const cb = useRef(onTts)
  cb.current = onTts
  const typedCb = useRef(onTyped)
  typedCb.current = onTyped
  useEffect(() => {
    const el = host.current
    if (!el) return
    const root = el.shadowRoot || el.attachShadow({ mode: 'open' })
    const style = document.createElement('style')
    style.textContent = `${BASE_CSS}\n${css || ''}\n${dark ? DARK_CSS : ''}`
    const box = document.createElement('div')
    box.className = dark ? 'card nightMode' : 'card'
    box.innerHTML = resolveMedia(html, media, { player: true })
    root.replaceChildren(style, box)
    let stopped = false
    const audios = autoPlayMedia
      ? [...box.querySelectorAll('audio')].filter(a => !a.closest('[data-frontside]') && typeof a.play === 'function')
      : []
    if (audios.length) {
      // Play the card's own sounds in order. FrontSide audio is excluded so
      // revealing the answer does not replay the question's sound.
      ;(async () => {
        for (const audio of audios) {
          if (stopped) return
          await new Promise(resolve => {
            const done = () => { audio.removeEventListener('ended', done); audio.removeEventListener('error', done); resolve() }
            audio.addEventListener('ended', done)
            audio.addEventListener('error', done)
            try {
              const started = audio.play()
              if (started?.catch) started.catch(done)
            } catch { done() }
          })
        }
      })()
    }
    const onClick = e => {
      const hint = e.target?.closest?.('a.hint')
      if (hint) {
        e.preventDefault()
        e.stopPropagation()
        const id = hint.dataset.hint
        const div = id ? root.getElementById(id) : null
        if (div) { hint.style.display = 'none'; div.style.display = 'block' }
        return
      }
      const link = e.target?.closest?.('a')
      if (link) {
        const href = link.getAttribute('href') || ''
        if (!href.startsWith('#')) {
          e.preventDefault()
          if (/^(https?:|mailto:)/i.test(href)) {
            if (window.api?.openExternal) window.api.openExternal(href)
            else window.open(href, '_blank', 'noopener,noreferrer')
          }
        }
        return
      }
      const b = e.target?.closest?.('.fc-tts')
      if (!b) return
      e.preventDefault()
      e.stopPropagation()
      cb.current?.(+b.dataset.ttsIndex)
    }
    root.addEventListener('click', onClick)
    const onInput = e => {
      const input = e.target
      if (input?.classList?.contains?.('fc-type')) typedCb.current?.(input.dataset.field || '', input.value)
    }
    root.addEventListener('input', onInput)
    return () => {
      stopped = true
      for (const audio of audios) { try { audio.pause() } catch {} }
      root.removeEventListener('click', onClick); root.removeEventListener('input', onInput)
    }
  }, [html, css, media, dark, autoPlayMedia])
  useEffect(() => {
    const root = host.current?.shadowRoot
    if (!root) return
    root.querySelectorAll('.fc-tts').forEach(b => b.classList.toggle('playing', +b.dataset.ttsIndex === +playing))
  }, [playing, html])
  return <div ref={host} dir="ltr" lang="en" className={className} />
}
