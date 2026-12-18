// Four grade buttons, the same on every review card. Under each button is the
// next interval predicted by the chosen scheduler (FSRS or ladder).
import { useApp } from '../store'
import { previewItem, RATING_VALUES } from '../lib/scheduler'
import { Button, cn } from '../ui'

export default function GradeButtons({ item, onGrade }) {
  const { S, tr, nf } = useApp()
  const previews = item ? previewItem(item, S.cfg, new Date()) : []
  const by = new Map(previews.map(p => [p.rating, p]))
  return (<div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={tr('grade')}>
    {RATING_VALUES.map(g => { const p = by.get(g)
      return (<Button key={g} type="button" size="sm" variant={g == 1 ? 'outline' : g == 4 ? 'default' : 'secondary'}
        onClick={e => { e.stopPropagation(); onGrade(g) }}
        className={cn('h-auto rounded-full px-3 py-1.5 text-[0.75rem] leading-tight', g == 1 && 'border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive')}>
        <span className="flex flex-col items-center gap-0.5">
          <span>{tr('grade' + g)}</span>
          {p && <span className="text-[0.625rem] font-normal opacity-75 tabular-nums">{nf(p.intervalDays)} {tr('day')}</span>}
        </span>
      </Button>) })}
  </div>)
}
