import { useEffect, useMemo, useState } from 'react'
import { useApp, today } from '../../store'
import { PageHeader, Card, Button, Badge, Chip, Checkbox } from '../../ui'
import { allCounts, dueTotal } from '../../flashcards/store/queue'
import { useDailyPlan, useStudyGoal } from '../state'
import { buildStudyPlan, phaseForDate, nextMockDate, sessionTotal } from '../plan'
import { ieltsRepository } from '../repository'
import { errorRetryQueue } from '../memory'
import StudySetup from './StudySetup'

function DueCount({ S }) {
  try { return dueTotal(allCounts(S.fc)) } catch { return 0 }
}

export default function Today({ goto }) {
  const { S, tr, nf, fd } = useApp()
  const date = today()
  const due = DueCount({ S })
  const { goal, loading, error, saveGoal } = useStudyGoal()
  const [setupOpen, setSetupOpen] = useState(false)
  const [minutes, setMinutes] = useState(() => goal?.dailyMinutes || 45)
  const [errors, setErrors] = useState([])
  useEffect(() => { if (goal?.dailyMinutes) setMinutes(goal.dailyMinutes) }, [goal?.dailyMinutes])
  useEffect(() => {
    ieltsRepository.list('errors').then(result => {
      if (result?.ok) setErrors((result.items || []).map(row => row.data).filter(Boolean))
    }).catch(() => {})
  }, [])

  const plan = useMemo(() => (goal ? buildStudyPlan(goal, { today: date }) : null), [goal, date])
  const phase = plan ? phaseForDate(plan, date) : null
  const { items, setItemDone, error: itemError } = useDailyPlan(goal, date, minutes)
  const presets = [...new Set([15, 30, 60, goal?.dailyMinutes || 45])].sort((a, b) => a - b)
  const daysLeft = plan?.daysLeft ?? 0
  const retry = errorRetryQueue(errors, date)

  return (
    <div>
      <PageHeader title={tr('studyToday')} sub={tr('studyTodaySub')}
        action={goal ? <Button variant="outline" size="sm" onClick={() => setSetupOpen(true)}>{tr('editGoal')}</Button> : null} />

      {loading && <Card className="p-6"><p className="text-[0.875rem] text-muted-foreground">{tr('loading')}</p></Card>}
      {error && <Card className="p-4"><p role="alert" className="text-[0.8125rem] text-destructive">{error}</p></Card>}

      {!loading && !goal && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="p-5 md:col-span-2">
            <p className="eyebrow">{tr('studySetup')}</p>
            <p className="mt-2 text-[0.875rem] leading-relaxed text-muted-foreground">{tr('todayNoGoal')}</p>
            <Button className="mt-4" onClick={() => setSetupOpen(true)}>{tr('setupStart')}</Button>
          </Card>
          <Card className="p-5 md:col-span-2">
            <p className="eyebrow">{tr('review')}</p>
            <div className="mt-3 flex items-end justify-between gap-3">
              <b className="text-[2.25rem] font-semibold leading-none tabular-nums tracking-[-.03em]">{nf(due)}</b>
              <Badge>{tr('dueToday')}</Badge>
            </div>
            <p className="mt-3 text-[0.8125rem] leading-relaxed text-muted-foreground">{due ? tr('dueTodaySub') : tr('noDueToday')}</p>
            <Button variant="outline" className="mt-4" onClick={() => goto('review')}>{tr('review')}</Button>
          </Card>
        </div>
      )}

      {!loading && goal && plan && (
        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="eyebrow">{tr('goalTitle')}</p>
                <h2 className="mt-1 text-[1.125rem] font-semibold tracking-[-.02em]">{goal.title || (goal.kind === 'exam' ? 'IELTS preparation' : tr('studyPlan'))}</h2>
                <p className="mt-2 text-[0.8125rem] leading-relaxed text-muted-foreground">
                  {phase ? tr(`phase${phase.key[0].toUpperCase()}${phase.key.slice(1)}`) : ''} · {nf(daysLeft)} {tr('daysUntilExam')} · {fd(plan.deadline)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {goal.kind === 'exam' && <Badge>{tr('targetShort')} {nf(goal.target)}</Badge>}
                {goal.kind === 'exam' && <Badge>{tr('currentShort')} {nf(goal.current)}</Badge>}
                <Button variant="ghost" size="sm" onClick={() => setSetupOpen(true)}>{tr('editGoal')}</Button>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/60 pt-4 text-[0.75rem] text-muted-foreground">
              <span>{tr('nextMock')}:</span>
              <b className="text-foreground">{nextMockDate(plan, date) ? fd(nextMockDate(plan, date)) : tr('noMocks')}</b>
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="eyebrow">{tr('todayPlanTitle')}</p>
                <p className="mt-2 text-[0.8125rem] text-muted-foreground">{tr('sessionLength')}</p>
              </div>
              <div role="group" aria-label={tr('sessionLength')} className="flex flex-wrap gap-1.5">
                {presets.map(value => (
                  <Chip key={value} active={minutes === value} onClick={() => setMinutes(value)}>{nf(value)} {tr('minShort')}</Chip>
                ))}
              </div>
            </div>
            <div className="mt-4 divide-y divide-border/60">
              {items.map(item => (
                <div key={item.id} className="flex items-start gap-3 py-3">
                  <Checkbox checked={item.status === 'done'} onCheckedChange={checked => setItemDone(item, !!checked)}
                    aria-label={tr(item.titleKey)} className="mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className={item.status === 'done' ? 'text-[0.875rem] font-medium text-muted-foreground line-through' : 'text-[0.875rem] font-medium'}>
                      {tr(item.titleKey)}
                    </p>
                    <p className="mt-1 text-[0.75rem] leading-relaxed text-muted-foreground">{tr(item.reasonKey)}</p>
                  </div>
                  <span className="shrink-0 pt-0.5 text-[0.75rem] tabular-nums text-muted-foreground">{nf(item.minutes)} {tr('minShort')}</span>
                  <Button size="xs" variant="ghost" onClick={() => goto(item.kind === 'review' ? 'review' : 'practice')}>{tr('start')}</Button>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between border-t border-border/60 pt-3 text-[0.75rem] text-muted-foreground">
              <span>{tr('planTotal')}</span>
              <b data-testid="plan-total" className="tabular-nums text-foreground">{nf(sessionTotal(items))} {tr('minShort')}</b>
            </div>
            {itemError && <p role="alert" className="mt-3 text-[0.75rem] text-destructive">{itemError}</p>}
          </Card>

          <Card className="p-5">
            <p className="eyebrow">{tr('review')}</p>
            <div className="mt-3 flex items-end justify-between gap-3">
              <b className="text-[2rem] font-semibold leading-none tabular-nums tracking-[-.03em]">{nf(due)}</b>
              <Badge>{tr('dueToday')}</Badge>
            </div>
            <p className="mt-3 text-[0.8125rem] leading-relaxed text-muted-foreground">{due ? tr('dueTodaySub') : tr('noDueToday')}</p>
            <Button variant="outline" className="mt-4" onClick={() => goto('review')}>{tr('review')}</Button>
          </Card>

          <Card className="p-5">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="eyebrow">{tr('errorRetryQueue')}</p>
                <b className="mt-2 block text-[2rem] font-semibold leading-none tabular-nums tracking-[-.03em]">{nf(retry.length)}</b>
              </div>
              <Badge>{tr('review')}</Badge>
            </div>
            <p className="mt-3 text-[0.8125rem] leading-relaxed text-muted-foreground">{retry.length ? tr('retryErrorsHint') : tr('noRetryErrors')}</p>
            <Button variant="outline" className="mt-4" onClick={() => goto('review')}>{tr('review')}</Button>
          </Card>
        </div>
      )}

      <StudySetup open={setupOpen} onOpenChange={setSetupOpen} goal={goal} onSaved={saveGoal} />
    </div>
  )
}
