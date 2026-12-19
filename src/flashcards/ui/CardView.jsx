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

export default function CardView({ html = '', css = '', media = [], playing = -1, onTts, dark = false, className = '' }) {
  const host = useRef(null)
  const cb = useRef(onTts)
  cb.current = onTts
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
      const b = e.target?.closest?.('.fc-tts')
      if (!b) return
      e.preventDefault()
      e.stopPropagation()
      cb.current?.(+b.dataset.ttsIndex)
    }
    root.addEventListener('click', onClick)
    return () => root.removeEventListener('click', onClick)
  }, [html, css, media, dark])
  useEffect(() => {
    const root = host.current?.shadowRoot
    if (!root) return
    root.querySelectorAll('.fc-tts').forEach(b => b.classList.toggle('playing', +b.dataset.ttsIndex === +playing))
  }, [playing, html])
  return <div ref={host} dir="ltr" lang="en" className={className} />
}
