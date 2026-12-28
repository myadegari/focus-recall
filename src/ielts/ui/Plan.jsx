import { useMemo, useState } from 'react'
import { useApp, today } from '../../store'
import { PageHeader, Card, Button, Badge, Bar } from '../../ui'
import { useStudyGoal } from '../state'
import { buildStudyPlan, SKILL_KEYS, phaseForDate, nextMockDate } from '../plan'
import StudySetup from './StudySetup'

const SKILL_LABEL = {
  reading: 'skillReading', listening: 'skillListening', writing: 'skillWriting', speaking: 'skillSpeaking',
}

export default function Plan() {
  const { tr, nf, fd } = useApp()
  const date = today()
  const { goal, loading, error, saveGoal } = useStudyGoal()
  const [setupOpen, setSetupOpen] = useState(false)
  const plan = useMemo(() => (goal ? buildStudyPlan(goal, { today: date }) : null), [goal, date])

  return (
    <div>
      <PageHeader title={tr('studyPlan')} sub={tr('studyPlanSub')}
        action={goal ? <Button variant="outline" size="sm" onClick={() => setSetupOpen(true)}>{tr('editGoal')}</Button> : null} />

      {loading && <Card className="p-6"><p className="text-[0.875rem] text-muted-foreground">{tr('loading')}</p></Card>}
      {error && <Card className="p-4"><p role="alert" className="text-[0.8125rem] text-destructive">{error}</p></Card>}

      {!loading && !goal && (
        <Card className="p-8">
          <p className="text-[0.875rem] leading-relaxed text-muted-foreground">{tr('planEmpty')}</p>
          <Button className="mt-4" onClick={() => setSetupOpen(true)}>{tr('setupStart')}</Button>
        </Card>
      )}

      {!loading && goal && plan && (
        <div className="space-y-4">
          <Card className="p-5">
            <p className="eyebrow">{tr('goalTitle')}</p>
            <h2 className="mt-1 text-[1.125rem] font-semibold tracking-[-.02em]">{goal.title || (goal.kind === 'exam' ? 'IELTS preparation' : tr('studyPlan'))}</h2>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Badge>{nf(plan.daysLeft)} {tr('daysUntilExam')}</Badge>
              {goal.kind === 'exam' && <Badge>{tr('targetShort')} {nf(goal.target)}</Badge>}
              {goal.kind === 'exam' && <Badge>{tr('currentShort')} {nf(goal.current)}</Badge>}
              <Badge>{tr('nextMock')}: {nextMockDate(plan, date) ? fd(nextMockDate(plan, date)) : tr('noMocks')}</Badge>
            </div>
            <p className="mt-3 text-[0.75rem] text-muted-foreground">{fd(plan.deadline)}</p>
          </Card>

          <Card className="p-5">
            <p className="eyebrow">{tr('planPhase')}</p>
            <div className="mt-3 space-y-2">
              {plan.phases.map(phase => (
                <div key={phase.key} className="flex flex-wrap items-center gap-2 border-b border-border/50 py-2 last:border-0">
                  <b className="min-w-0 text-[0.875rem] font-medium">{tr(`phase${phase.key[0].toUpperCase()}${phase.key.slice(1)}`)}</b>
                  {phaseForDate(plan, date)?.key === phase.key && <Badge>{tr('today')}</Badge>}
                  <span className="ms-auto shrink-0 text-[0.75rem] tabular-nums text-muted-foreground">{fd(phase.start)} – {fd(phase.end)}</span>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <p className="eyebrow">{tr('weeklyPlan')}</p>
            <p className="mt-1 text-[0.75rem] text-muted-foreground">{nf(plan.weeklyMinutes)} {tr('minShort')} {tr('perWeek')}</p>
            <div className="mt-4 space-y-3">
              {SKILL_KEYS.map(skill => {
                const minutes = plan.weeklyAllocation[skill] || 0
                const percent = plan.weeklyMinutes ? Math.round(minutes / plan.weeklyMinutes * 100) : 0
                return (
                  <div key={skill}>
                    <div className="mb-1 flex items-center justify-between gap-2 text-[0.8125rem]">
                      <span>{tr(SKILL_LABEL[skill])}</span>
                      <span className="tabular-nums text-muted-foreground">{nf(minutes)} {tr('minShort')} · {nf(percent)}%</span>
                    </div>
                    <Bar value={percent} />
                  </div>
                )
              })}
            </div>
          </Card>

          <Card className="p-5">
            <p className="eyebrow">{tr('mockSchedule')}</p>
            {plan.mockDates.length ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {plan.mockDates.map(value => <Badge key={value}>{fd(value)}</Badge>)}
              </div>
            ) : <p className="mt-3 text-[0.8125rem] text-muted-foreground">{tr('noMocks')}</p>}
          </Card>
        </div>
      )}

      <StudySetup open={setupOpen} onOpenChange={setSetupOpen} goal={goal} onSaved={saveGoal} />
    </div>
  )
}
