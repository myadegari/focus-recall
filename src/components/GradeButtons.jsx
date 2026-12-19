// Four grade buttons, the same on every review card. Under each button is the
// next interval predicted by the chosen scheduler (FSRS or ladder).
import { useApp } from '../store'
import { previewItem, RATING_VALUES } from '../lib/scheduler'
import { Button, cn } from '../ui'

const TONES = {
  1: 'border border-destructive/35 bg-destructive/5 text-destructive hover:bg-destructive/10 hover:text-destructive',
  2: 'border border-border/70 bg-card text-foreground hover:bg-accent',
  3: 'border border-primary/25 bg-primary/10 text-primary hover:bg-primary/15',
  4: 'border border-transparent bg-primary text-primary-foreground hover:opacity-90',
}

export default function GradeButtons({ item, onGrade }) {
  const { S, tr, nf } = useApp()
  const previews = item ? previewItem(item, S.cfg, new Date()) : []
  const by = new Map(previews.map(p => [p.rating, p]))
  return (<div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={tr('grade')}>
    {RATING_VALUES.map(g => { const p = by.get(g)
      return (<Button key={g} type="button" size="sm" variant="ghost"
        onClick={e => { e.stopPropagation(); onGrade(g) }}
        className={cn('h-auto min-w-[4.75rem] rounded-[10px] px-3 py-1.5 text-[0.75rem] font-medium leading-tight shadow-none', TONES[g])}>
        <span className="flex flex-col items-center gap-0.5">
          <span>{tr('grade' + g)}</span>
          {p && <span className="text-[0.6875rem] font-normal opacity-80 tabular-nums">{nf(p.intervalDays)} {tr('day')}</span>}
        </span>
      </Button>) })}
  </div>)
}
