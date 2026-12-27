import { useEffect } from 'react'
import { useApp, today } from '../../store'
import { PERIODS, periodOf, periodKind } from '../../lib/periods'
import PeriodReview from '../../components/PeriodReview'
import { Section } from '../../ui'
import { TargetIcon } from '../../components/icons/target'
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from '../../components/ui/empty'
const TABS = { week: 'tabWeekly', month: 'tabMonthly', year: 'tabYearly' }
export default function HistGoals({ focus, clearFocus }) {
  const { S, tr } = useApp(), d = today()
  // A period is worth a card once anything was written in it.
  const filled = k => { const g = S.goals?.[k]; return g && ((g.items || []).length || g.review || g.verdict) }
  const anchor = k => 'goal-period-' + String(k).replace(/[^a-z0-9_-]/gi, '-')
  const groups = PERIODS.map(kind => {
    const cur = periodOf(kind, d)
    const list = Object.keys(S.goals || {})
      .filter(k => periodKind(k) === kind && k < cur)
      .filter(filled).sort().reverse()
    return { kind, list }
  }).filter(g => g.list.length)
  useEffect(() => { if (!focus?.period) return
    document.getElementById(anchor(focus.period))?.scrollIntoView({ block: 'center' })
    clearFocus?.() }, [focus])
  if (!groups.length) return (<Section title={tr('histGoals')} hint={tr('histGoalsSub')}><Empty className="p-2 md:p-4"><EmptyHeader><EmptyMedia variant="icon"><TargetIcon className="size-5" /></EmptyMedia><EmptyTitle className="text-sm font-normal text-muted-foreground">{tr('histEmpty')}</EmptyTitle></EmptyHeader></Empty></Section>)
  return (<div className="space-y-6">{groups.map(g => (<section key={g.kind}>
    <p className="eyebrow mb-2">{tr(TABS[g.kind])}</p>
    <div className="space-y-4">{g.list.map(k => <div key={k} id={anchor(k)}><PeriodReview k={k} target={periodOf(g.kind, d)} /></div>)}</div>
  </section>))}</div>)
}
