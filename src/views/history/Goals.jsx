import { useApp, today } from '../../store'
import { PERIODS, periodOf, pastPeriods } from '../../lib/periods'
import PeriodReview from '../../components/PeriodReview'
import { Section } from '../../ui'
import { TargetIcon } from '../../components/icons/target'
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from '../../components/ui/empty'
const TABS = { week: 'tabWeekly', month: 'tabMonthly', year: 'tabYearly' }
export default function HistGoals() {
  const { S, tr } = useApp(), d = today()
  // A period is worth a card once anything was written in it.
  const filled = k => { const g = S.goals?.[k]; return g && ((g.items || []).length || g.review || g.verdict) }
  const groups = PERIODS.map(kind => ({ kind, list: pastPeriods(kind, kind == 'year' ? 2 : 3, d).filter(filled) })).filter(g => g.list.length)
  if (!groups.length) return (<Section title={tr('histGoals')} hint={tr('histGoalsSub')}><Empty className="p-2 md:p-4"><EmptyHeader><EmptyMedia variant="icon"><TargetIcon className="size-5" /></EmptyMedia><EmptyTitle className="text-sm font-normal text-muted-foreground">{tr('histEmpty')}</EmptyTitle></EmptyHeader></Empty></Section>)
  return (<div className="space-y-6">{groups.map(g => (<section key={g.kind}>
    <p className="eyebrow mb-2">{tr(TABS[g.kind])}</p>
    <div className="space-y-4">{g.list.map(k => <PeriodReview key={k} k={k} target={periodOf(g.kind, d)} />)}</div>
  </section>))}</div>)
}
