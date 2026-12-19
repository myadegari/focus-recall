import * as React from "react"
import { Popover } from "radix-ui"
import { cn } from "@/lib/utils"
import { CheckIcon } from "@/components/icons/check"
import { ChevronDownIcon } from "@/components/icons/chevron-down"
import { SearchIcon } from "@/components/icons/search"

// A searchable select: a button that opens a small panel with a search box and
// a filtered list. Options: { value, label, keywords? }.
export function Combobox({ value, onValueChange, options = [], placeholder = "", searchPlaceholder = "", emptyText = "", ariaLabel, disabled = false, className, triggerClassName, contentClassName }) {
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const [active, setActive] = React.useState(-1)
  const listRef = React.useRef(null)
  const selected = options.find(o => String(o.value) === String(value))
  const norm = s => String(s ?? "").replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/\s+/g, " ").trim().toLowerCase()
  const needle = norm(query)
  const filtered = React.useMemo(() => {
    if (!needle) return options
    return options.filter(o => norm(`${o.label} ${o.keywords || ""}`).includes(needle))
  }, [options, needle])
  React.useEffect(() => { if (!open) { setQuery(""); setActive(-1) } }, [open])
  React.useEffect(() => { setActive(-1) }, [needle, open])
  React.useEffect(() => {
    if (active < 0 || !listRef.current) return
    const el = listRef.current.querySelector(`[data-index="${active}"]`)
    el?.scrollIntoView?.({ block: "nearest" })
  }, [active])
  const pick = v => { onValueChange?.(v); setOpen(false) }
  const onKeyDown = e => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive(i => Math.min(filtered.length - 1, i + 1)) }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive(i => Math.max(0, i - 1)) }
    else if (e.key === "Enter") { e.preventDefault(); const o = filtered[active >= 0 ? active : 0]; if (o) pick(o.value) }
    else if (e.key === "Escape") { e.preventDefault(); setOpen(false) }
  }
  return (
    <Popover.Root open={open} onOpenChange={o => { if (!disabled) setOpen(o) }}>
      <Popover.Trigger asChild disabled={disabled}>
        <button type="button" role="combobox" aria-expanded={open} aria-haspopup="listbox" aria-label={ariaLabel} disabled={disabled}
          className={cn("flex h-10 w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-[10px] border border-transparent bg-input px-3 py-2 text-start text-[0.9375rem] whitespace-nowrap transition-[color,box-shadow] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50", triggerClassName, className)}>
          <span className={cn("min-w-0 flex-1 truncate", !selected && "text-muted-foreground")}>{selected ? selected.label : placeholder}</span>
          <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={4}
          className={cn("z-50 w-[var(--radix-popover-trigger-width)] min-w-60 rounded-[12px] border border-border/70 bg-popover p-1.5 text-popover-foreground shadow-[0_18px_44px_-18px_rgba(0,0,0,.35)] outline-none", contentClassName)}
          onOpenAutoFocus={e => e.preventDefault()}>
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input autoFocus value={query} onChange={e => setQuery(e.target.value)} onKeyDown={onKeyDown}
              placeholder={searchPlaceholder} aria-label={searchPlaceholder || ariaLabel}
              className="h-8 w-full rounded-[8px] border border-transparent bg-input ps-8 pe-2.5 text-[0.8125rem] outline-none placeholder:text-muted-foreground focus-visible:ring-[2px] focus-visible:ring-ring/40" />
          </div>
          <div ref={listRef} role="listbox" aria-label={ariaLabel} className="mt-1 max-h-64 overflow-y-auto pe-0.5">
            {filtered.map((o, i) => {
              const on = String(o.value) === String(value)
              return (
                <button key={String(o.value)} type="button" role="option" aria-selected={on} data-index={i}
                  onMouseEnter={() => setActive(i)} onClick={() => pick(o.value)}
                  className={cn("flex w-full cursor-pointer items-center gap-2 rounded-[8px] px-2 py-1.5 text-start text-[0.8125rem] outline-none", on && "font-medium", i === active ? "bg-accent text-accent-foreground" : "hover:bg-accent/70")}>
                  <CheckIcon className={cn("size-3.5 shrink-0", on ? "text-primary" : "opacity-0")} />
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                </button>)
            })}
            {!filtered.length && <p className="px-2 py-4 text-center text-[0.75rem] text-muted-foreground">{emptyText}</p>}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
