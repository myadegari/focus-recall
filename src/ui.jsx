// The app's one design vocabulary: paper surfaces, hairline rules, clay accent,
// sentence-case type. Every screen is built from these parts, so a change here
// changes the whole app at once.
import { cn } from './lib/utils'
import * as Sw from '@radix-ui/react-switch'
import * as Tb from '@radix-ui/react-tabs'
export { cn }
import { Button } from './components/ui/button'
export { Button }
export { Input } from './components/ui/input'
export { Label } from './components/ui/label'
export { Checkbox } from './components/ui/checkbox'
export { Textarea } from './components/ui/textarea'
export { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from './components/ui/select'

// A surface: the app's only elevated layer.
export const Card = ({ className, ...p }) => (
  <div className={cn('rounded-[16px] bg-card shadow-field ring-1 ring-border/70', className)} {...p} />
)
// A header outside a card, for a page's main blocks.
export const Section = ({ title, hint, action, className, bodyClassName, children }) => (
  <section className={cn('rounded-[16px] bg-card shadow-field ring-1 ring-border/70', className)}>
    {(title || action) && (
      <div className="flex items-start justify-between gap-3 border-b border-border/60 px-5 py-3.5">
        <div className="min-w-0">
          <h2 className="section-title">{title}</h2>
          {hint && <p className="meta mt-1 leading-relaxed">{hint}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>)}
    <div className={cn('p-5', bodyClassName)}>{children}</div>
  </section>
)
export const Badge = ({ className, ...p }) => (
  <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-muted px-2 py-[2px] text-[0.75rem] font-medium leading-normal tabular-nums text-muted-foreground', className)} {...p} />
)
export const Dot = ({ color, className }) => <span aria-hidden className={cn('size-2 shrink-0 rounded-full', className)} style={color ? { background: color } : undefined} />
export const Divider = ({ className }) => <hr className={cn('border-0 border-t border-border/60', className)} />
export const Stat = ({ value, label, hint, tone, className }) => (
  <div className={cn('min-w-0 rounded-[14px] bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] px-3.5 py-3', className)}>
    <b className={cn('block text-[1.375rem] font-semibold leading-none tabular-nums tracking-[-.02em]', tone)}>{value}</b>
    <span className="mt-1.5 block truncate text-[0.75rem] leading-tight text-muted-foreground">{label}</span>
    {hint && <span className="mt-0.5 block text-[0.6875rem] text-muted-foreground/80">{hint}</span>}
  </div>
)
export const Bar = ({ value, tone = 'bg-primary', className, label }) => {
  const safe = Math.max(0, Math.min(100, Number(value) || 0))
  return (
    <div
      className={cn('h-1 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--foreground)_10%,transparent)]', className)}
      role={label ? 'progressbar' : undefined}
      aria-valuemin={label ? 0 : undefined}
      aria-valuemax={label ? 100 : undefined}
      aria-valuenow={label ? Math.round(safe) : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <span className={cn('block h-full rounded-full transition-[width] duration-500', tone)} style={{ width: `${safe}%` }} />
    </div>
  )
}
// One line of a list: a leading mark, a title and a loose end.
export const Row = ({ children, className, as: Tag = 'div', ...p }) => (
  <Tag className={cn('group/row flex items-center gap-3 rounded-[10px] px-2 py-2 transition-colors hover:bg-accent/70', className)} {...p}>{children}</Tag>
)
// A pill: the app's only filter and tab shape.
export const Chip = ({ active, className, ...p }) => (
  <Button type="button" variant="ghost" size="xs" aria-pressed={!!active}
    className={cn('h-7 cursor-pointer gap-1.5 rounded-full px-3 text-[0.8125rem] font-medium text-muted-foreground hover:bg-accent hover:text-foreground',
      active && 'bg-[color-mix(in_srgb,var(--primary)_14%,transparent)] text-primary hover:bg-[color-mix(in_srgb,var(--primary)_14%,transparent)] hover:text-primary', className)} {...p} />
)
export const Switch = ({ className, ...p }) => (
  <Sw.Root className={cn('relative inline-flex h-[26px] w-[44px] shrink-0 cursor-pointer items-center rounded-full bg-[color-mix(in_srgb,var(--foreground)_18%,transparent)] transition-colors data-[state=checked]:bg-primary', className)} {...p}>
    <Sw.Thumb className="pointer-events-none block size-[22px] translate-x-[2px] rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,.18)] transition-transform duration-200 data-[state=checked]:translate-x-[20px] rtl:data-[state=checked]:-translate-x-[20px]" />
  </Sw.Root>)
export const Tabs = Tb.Root
export const TabsList = ({ className, ...p }) => (
  <Tb.List className={cn('inline-flex items-center gap-0.5 rounded-full bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)] p-[3px]', className)} {...p} />
)
export const TabsTrigger = ({ className, ...p }) => (
  <Tb.Trigger className={cn('cursor-pointer rounded-full px-3.5 py-[5px] text-[0.8125rem] font-medium whitespace-nowrap text-muted-foreground transition-all outline-none data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-field sm:px-4', className)} {...p} />
)
// The page opener: an optional eyebrow, one title, one short line, an action.
export const PageHeader = ({ title, sub, eyebrow, action }) => (
  <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div className="min-w-0">
      {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
      <h1 className="large-title">{title}</h1>
      {sub && <p className="mt-2 max-w-2xl text-[0.875rem] leading-relaxed text-muted-foreground">{sub}</p>}
    </div>
    {action}
  </header>)
