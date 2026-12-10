// The app's one content transition: content fades and blurs into the app background, then the
// new content fades in and unblurs out of it. Pages and tab panels use the same motion.
import { flushSync } from 'react-dom'
import { motion } from 'framer-motion'

export const EASE = [.22, 1, .36, 1]

// Whether the window can draw at all. A minimised or hidden window produces no frames, and a view
// transition started there never finishes: the shell reports its real state, so a hidden window
// swaps instantly instead of leaving a frozen transition behind.
let visible = typeof document == 'undefined' || document.visibilityState != 'hidden'

// View transitions snapshot the old content out of the layout instead of keeping a second copy
// of it in the DOM, so the swap stays a single tree (no duplicate text, no layout jump).
export const vt = () => typeof document != 'undefined' && typeof document.startViewTransition == 'function' && visible
  && !(typeof window != 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)

// One swap at a time: a request made while a transition is still playing waits for it to finish
// (only the latest one is kept), so two animations never overlap.
let playing = false, queued = null, inflight = null

// The destination each region is showing, or is already on its way to. A request for the same one
// is dropped: that is the duplicate a tab trigger fires (mousedown and focus) and a second click
// on the page you are already on. Comparing rendered markup instead would be a guess — identical
// HTML is a coincidence, and any incidental attribute churn reads as a change.
const target = { page: null, tab: null }

// Tell the swap what a region is actually showing, once it has rendered: a page reached some
// other way still knows its own destination, so clicking it again stays a no-op.
export const shown = (kind, key) => { target[kind] = key }

// Only the region that actually changes gets a snapshot name; a nested name would be cut out of
// its parent's snapshot (a hole that shows the new content unfaded), and naming the whole page
// for a tab change would fade the header too.
const name = kind => {
  const set = (sel, value) => document.querySelectorAll(sel).forEach(el => { el.style.viewTransitionName = value })
  const tab = kind == 'tab'
  set('[data-page-root]', tab ? 'none' : 'page')
  set('[data-tab-panel]', tab ? 'tab' : 'none')
}

const finish = s => {
  if (s.done) return
  s.done = true
  // the browser can abort a transition (another one starting, the window going away): the swap
  // must still happen, so apply it without animation instead of dropping it
  if (!s.applied) s.fn()
  if (inflight !== s) return
  inflight = null
  playing = false
  name('page')
  const next = queued
  queued = null
  if (next) next()
}

const play = (fn, kind, key) => {
  const s = { fn, applied: false, done: false, skip: null }
  inflight = s
  playing = true
  target[kind] = key
  name(kind)
  const t = document.startViewTransition(() => new Promise(done => {
    flushSync(() => { s.applied = true; fn() })
    name(kind)  // the new nodes were just mounted and need the same name
    done()
  }))
  s.skip = () => { try { t.skipTransition() } catch {} }
  t.finished.then(() => finish(s), () => finish(s))
}

const setVisible = v => {
  if (v == visible) return
  visible = v
  if (v) return
  // a transition can not finish while nothing is drawing: drop it and release the queue now,
  // rather than leaving every later swap waiting on a promise that never settles
  const s = inflight
  if (s) { s.skip?.(); finish(s) }
}

if (typeof window != 'undefined') {
  if (window.api?.onWindowVisible) {
    window.api.onWindowVisible(setVisible)
    window.api.windowVisible?.().then?.(setVisible)
  } else if (typeof document != 'undefined') {
    document.addEventListener('visibilitychange', () => setVisible(document.visibilityState != 'hidden'))
  }
}

// Change what is on screen inside a view transition so the old content can animate out.
// `kind` is 'page' for a whole page change, 'tab' for a tab panel inside a page, and `key` names
// the destination so the same one is only ever requested once.
export const swapContent = (fn, kind = 'page', key = null) => {
  if (key != null && key === target[kind]) return
  if (!vt()) { target[kind] = key; return fn() }
  if (playing) return void (queued = () => swapContent(fn, kind, key))
  play(fn, kind, key)
}

// Mount a new one with a fresh `key` to play it. `still` starts the element at its final look,
// for content the browser's view transition is already animating (both sides at once).
export const Swap = ({ children, className, style, still, ...rest }) => (
  <motion.div {...rest} className={className} style={style} initial={still ? false : { opacity: 0, filter: 'blur(8px)' }}
    animate={{ opacity: 1, filter: 'blur(0px)' }} transition={{ duration: .46, ease: EASE }}>{children}</motion.div>
)
