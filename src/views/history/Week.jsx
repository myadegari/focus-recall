import { useApp, today } from '../../store'
import { weekStats } from '../../lib/features'
import { Section, Badge, Stat } from '../../ui'

export default function HistWeek() {
  const { S, tr, nf, fd } = useApp()
  const w = weekStats(S, today())
  const rows = [
    [tr('wkFocus'), nf(w.focusMin)],
    [tr('wkDoneTasks'), nf(w.finished.length)],
    [tr('wkMissed'), nf(w.missed.length)],
    [tr('wkReadMin'), nf(w.readingMin)],
    [tr('wkGoals'), w.goalsTotal ? `${nf(w.goalsDone)} / ${nf(w.goalsTotal)}` : nf(0)],
  ]
  return (
    <Section className="mb-4" title={tr('weekReview')} hint={`${tr('wkSub')} · ${fd(w.start)} – ${fd(w.end)}`}
      action={!!w.prevVerdict && <Badge>{tr('wkVerdict')}: {tr('verdict' + w.prevVerdict[0].toUpperCase() + w.prevVerdict.slice(1))}</Badge>}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {rows.map(([label, value]) => <Stat key={label} value={value} label={label} />)}
      </div>
      <p className="mt-3 text-[0.75rem] leading-relaxed text-muted-foreground">
        {tr('wkPrev')}: {nf(w.prevDone)} / {nf(w.prevTotal)} {tr('wkGoals').toLowerCase()}
        {!!w.missed.length && <> · {tr('wkMissed')}: {w.missed.slice(0, 3).map(m => m.item.title).join(' · ')}</>}
      </p>
    </Section>
  )
}
