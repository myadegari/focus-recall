import { useApp } from '../../store'
import { PageHeader, Card } from '../../ui'

export default function Library() {
  const { tr } = useApp()
  return (
    <div>
      <PageHeader title={tr('library')} sub={tr('librarySub')} />
      <Card className="p-8">
        <p className="text-[0.875rem] leading-relaxed text-muted-foreground">{tr('libraryEmpty')}</p>
      </Card>
    </div>
  )
}
