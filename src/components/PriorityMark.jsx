// Priority after Box (pixeler/Box), drawn as four small dots: urgent lights all
// four, medium three, low two and no priority one. A vertical column by default.
import { cn } from '../lib/utils'
import { QC } from '../store'

const LEVEL = { do: 4, plan: 3, delegate: 2, drop: 1 }
export const prioLevel = q => LEVEL[q] || 1

export const PrioMark = ({ q, className, row, mt, dotClass }) => {
  const on = prioLevel(q), color = QC[q] || QC.drop
  return (
    <span aria-hidden
      className={cn('flex shrink-0', row ? 'flex-row items-center gap-[2px]' : 'flex-col items-center gap-[2px]', className)}
      style={mt != null ? { marginTop: mt } : undefined}>
      {[0, 1, 2, 3].map(i => (
        <span key={i} className={cn('block rounded-full', dotClass || (row ? 'size-1' : 'size-[5px]'))}
          style={{ background: i < on ? color : 'color-mix(in srgb, var(--foreground) 22%, transparent)' }} />))}
    </span>) }
