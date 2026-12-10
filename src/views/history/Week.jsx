import { useApp, today } from '../../store'
import { weekStats } from '../../lib/features'
import { Card, Badge } from '../../ui'

export default function HistWeek() {
  const { S, tr, nf } = useApp()
  const w = weekStats(S, today())
  const rows = [
    [tr('wkFocus'), w.focusMin],
    [tr('wkDoneTasks'), w.finished.length],
    [tr('wkMissed'), w.missed.length],
    [tr('wkReadMin'), w.readingMin],
    [tr('wkGoals'), w.goalsTotal ? `${nf(w.goalsDone)} / ${nf(w.goalsTotal)}` : nf(0)],
  ]
  return (
    <Card className="mb-4 p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-[1.0625rem] font-semibold tracking-[-.01em]">{tr('weekReview')}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{tr('wkSub')} · {w.start} → {w.end}</p>
        </div>
        {!!w.prevVerdict && <Badge>{tr('wkVerdict')}: {tr('verdict' + w.prevVerdict[0].toUpperCase() + w.prevVerdict.slice(1))}</Badge>}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
        {rows.map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-2xl border border-border/70 bg-background/30 p-3">
            <b className="block text-base font-bold tabular-nums">{value}</b>
            <span className="mt-0.5 block text-[0.75rem] leading-tight text-muted-foreground">{label}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[0.75rem] leading-relaxed text-muted-foreground">
        {tr('wkPrev')}: {nf(w.prevDone)} / {nf(w.prevTotal)} {tr('wkGoals').toLowerCase()}
        {!!w.missed.length && <> · {tr('wkMissed')}: {w.missed.slice(0, 3).map(m => m.item.title).join(' · ')}</>}
      </p>
    </Card>
  )
}
