// The title bar Tauri needs on Windows: the window is undecorated, so the app draws the drag
// strip and the three window buttons itself. Nothing renders in the browser preview.
// Caption buttons follow the native Windows frame: square, flush to the top-right corner,
// full title-bar height, with only the Close button turning red on hover.
import { useEffect, useState } from 'react'
import appIcon from '../../src-tauri/icons/32x32.png'
import { Button } from '../ui'

const Icon = ({ d }) => (
  <svg viewBox="0 0 10 10" aria-hidden="true" className="size-[10px]" fill="none" stroke="currentColor" strokeWidth="1" shapeRendering="crispEdges"><path d={d} /></svg>
)
const MIN = <Icon d="M0 5h10" />
const MAX = <Icon d="M0.5 0.5h9v9h-9z" />
const RESTORE = <Icon d="M0.5 2.5h7v7h-7zM2.5 2.5v-2h7v7h-2" />
const CLOSE = <Icon d="M0.5 0.5l9 9M9.5 0.5l-9 9" />

export default function TitleBar() {
  const win = typeof window != 'undefined' ? window.api?.win : null
  const [max, setMax] = useState(false)
  useEffect(() => {
    if (!win?.isMaximized) return
    let live = true
    const read = () => win.isMaximized().then(v => { if (live) setMax(!!v) }).catch(() => {})
    read()
    // The shell reports resize/focus; no polling timer.
    let off = null
    if (win.onResized) win.onResized(v => { if (live) setMax(!!v) }).then(u => { if (live) off = u; else u?.() }).catch(() => {})
    return () => { live = false; off?.() }
  }, [])
  if (!win) return null
  const btn = 'h-full w-[46px] shrink-0 rounded-none text-foreground/80 hover:bg-foreground/10 hover:text-foreground'
  return (
    // The shell itself toggles maximize on a double click of a drag region, so no handler here.
    // Overlaid rather than stacked: the rail is `fixed inset-y-0 h-svh`, so a title bar that took
    // layout space would still sit on top of it and push its footer past the window edge.
    // dir=ltr on purpose: Windows puts the title at the physical top-left and the caption buttons
    // at the physical top-right in every app, RTL or not. Without it the app's RTL direction flips
    // the row, so the buttons land top-left and the title top-right.
    <div data-tauri-drag-region dir="ltr" className="fixed inset-x-0 top-0 z-50 flex h-[38px] select-none items-center justify-between border-b border-sidebar-border bg-[var(--surface)] backdrop-blur-2xl backdrop-saturate-150">
      <div data-tauri-drag-region className="flex items-center gap-2 px-3">
        <img src={appIcon} alt="" className="size-4 shrink-0" draggable={false} />
        <span className="text-[0.75rem] font-medium tracking-[-.01em] text-muted-foreground">Focus Recall</span>
      </div>
      <div className="flex h-full items-stretch">
        <Button variant="ghost" className={btn} title="Minimize" aria-label="Minimize" onClick={() => win.minimize()}>{MIN}</Button>
        <Button variant="ghost" className={btn} title={max ? 'Restore' : 'Maximize'} aria-label={max ? 'Restore' : 'Maximize'} onClick={() => { win.toggleMaximize(); setMax(v => !v) }}>{max ? RESTORE : MAX}</Button>
        <Button variant="ghost" className={btn + ' hover:bg-[#e81123] hover:text-white'} title="Close" aria-label="Close" onClick={() => win.close()}>{CLOSE}</Button>
      </div>
    </div>
  )
}
