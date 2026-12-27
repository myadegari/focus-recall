import { useApp } from '../../store'
import { PageHeader, Card, Button, Badge } from '../../ui'
import { allCounts, dueTotal } from '../../flashcards/store/queue'

function DueCount({ S }) {
  try { return dueTotal(allCounts(S.fc)) } catch { return 0 }
}

export default function Today({ goto }) {
  const { S, tr, nf } = useApp()
  const due = DueCount({ S })

  return (
    <div>
      <PageHeader title={tr('studyToday')} sub={tr('studyTodaySub')} />
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5">
          <p className="eyebrow">{tr('review')}</p>
          <div className="mt-3 flex items-end justify-between gap-3">
            <b className="text-[2.25rem] font-semibold leading-none tabular-nums tracking-[-.03em]">{nf(due)}</b>
            <Badge>{tr('dueToday')}</Badge>
          </div>
          <p className="mt-3 text-[0.8125rem] leading-relaxed text-muted-foreground">{due ? tr('dueTodaySub') : tr('noDueToday')}</p>
          <Button className="mt-4" onClick={() => goto('review')}>{tr('review')}</Button>
        </Card>
        <Card className="p-5">
          <p className="eyebrow">{tr('practice')}</p>
          <p className="mt-3 text-[0.8125rem] leading-relaxed text-muted-foreground">{tr('practiceEmpty')}</p>
          <Button variant="outline" className="mt-4" onClick={() => goto('practice')}>{tr('practice')}</Button>
        </Card>
        <Card className="p-5">
          <p className="eyebrow">{tr('studyPlan')}</p>
          <p className="mt-3 text-[0.8125rem] leading-relaxed text-muted-foreground">{tr('planEmpty')}</p>
          <Button variant="outline" className="mt-4" onClick={() => goto('plan')}>{tr('studyPlan')}</Button>
        </Card>
        <Card className="p-5">
          <p className="eyebrow">{tr('library')}</p>
          <p className="mt-3 text-[0.8125rem] leading-relaxed text-muted-foreground">{tr('libraryEmpty')}</p>
          <Button variant="outline" className="mt-4" onClick={() => goto('library')}>{tr('library')}</Button>
        </Card>
      </div>
    </div>
  )
}
