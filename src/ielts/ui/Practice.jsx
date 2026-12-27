import { useApp } from '../../store'
import { PageHeader, Card, Button } from '../../ui'

export default function Practice({ goto }) {
  const { tr } = useApp()
  return (
    <div>
      <PageHeader title={tr('practice')} sub={tr('practiceSub')} />
      <Card className="p-8">
        <p className="text-[0.875rem] leading-relaxed text-muted-foreground">{tr('practiceEmpty')}</p>
        <Button variant="outline" className="mt-4" onClick={() => goto('library')}>{tr('library')}</Button>
      </Card>
    </div>
  )
}
