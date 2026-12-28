import { useEffect, useMemo, useState } from 'react'
import { useApp, today } from '../../store'
import { PageHeader, Card, Button, Badge, Bar } from '../../ui'
import { ieltsRepository } from '../repository'
import { normalizeEntity, newId } from '../model'
import { useStudyGoal } from '../state'
import { buildStudyPlan, SKILL_KEYS } from '../plan'
import { memorySummary } from '../memory'
import {
  readiness, mockHistory, questionTypeStats, errorBreakdown, weeklyLoad, SKILLS,
  fullMockCandidate, latestCriterionScores,
} from '../readiness'
import { errorLabelKey } from '../errors'

const SKILL_LABEL = {
  reading: 'skillReading', listening: 'skillListening', writing: 'skillWriting', speaking: 'skillSpeaking',
}

export default function Progress() {
  const { S, tr, nf, fd, notify } = useApp()
  const { goal, loading, saveGoal } = useStudyGoal()
  const [data, setData] = useState({ tests: [], attempts: [], writingAttempts: [], speakingAttempts: [], errors: [], mockSessions: [] })
  const [loadingData, setLoadingData] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const date = today()

  useEffect(() => {
    let active = true
    Promise.all([
      ieltsRepository.list('tests'), ieltsRepository.list('attempts'),
      ieltsRepository.list('writingAttempts'), ieltsRepository.list('speakingAttempts'),
      ieltsRepository.list('errors'), ieltsRepository.list('mockSessions'),
    ]).then(([tests, attempts, writing, speaking, errors, mockSessions]) => {
      if (!active) return
      setData({
        tests: (tests?.items || []).map(row => row.data).filter(Boolean),
        attempts: (attempts?.items || []).map(row => row.data).filter(Boolean),
        writingAttempts: (writing?.items || []).map(row => row.data).filter(Boolean),
        speakingAttempts: (speaking?.items || []).map(row => row.data).filter(Boolean),
        errors: (errors?.items || []).map(row => row.data).filter(Boolean),
        mockSessions: (mockSessions?.items || []).map(row => row.data).filter(Boolean),
      })
      setLoadingData(false)
    }).catch(e => {
      if (active) { setError(e?.message || 'Could not load progress data'); setLoadingData(false) }
    })
    return () => { active = false }
  }, [])

  const plan = useMemo(() => (goal ? buildStudyPlan(goal, { today: date }) : null), [goal, date])
  const memory = useMemo(() => memorySummary(S.fc, new Date(), goal?.dailyMinutes || 45), [S.fc, goal?.dailyMinutes])
  const ready = useMemo(() => readiness({
    attempts: data.attempts, tests: data.tests, writingAttempts: data.writingAttempts,
    speakingAttempts: data.speakingAttempts, goal: goal || {},
  }), [data, goal])
  const history = useMemo(() => mockHistory({ attempts: data.attempts, tests: data.tests }), [data.attempts, data.tests])
  const types = useMemo(() => questionTypeStats(data.attempts), [data.attempts])
  const errors = useMemo(() => errorBreakdown(data.errors), [data.errors])
  const week = useMemo(() => weeklyLoad({ plan, memory }), [plan, memory])
  const fullMock = useMemo(() => fullMockCandidate({
    attempts: data.attempts, tests: data.tests, writingAttempts: data.writingAttempts,
    speakingAttempts: data.speakingAttempts,
  }), [data])
  const criteria = useMemo(() => latestCriterionScores({
    writingAttempts: data.writingAttempts, speakingAttempts: data.speakingAttempts,
  }), [data.writingAttempts, data.speakingAttempts])
  const fullMocks = useMemo(() => [...data.mockSessions].sort((a, b) => String(b.finishedAt || b.createdAt || '').localeCompare(String(a.finishedAt || a.createdAt || ''))), [data.mockSessions])

  const applyBands = async () => {
    if (!goal || busy) return
    const bands = Object.fromEntries(SKILLS.map(skill => [skill, ready.bands[skill]]).filter(([, band]) => Number.isFinite(band)))
    if (!Object.keys(bands).length) return
    setBusy(true)
    try {
      const result = await saveGoal({ ...goal, skillBands: { ...(goal.skillBands || {}), ...bands } })
      if (result?.ok) notify(tr('planUpdated'), '')
      else setError(result?.error || 'Could not update the plan')
    } finally { setBusy(false) }
  }

  const recordFullMock = async () => {
    if (!fullMock.ready || busy) return
    setBusy(true)
    try {
      const session = normalizeEntity('mockSessions', {
        id: newId('mock'), title: `Full mock ${date}`, status: 'finished',
        startedAt: fullMock.attempts.reading.startedAt || new Date().toISOString(),
        finishedAt: new Date().toISOString(),
        parts: {
          reading: { testId: fullMock.attempts.reading.testId, attemptId: fullMock.attempts.reading.id },
          listening: { testId: fullMock.attempts.listening.testId, attemptId: fullMock.attempts.listening.id },
          writing: { promptId: fullMock.attempts.writing.promptId, attemptId: fullMock.attempts.writing.id },
          speaking: { promptId: fullMock.attempts.speaking.promptId, attemptId: fullMock.attempts.speaking.id },
        },
        overallBand: fullMock.overall,
      })
      const result = await ieltsRepository.put('mockSessions', session.id, session)
      if (!result?.ok) { setError(result?.error || 'Could not record the full mock'); return }
      setData(previous => ({ ...previous, mockSessions: [...previous.mockSessions, session] }))
      if (goal) {
        const bands = Object.fromEntries(SKILLS.map(skill => [skill, fullMock.bands[skill]]).filter(([, band]) => Number.isFinite(band)))
        await saveGoal({ ...goal, skillBands: { ...(goal.skillBands || {}), ...bands } })
      }
      notify(tr('fullMockRecorded'), goal ? tr('planUpdated') : '')
    } catch (e) {
      setError(e?.message || 'Could not record the full mock')
    } finally { setBusy(false) }
  }

  const nextText = () => {
    const action = ready.nextAction
    if (action.key === 'diagnostic') return tr('readinessNextDiagnostic')
    if (action.key === 'missing') return tr('readinessNextMissing').replace('{skill}', tr(SKILL_LABEL[action.skill]))
    return tr('readinessNextWeakest').replace('{skill}', tr(SKILL_LABEL[action.skill]))
  }
  const targetGap = ready.overall == null ? null : Math.round((ready.target - ready.overall) * 10) / 10

  return (
    <div>
      <PageHeader title={tr('progress')} sub={tr('progressSub')} />
      {error && <Card className="mb-4 p-4"><p role="alert" className="text-[0.8125rem] text-destructive">{error}</p></Card>}
      {(loading || loadingData) && <Card className="p-6"><p className="text-[0.875rem] text-muted-foreground">{tr('loading')}</p></Card>}

      {!loading && !loadingData && (
        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="eyebrow">{tr('readiness')}</p>
                <p className="mt-2 text-[0.75rem] text-muted-foreground">{tr('readinessSub')}</p>
                <div className="mt-4 flex flex-wrap items-end gap-3">
                  <b className="text-[2.25rem] leading-none tabular-nums">{ready.overall == null ? '—' : nf(ready.overall)}</b>
                  {ready.range && <Badge>{tr('readinessRange')}: {nf(ready.range.low)} – {nf(ready.range.high)}</Badge>}
                  <Badge>{tr('readinessConfidence')}: {tr(`confidence${ready.confidence[0].toUpperCase()}${ready.confidence.slice(1)}`)}</Badge>
                  {targetGap != null && <Badge>{tr('readinessTargetGap')}: {nf(targetGap > 0 ? targetGap : 0)}</Badge>}
                </div>
                {ready.overall == null && <p className="mt-3 text-[0.8125rem] text-muted-foreground">{tr('readinessAllFour')}</p>}
                <p className="mt-3 text-[0.8125rem] font-medium">{tr('readinessNext')}: {nextText()}</p>
              </div>
              <div className="flex flex-col items-end gap-2">
                {goal && <Badge>{tr('targetShort')} {nf(goal.target)}</Badge>}
                <Button size="sm" variant="outline" disabled={busy || !SKILLS.some(skill => Number.isFinite(ready.bands[skill]))} onClick={applyBands}>{tr('useForPlan')}</Button>
              </div>
            </div>
            {ready.missing.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/60 pt-4 text-[0.75rem] text-muted-foreground">
                <span>{tr('readinessMissing')}:</span>
                {ready.missing.map(skill => <Badge key={skill}>{tr(SKILL_LABEL[skill])}</Badge>)}
              </div>
            )}
          </Card>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {SKILLS.map(skill => {
              const snap = ready.snapshots[skill]
              return (
                <Card key={skill} className="p-4">
                  <p className="eyebrow">{tr(SKILL_LABEL[skill])}</p>
                  <b className="mt-2 block text-[1.75rem] leading-none tabular-nums">{snap.band == null ? '—' : nf(snap.band)}</b>
                  <p className="mt-2 text-[0.75rem] text-muted-foreground">
                    {snap.source === 'self' ? tr('sourceSelf') : snap.source === 'practice' ? tr('sourcePractice') : tr('sourceMock')} · {nf(snap.attempts)} {tr('attempts').toLowerCase()}
                  </p>
                </Card>
              )
            })}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="eyebrow">{tr('fullMock')}</p>
                  <p className="mt-2 text-[0.75rem] leading-relaxed text-muted-foreground">{tr('fullMockSub')}</p>
                </div>
                <Button size="sm" disabled={busy || !fullMock.ready} onClick={recordFullMock}>{tr('recordFullMock')}</Button>
              </div>
              {!fullMock.ready && (
                <p className="mt-3 text-[0.75rem] text-muted-foreground">
                  {tr('fullMockMissing')} {fullMock.missing.length > 0 && `(${fullMock.missing.map(skill => tr(SKILL_LABEL[skill])).join('، ')})`}
                </p>
              )}
              {fullMocks.length > 0 && (
                <div className="mt-3 divide-y divide-border/60">
                  {fullMocks.map(session => (
                    <div key={session.id} className="flex items-center justify-between gap-2 py-2 text-[0.8125rem]">
                      <span className="min-w-0 flex-1 truncate">{session.title}</span>
                      <Badge>{session.overallBand == null ? '—' : nf(session.overallBand)}</Badge>
                      <span className="text-[0.75rem] text-muted-foreground">{fd((session.finishedAt || session.createdAt || '').slice(0, 10))}</span>
                    </div>
                  ))}
                </div>
              )}
              {fullMocks.length === 0 && <p className="mt-3 text-[0.75rem] text-muted-foreground">{tr('noFullMock')}</p>}
            </Card>

            <Card className="p-5">
              <p className="eyebrow">{tr('bandTrend')}</p>
              {history.length === 0 ? <p className="mt-3 text-[0.8125rem] text-muted-foreground">{tr('noMockHistory')}</p> : (
                <div className="mt-4 flex h-32 items-end gap-2">
                  {[...history].reverse().slice(-8).map(item => (
                    <div key={item.id} className="flex min-w-0 flex-1 flex-col items-center gap-1 text-[0.625rem] text-muted-foreground">
                      <span className="tabular-nums">{item.band == null ? '' : nf(item.band)}</span>
                      <Bar value={((item.band || 0) / 9) * 100} className="h-20 w-full" />
                      <span>{item.skill === 'listening' ? tr('skillListening') : tr('skillReading')}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-5">
              <p className="eyebrow">{tr('mockHistory')}</p>
              {history.length === 0 ? <p className="mt-3 text-[0.8125rem] text-muted-foreground">{tr('noMockHistory')}</p> : (
                <div className="mt-3 divide-y divide-border/60">
                  {history.map(item => (
                    <div key={item.id} className="flex flex-wrap items-center gap-2 py-2 text-[0.8125rem]">
                      <span className="min-w-0 flex-1 truncate">{item.title}</span>
                      <Badge>{tr(SKILL_LABEL[item.skill] || item.skill)}</Badge>
                      <b className="shrink-0 tabular-nums">{item.band == null ? '—' : nf(item.band)}</b>
                      <span className="w-full text-[0.75rem] text-muted-foreground sm:w-auto">{fd((item.finishedAt || '').slice(0, 10))}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-5">
              <p className="eyebrow">{tr('questionTypePerformance')}</p>
              {Object.keys(types).length === 0 ? <p className="mt-3 text-[0.8125rem] text-muted-foreground">{tr('noQuestionData')}</p> : (
                <div className="mt-3 space-y-3">
                  {Object.entries(types).map(([type, stats]) => (
                    <div key={type}>
                      <div className="mb-1 flex items-center justify-between gap-2 text-[0.75rem]">
                        <span className="truncate">{type}</span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">{nf(stats.correct)} / {nf(stats.total)}</span>
                      </div>
                      <Bar value={stats.total ? stats.correct / stats.total * 100 : 0} />
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-5">
              <p className="eyebrow">{tr('errorBreakdown')}</p>
              {errors.total === 0 ? <p className="mt-3 text-[0.8125rem] text-muted-foreground">{tr('noErrors')}</p> : (
                <div className="mt-3 space-y-2">
                  {Object.entries(errors.categories).sort((a, b) => b[1] - a[1]).map(([category, count]) => (
                    <div key={category} className="flex items-center justify-between gap-2 text-[0.8125rem]">
                      <span>{tr(errorLabelKey(category))}</span>
                      <Badge>{nf(count)}</Badge>
                    </div>
                  ))}
                  <p className="pt-2 text-[0.75rem] text-muted-foreground">{nf(errors.unresolved)} {tr('unresolved')}</p>
                </div>
              )}
            </Card>

            <Card className="p-5">
              <p className="eyebrow">{tr('weeklyLoad')}</p>
              {!week ? <p className="mt-3 text-[0.8125rem] text-muted-foreground">{tr('planEmpty')}</p> : (
                <div className="mt-3 space-y-3 text-[0.8125rem]">
                  <div className="flex items-center justify-between gap-2"><span>{tr('thisWeek')}</span><b className="tabular-nums">{nf(week.weeklyMinutes)} {tr('minShort')}</b></div>
                  <div className="flex items-center justify-between gap-2"><span>{tr('dueNow')}</span><b className="tabular-nums">{nf(week.dueNow)}</b></div>
                  <div className="flex items-center justify-between gap-2"><span>{tr('estimatedTime')}</span><b className="tabular-nums">{nf(week.estimatedMinutes)} {tr('minutesBudget')}</b></div>
                  <div className="flex items-center justify-between gap-2"><span>{tr('nextMock')}</span><b className="tabular-nums">{week.nextMock ? fd(week.nextMock) : tr('noMocks')}</b></div>
                  <div className="space-y-2 pt-2">
                    {SKILL_KEYS.map(skill => {
                      const value = week.allocation?.[skill] || 0
                      return (
                        <div key={skill}>
                          <div className="mb-1 flex items-center justify-between gap-2 text-[0.75rem] text-muted-foreground">
                            <span>{tr(SKILL_LABEL[skill])}</span><span className="tabular-nums">{nf(value)} {tr('minShort')}</span>
                          </div>
                          <Bar value={week.weeklyMinutes ? value / week.weeklyMinutes * 100 : 0} />
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="p-5">
              <p className="eyebrow">{tr('writingCriteria')}</p>
              {criteria.writing ? (
                <div className="mt-3 space-y-2 text-[0.8125rem]">
                  {[['task', 'critTask'], ['coherence', 'critCoherence'], ['lexical', 'critLexical'], ['grammar', 'critGrammar']].map(([key, label]) => (
                    <div key={key} className="flex items-center justify-between gap-2">
                      <span>{tr(label)}</span><b className="tabular-nums">{nf(criteria.writing[key])}</b>
                    </div>
                  ))}
                </div>
              ) : <p className="mt-3 text-[0.8125rem] text-muted-foreground">{tr('noCriteriaData')}</p>}
            </Card>
            <Card className="p-5">
              <p className="eyebrow">{tr('speakingCriteria')}</p>
              {criteria.speaking ? (
                <div className="mt-3 space-y-2 text-[0.8125rem]">
                  {[['fluency', 'critFluency'], ['lexical', 'critLexical'], ['grammar', 'critGrammar'], ['pronunciation', 'critPronunciation']].map(([key, label]) => (
                    <div key={key} className="flex items-center justify-between gap-2">
                      <span>{tr(label)}</span><b className="tabular-nums">{nf(criteria.speaking[key])}</b>
                    </div>
                  ))}
                </div>
              ) : <p className="mt-3 text-[0.8125rem] text-muted-foreground">{tr('noCriteriaData')}</p>}
            </Card>
            <Card className="p-5">
              <p className="eyebrow">{tr('vocabularyProgress')}</p>
              {memory.totalCards > 0 ? (
                <div className="mt-3 space-y-2 text-[0.8125rem]">
                  <div className="flex items-center justify-between gap-2"><span>{tr('ieltsCards')}</span><b className="tabular-nums">{nf(memory.totalCards)}</b></div>
                  <div className="flex items-center justify-between gap-2"><span>{tr('dueNow')}</span><b className="tabular-nums">{nf(memory.due)}</b></div>
                  <div className="flex items-center justify-between gap-2"><span>{tr('leechCount')}</span><b className="tabular-nums">{nf(memory.leechCount)}</b></div>
                </div>
              ) : <p className="mt-3 text-[0.8125rem] text-muted-foreground">{tr('noVocabData')}</p>}
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}
