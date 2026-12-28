import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../../store'
import { PageHeader, Card, Button, Badge, Bar } from '../../ui'
import { ieltsRepository } from '../repository'
import { normalizeEntity, ERROR_CATEGORIES } from '../model'
import { flattenQuestions, gradeAttempt } from '../scoring'
import { errorLabelKey } from '../errors'
import QuestionRenderer from './QuestionRenderer'

const toAnswerArray = answers => Object.entries(answers).map(([questionId, answer]) => ({
  questionId,
  value: answer.value ?? '',
  flagged: !!answer.flagged,
  timeSec: Number(answer.timeSec) || 0,
}))

function isBlank(value) {
  return value == null || value === '' || (Array.isArray(value) && value.length === 0)
}

export default function TestRunner({ test, attempt, onExit, onFinished }) {
  const { tr, nf, fmt } = useApp()
  const questions = useMemo(() => flattenQuestions(test), [test])
  const [answers, setAnswers] = useState(() => Object.fromEntries((attempt?.answers || []).map(answer => [answer.questionId, answer])))
  const answersRef = useRef(answers)
  answersRef.current = answers
  const firstUnanswered = Math.max(0, questions.findIndex(question => !answers[question.id]?.value))
  const [active, setActive] = useState(firstUnanswered)
  const [finished, setFinished] = useState(false)
  const [timedOut, setTimedOut] = useState(false)
  const [result, setResult] = useState(null)
  const [remaining, setRemaining] = useState(() => Number.isFinite(+attempt?.remainingSec) ? +attempt.remainingSec : Number(test.durationSec) || 0)
  const remainingRef = useRef(remaining)
  remainingRef.current = remaining
  const [audioSrc, setAudioSrc] = useState('')
  const [showTranscript, setShowTranscript] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [errorCats, setErrorCats] = useState({})
  const [savedErrors, setSavedErrors] = useState({})
  const [audioPlays, setAudioPlays] = useState(0)
  const writeRef = useRef(Promise.resolve())
  const finishedRef = useRef(false)
  const activeStartedRef = useRef(Date.now())
  const finishRef = useRef(null)
  const mode = attempt?.mode || 'practice'

  const activeQuestion = questions[active] || null
  const section = activeQuestion
    ? (test.sections || []).find(item => item.id === activeQuestion.sectionId) || (test.sections || [])[0]
    : (test.sections || [])[0]
  const answeredCount = questions.filter(question => !isBlank(answers[question.id]?.value)).length

  const buildAttempt = overrides => ({
    ...attempt,
    id: attempt.id,
    testId: test.id,
    mode,
    status: 'in_progress',
    startedAt: attempt.startedAt || new Date().toISOString(),
    answers: toAnswerArray(answersRef.current),
    remainingSec: remainingRef.current,
    ...overrides,
  })

  const saveAttempt = data => {
    const run = writeRef.current.then(() => ieltsRepository.put('attempts', data.id, data))
    writeRef.current = run.catch(error => {
      setSaveError(error?.message || 'Could not save the attempt')
      return { ok: false, error: error?.message || 'Could not save the attempt' }
    })
    return run
  }

  const applyAnswer = (questionId, patch) => {
    const next = {
      ...answersRef.current,
      [questionId]: { ...(answersRef.current[questionId] || {}), ...patch },
    }
    answersRef.current = next
    setAnswers(next)
    saveAttempt(buildAttempt()).catch(() => {})
  }

  const commitActiveTime = () => {
    const question = questions[active]
    if (!question) return
    const elapsed = Math.max(0, Math.round((Date.now() - activeStartedRef.current) / 1000))
    activeStartedRef.current = Date.now()
    if (!elapsed) return
    const previous = answersRef.current[question.id] || {}
    applyAnswer(question.id, { timeSec: Math.max(0, Number(previous.timeSec) || 0) + elapsed })
  }

  const goTo = index => {
    if (index < 0 || index >= questions.length || index === active) return
    commitActiveTime()
    setActive(index)
  }

  // Autosave the timer periodically so a crash does not lose most of the time.
  useEffect(() => {
    if (finished || !(Number(test.durationSec) > 0)) return
    const timer = setInterval(() => {
      if (finishedRef.current) return
      const next = Math.max(0, remainingRef.current - 1)
      remainingRef.current = next
      setRemaining(next)
      if (next === 0) finishRef.current?.(true)
    }, 1000)
    return () => clearInterval(timer)
  }, [finished, test.durationSec])

  useEffect(() => {
    const timer = setInterval(() => {
      if (finishedRef.current || !(Number(test.durationSec) > 0)) return
      saveAttempt(buildAttempt({ status: 'in_progress' })).catch(() => {})
    }, 10000)
    return () => clearInterval(timer)
  }, [test.durationSec])

  useEffect(() => {
    const assetId = section?.audioAssetId
    if (!assetId) { setAudioSrc(''); return }
    let alive = true
    ieltsRepository.assetRead(assetId).then(result => {
      if (!alive) return
      setAudioSrc(result?.ok ? `data:${result.asset.mime};base64,${result.data}` : '')
    }).catch(() => { if (alive) setAudioSrc('') })
    return () => { alive = false }
  }, [section?.audioAssetId])

  const finish = async (timeUp = false) => {
    if (finishedRef.current) return
    finishedRef.current = true
    commitActiveTime()
    const graded = gradeAttempt(test, answersRef.current)
    const finalAnswers = graded.answers.map(answer => ({
      ...answer,
      flagged: !!answersRef.current[answer.questionId]?.flagged,
    }))
    const spent = Math.max(0, (Number(test.durationSec) || 0) - remainingRef.current)
    const finalAttempt = normalizeEntity('attempts', {
      ...attempt,
      status: 'finished',
      finishedAt: new Date().toISOString(),
      durationSec: spent,
      remainingSec: remainingRef.current,
      answers: finalAnswers,
      rawScore: graded.rawScore,
      totalPoints: graded.totalPoints,
      totalQuestions: graded.totalQuestions,
      band: graded.band,
      scoredRaw: graded.scoredRaw,
      scaled: graded.scaled,
      byType: graded.byType,
    })
    try { await saveAttempt(finalAttempt) } catch (error) { setSaveError(error?.message || 'Could not save the finished attempt') }
    setResult(finalAttempt)
    setTimedOut(timeUp)
    setFinished(true)
    onFinished?.(finalAttempt)
  }
  finishRef.current = finish

  const exit = async () => {
    if (!finished) {
      try { await saveAttempt(buildAttempt({ status: 'in_progress' })) } catch {}
    }
    onExit?.()
  }

  const saveErrorFor = async question => {
    const category = errorCats[question.id] || 'other'
    const entry = normalizeEntity('errors', {
      id: `error-${attempt.id}-${question.id}`,
      sourceType: 'question',
      sourceId: question.id,
      attemptId: attempt.id,
      questionId: question.id,
      skill: question.skill,
      category,
      note: '',
      prompt: question.prompt,
      answer: question.answer,
      explanation: question.explanation || '',
      resolved: false,
    })
    const res = await ieltsRepository.put('errors', entry.id, entry)
    if (res?.ok) setSavedErrors(previous => ({ ...previous, [question.id]: true }))
  }

  if (finished && result) {
    const answered = new Map(result.answers.map(answer => [answer.questionId, answer]))
    const wrong = result.answers.filter(answer => !answer.correct)
    return (
      <div>
        <PageHeader title={test.title || tr('practice')} sub={tr('reviewAnswers')}
          action={<Button variant="outline" size="sm" onClick={() => onExit?.()}>{tr('backToPractice')}</Button>} />
        {timedOut && <Card className="mb-4 p-4"><p className="text-[0.8125rem] text-destructive">{tr('timedOut')}</p></Card>}
        <div className="grid gap-4 md:grid-cols-3">
          <Card className="p-5">
            <p className="eyebrow">{tr('score')}</p>
            <b className="mt-2 block text-[2rem] leading-none tabular-nums">{nf(result.rawScore)} / {nf(result.totalPoints)}</b>
          </Card>
          <Card className="p-5">
            <p className="eyebrow">{tr('band')}</p>
            <b className="mt-2 block text-[2rem] leading-none tabular-nums">{nf(result.band)}</b>
          </Card>
          <Card className="p-5">
            <p className="eyebrow">{tr('accuracy')}</p>
            <b className="mt-2 block text-[2rem] leading-none tabular-nums">{nf(result.totalQuestions ? Math.round((result.rawScore / result.totalPoints) * 100) : 0)}%</b>
          </Card>
        </div>

        <Card className="mt-4 p-5">
          <p className="eyebrow">{tr('questionType')}</p>
          <div className="mt-3 space-y-2">
            {Object.entries(result.byType || {}).map(([type, stats]) => (
              <div key={type} className="grid grid-cols-[minmax(0,1fr)_8rem] items-center gap-3 text-[0.8125rem]">
                <span className="truncate">{type}</span>
                <span className="text-end tabular-nums text-muted-foreground">{nf(stats.correct)} / {nf(stats.total)}</span>
                <Bar value={stats.total ? stats.correct / stats.total * 100 : 0} className="col-span-2" />
              </div>
            ))}
          </div>
        </Card>

        <Card className="mt-4 p-5">
          <p className="eyebrow">{tr('reviewAnswers')}</p>
          <div className="mt-3 divide-y divide-border/60">
            {questions.map((question, index) => {
              const answer = answered.get(question.id)
              const correct = !!answer?.correct
              return (
                <div key={question.id} className="py-4">
                  <div className="flex items-start gap-2">
                    <Badge>{nf(index + 1)}</Badge>
                    <p className="min-w-0 flex-1 whitespace-pre-wrap text-[0.875rem] font-medium">{question.prompt}</p>
                    <span className={correct ? 'shrink-0 text-[0.75rem] font-medium text-success' : 'shrink-0 text-[0.75rem] font-medium text-destructive'}>{correct ? '✓' : '×'}</span>
                  </div>
                  <div className="mt-2 grid gap-1.5 ps-9 text-[0.75rem] leading-relaxed">
                    <p><span className="text-muted-foreground">{tr('yourAnswer')}: </span>{String(answer?.value ?? '') || '—'}</p>
                    <p><span className="text-muted-foreground">{tr('correctAnswer')}: </span><b>{question.answer}</b></p>
                    {question.explanation && <p><span className="text-muted-foreground">{tr('explanation')}: </span>{question.explanation}</p>}
                  </div>
                  {!correct && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 ps-9">
                      <label className="text-[0.75rem] text-muted-foreground" htmlFor={`error-cat-${question.id}`}>{tr('errorCategory')}</label>
                      <select id={`error-cat-${question.id}`} value={errorCats[question.id] || 'other'}
                        onChange={event => setErrorCats(previous => ({ ...previous, [question.id]: event.target.value }))}
                        className="h-8 rounded-[8px] border border-border bg-input px-2 text-[0.75rem]">
                        {ERROR_CATEGORIES.map(category => <option key={category} value={category}>{tr(errorLabelKey(category))}</option>)}
                      </select>
                      <Button size="xs" variant="outline" onClick={() => saveErrorFor(question)}>
                        {savedErrors[question.id] ? tr('errorSaved') : tr('addToError')}
                      </Button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          {wrong.length === 0 && <p className="mt-3 text-[0.8125rem] text-success">{tr('allCorrect')}</p>}
        </Card>
        {saveError && <p role="alert" className="mt-3 text-[0.75rem] text-destructive">{saveError}</p>}
      </div>
    )
  }

  if (!activeQuestion) {
    return (
      <div>
        <PageHeader title={test.title || tr('practice')} />
        <Card className="p-6">
          <p className="text-[0.875rem] text-muted-foreground">{tr('noTests')}</p>
          <Button className="mt-4" variant="outline" onClick={exit}>{tr('backToPractice')}</Button>
        </Card>
      </div>
    )
  }

  const answer = answers[activeQuestion.id] || {}
  const flagged = !!answer.flagged
  const isLast = active === questions.length - 1

  return (
    <div>
      <PageHeader title={test.title || tr('practice')} sub={tr(mode === 'mock' ? 'modeMock' : 'modePractice')}
        action={<Button variant="ghost" size="sm" onClick={exit}>{tr('exitTest')}</Button>} />
      <Card className="mb-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 text-[0.8125rem]">
          <span><b>{tr('questionOf').replace('{n}', nf(active + 1)).replace('{t}', nf(questions.length))}</b></span>
          <div className="flex items-center gap-2">
            <Badge>{nf(answeredCount)} / {nf(questions.length)}</Badge>
            {!!test.durationSec && <Badge>{tr('timeLeft')}: {fmt(remaining)}</Badge>}
          </div>
        </div>
        <Bar className="mt-3" value={questions.length ? (active / questions.length) * 100 : 0} />
      </Card>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,.95fr)]">
        <Card className="p-5">
          {section?.title && <p className="eyebrow">{section.title}</p>}
          {section?.audioAssetId && (
            <div className="mt-3">
              {audioSrc
                ? <audio controls src={audioSrc} className="w-full" onPlay={event => {
                    const next = audioPlays + 1
                    if (mode === 'mock' && next > 1) {
                      event.currentTarget.pause()
                      event.currentTarget.currentTime = 0
                      return
                    }
                    setAudioPlays(next)
                  }}
                    onLoadedMetadata={event => { if (mode === 'mock') event.currentTarget.currentTime = 0 }} />
                : <p className="text-[0.8125rem] text-muted-foreground">{tr('audioUnavailable')}</p>}
              {(mode !== 'mock' || finished || !audioSrc) && section?.transcript && (
                <div className="mt-3">
                  <Button variant="ghost" size="xs" onClick={() => setShowTranscript(value => !value)}>
                    {showTranscript ? tr('hideTranscript') : tr('showTranscript')}
                  </Button>
                  {showTranscript && <p className="mt-2 whitespace-pre-wrap text-[0.8125rem] leading-relaxed text-muted-foreground">{section.transcript}</p>}
                </div>
              )}
            </div>
          )}
          {section?.passage && <div className="mt-3 whitespace-pre-wrap text-[0.875rem] leading-relaxed">{section.passage}</div>}
          {section?.instructions && <p className="mt-3 text-[0.75rem] text-muted-foreground">{section.instructions}</p>}
          {section?.audioAssetId && mode === 'mock' && <p className="mt-2 text-[0.6875rem] text-muted-foreground">{nf(audioPlays)} {tr('playsLabel')}</p>}
        </Card>

        <Card className="p-5">
          <QuestionRenderer question={activeQuestion} value={answer.value ?? ''} onChange={value => applyAnswer(activeQuestion.id, { value })} />
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border/60 pt-4">
            <Button variant="outline" size="sm" disabled={active === 0} onClick={() => goTo(active - 1)}>{tr('previous')}</Button>
            <Button variant="outline" size="sm" disabled={isLast} onClick={() => goTo(active + 1)}>{tr('next')}</Button>
            <Button variant={flagged ? 'secondary' : 'ghost'} size="sm" onClick={() => applyAnswer(activeQuestion.id, { flagged: !flagged })}>
              {flagged ? tr('flagged') : tr('flag')}
            </Button>
            <Button className="ms-auto" size="sm" onClick={() => (isLast ? finish() : goTo(active + 1))}>
              {isLast ? tr('finishTest') : tr('next')}
            </Button>
          </div>
        </Card>
      </div>
      {saveError && <p role="alert" className="mt-3 text-[0.75rem] text-destructive">{saveError}</p>}
    </div>
  )
}
