// Apple-inspired primitives: one accent (systemBlue), hairline separators,
// grouped background, iOS segmented control and switch.
import { cn } from './lib/utils'
import * as Sw from '@radix-ui/react-switch'
import * as Tb from '@radix-ui/react-tabs'
export { cn }
export { Button } from './components/ui/button'
export { Input } from './components/ui/input'
export { Label } from './components/ui/label'
export { Checkbox } from './components/ui/checkbox'
export { TimePicker } from './components/ui/time-picker'
export { Textarea } from './components/ui/textarea'
export { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from './components/ui/select'
export const Card = ({ className, ...p }) => <div className={cn('rounded-[18px] bg-card text-foreground shadow-[0_1px_2px_rgba(0,0,0,.05)] ring-1 ring-border/70 dark:shadow-none', className)} {...p} />
export const Badge = ({ className, ...p }) => <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-muted px-2 py-[2px] text-[0.75rem] font-semibold leading-normal text-muted-foreground', className)} {...p} />
export const Switch = ({ className, ...p }) => (
  <Sw.Root className={cn('relative inline-flex h-[31px] w-[51px] shrink-0 cursor-pointer items-center rounded-full bg-[#E9E9EB] transition-colors data-[state=checked]:bg-[var(--success)] dark:bg-[#39393D]', className)} {...p}>
    <Sw.Thumb className="pointer-events-none block size-[27px] translate-x-[2px] rounded-full bg-white shadow-[0_3px_8px_rgba(0,0,0,.15)] transition-transform duration-200 data-[state=checked]:translate-x-[22px] rtl:data-[state=checked]:-translate-x-[22px]" />
  </Sw.Root>)
export const Tabs = Tb.Root
export const TabsList = ({ className, ...p }) => <Tb.List className={cn('inline-flex items-center gap-0.5 rounded-[10px] bg-secondary p-[2px]', className)} {...p} />
export const TabsTrigger = ({ className, ...p }) => <Tb.Trigger className={cn('cursor-pointer rounded-[8px] px-3 py-[5px] text-[0.8125rem] font-medium whitespace-nowrap text-muted-foreground transition-all sm:px-4 data-[state=active]:bg-white data-[state=active]:text-foreground data-[state=active]:shadow-[0_1px_3px_rgba(0,0,0,.12)] dark:data-[state=active]:bg-[#48484A] dark:data-[state=active]:text-white dark:data-[state=active]:shadow-none', className)} {...p} />
export const PageHeader = ({ title, sub, action }) => (
  <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div className="min-w-0">
      <h1 className="large-title">{title}</h1>
      <p className="mt-1.5 max-w-xl text-[0.9375rem] leading-snug text-muted-foreground">{sub}</p>
    </div>
    {action}
  </header>)
