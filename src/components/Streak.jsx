import { motion } from 'framer-motion'
import { FlameIcon } from './icons/flame'
import { useApp, today, addDays } from '../store'
import { cn } from '../ui'
export default function Streak() {
  const { S, tr, nf } = useApp()
  const days = new Set([...S.log.map(l => l.d), ...S.items.map(i => i.date)])
  let n = 0, d = today()
  if (!days.has(d)) d = addDays(d, -1)
  while (days.has(d)) { n++; d = addDays(d, -1) }
  const week = Array.from({ length: 7 }, (_, i) => addDays(today(), i - 6)), hot = n > 0
  return (
    <div title={tr('streakSub')} className="relative w-full rounded-[14px] bg-[color-mix(in_srgb,var(--foreground)_6%,transparent)] p-1.5 md:p-3">
      <div className="flex items-center gap-2.5 md:gap-3">
        <div className="relative grid size-8 shrink-0 place-items-center md:size-10">
          <span className={cn('relative grid size-full place-items-center rounded-[10px]',
            hot ? 'bg-warm text-white' : 'bg-muted text-muted-foreground')}>
            <FlameIcon className="size-4 md:size-5" />
          </span>
          <span className="absolute -bottom-1 -end-1 rounded-full border border-border/70 bg-background px-1 text-[0.75rem] font-bold tabular-nums text-foreground md:hidden">{nf(n)}</span>
        </div>
        <div className="hidden min-w-0 flex-1 md:block">
          <div className="flex items-baseline gap-1.5">
            <motion.b key={n} initial={{ y: 4, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="text-[1.375rem] font-semibold leading-none tabular-nums tracking-[-.02em]">{nf(n)}</motion.b>
            <span className="truncate text-[0.75rem] text-muted-foreground">{tr('streak')}</span>
          </div>
          <div className="mt-2 flex gap-1">{week.map(day => (
            <span key={day} className={cn('h-1 flex-1 rounded-full', days.has(day) ? 'bg-warm' : 'bg-foreground/10')} />))}
          </div>
        </div>
      </div>
    </div>)
}
