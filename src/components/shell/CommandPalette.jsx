// The one search of the app: a palette over pages and every stored thing.
// Type, walk the list with the arrow keys, press Enter. Escape leaves.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Kbd } from '../ui/kbd'
import { Button, Input, cn } from '../../ui'

export default function CommandPalette({ open, onClose, groups, query, setQuery, tr }) {
  const [i, setI] = useState(0), input = useRef(null)
  const dialog = useRef(null), prevFocus = useRef(null)
  const rows = groups.flatMap(g => g.items.map(it => ({ ...it, group: g.title })))
  useEffect(() => { if (!open) return
    prevFocus.current = document.activeElement
    setI(0)
    const t = setTimeout(() => input.current?.focus(), 30)
    return () => { clearTimeout(t); prevFocus.current?.focus?.() } }, [open])
  useEffect(() => { setI(0) }, [query])
  useEffect(() => { if (open) dialog.current?.querySelector('[data-active="true"]')?.scrollIntoView?.({ block: 'nearest' }) }, [i, open])
  if (!open) return null
  const run = it => { if (!it) return; onClose(); it.run() }
  const key = e => {
    if (e.key == 'Escape') { e.preventDefault(); return onClose() }
    if (e.key == 'ArrowDown') { e.preventDefault(); return setI(v => Math.min(rows.length - 1, v + 1)) }
    if (e.key == 'ArrowUp') { e.preventDefault(); return setI(v => Math.max(0, v - 1)) }
    if (e.key == 'Enter') { e.preventDefault(); return run(rows[i]) }
  }
  const trapTab = e => {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); return }
    if (e.key != 'Tab') return
    const root = dialog.current
    if (!root) return
    const items = [...root.querySelectorAll('button:not([disabled]),input:not([disabled]),[href]')]
    if (!items.length) return
    const first = items[0], last = items[items.length - 1]
    if (e.shiftKey && (document.activeElement === first || !root.contains(document.activeElement))) {
      e.preventDefault(); last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault(); first.focus()
    }
  }
  // Portalled to the body: no transformed ancestor can cut the overlay short.
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-start justify-center bg-[rgb(0_0_0/.28)] px-4 pt-[11vh] backdrop-blur-[2px]" onMouseDown={onClose}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-label={tr('searchPh')} onMouseDown={e => e.stopPropagation()} onKeyDown={trapTab}
        className="w-full max-w-[34rem] overflow-hidden rounded-[18px] bg-popover text-popover-foreground shadow-overlay ring-1 ring-border/70">
        <div className="flex items-center gap-2.5 border-b border-border/60 px-4">
          <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
            <circle cx="9" cy="9" r="5.25" /><path d="M13 13l3.5 3.5" /></svg>
          <Input ref={input} value={query} onChange={e => setQuery(e.target.value)} onKeyDown={key} placeholder={tr('searchPh')} aria-label={tr('searchPh')}
            className="h-12 min-w-0 flex-1 rounded-none border-0 bg-transparent px-0 text-[0.9375rem] focus-visible:ring-0" />
          <Kbd className="bg-transparent ring-1 ring-border/70">Esc</Kbd>
        </div>
        <div className="max-h-[52vh] overflow-y-auto p-2">
          {!rows.length && <p className="px-3 py-6 text-center text-[0.8125rem] text-muted-foreground">{tr('noHit')}</p>}
          {groups.map(g => !g.items.length ? null : (
            <div key={g.title} className="mb-1.5 last:mb-0">
              <p className="px-2.5 pb-1 pt-2 text-[0.6875rem] font-semibold tracking-[.06em] text-muted-foreground/80">{g.title}</p>
              {g.items.map(it => {
                const at = rows.findIndex(r => r.key == it.key && r.group == g.title)
                return (
                  <Button key={g.title + it.key} type="button" variant="ghost" data-active={at == i ? 'true' : undefined} onMouseEnter={() => setI(at)} onClick={() => run(it)}
                    className={cn('h-auto w-full cursor-pointer justify-start gap-2.5 rounded-[10px] px-2.5 py-2 text-start text-[0.8125rem] font-normal',
                      at == i ? 'bg-accent text-foreground' : 'text-foreground/85')}>
                    {it.icon && <it.icon className="size-4 shrink-0 text-muted-foreground" />}
                    <span className="min-w-0 flex-1 truncate">{it.label}</span>
                    {PathLabel(it, cn)}
                  </Button>) })}
            </div>))}
        </div>
      </div>
    </div>, document.body)
}

const PathLabel = (it, cn) => it.sub ? <span className={cn('shrink-0 text-[0.75rem] text-muted-foreground')}>{it.sub}</span> : null
