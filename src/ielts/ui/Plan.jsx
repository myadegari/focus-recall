import { useApp } from '../../store'
import { PageHeader, Card } from '../../ui'

export default function Plan() {
  const { tr } = useApp()
  return (
    <div>
      <PageHeader title={tr('studyPlan')} sub={tr('studyPlanSub')} />
      <Card className="p-8">
        <p className="text-[0.875rem] leading-relaxed text-muted-foreground">{tr('planEmpty')}</p>
      </Card>
    </div>
  )
}
