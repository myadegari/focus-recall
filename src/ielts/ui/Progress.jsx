import { useApp } from '../../store'
import { PageHeader, Card } from '../../ui'

export default function Progress() {
  const { tr } = useApp()
  return (
    <div>
      <PageHeader title={tr('progress')} sub={tr('progressSub')} />
      <Card className="p-8">
        <p className="text-[0.875rem] leading-relaxed text-muted-foreground">{tr('progressEmpty')}</p>
      </Card>
    </div>
  )
}
