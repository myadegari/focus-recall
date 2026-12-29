import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../../store'
import { Card, Button, Badge, Input, Textarea } from '../../ui'
import { ieltsRepository } from '../repository'
import { normalizeEntity, newId } from '../model'
import { loadSampleContent } from '../samples'
import ErrorNoteForm from './ErrorNoteForm'
import { requestAi, getApiKey, writingFeedbackMessages } from '../ai'

const criteria = ['task', 'coherence', 'lexical', 'grammar']
const criteriaKeys = {
  task: 'critTask',
  coherence: 'critCoherence',
  lexical: 'critLexical',
  grammar: 'critGrammar',
}
const countWords = text => {
  const words = String(text || '').trim().match(/\S+/g)
  return words ? words.length : 0
}

export default function WritingLab() {
  const { S, tr, nf, fmt } = useApp()
  const [prompts, setPrompts] = useState([])
  const [attempts, setAttempts] = useState([])
  const [active, setActive] = useState(null)
  const [text, setText] = useState('')
  const [planning, setPlanning] = useState('')
  const [elapsed, setElapsed] = useState(0)
  const [finished, setFinished] = useState(false)
  const [timeUp, setTimeUp] = useState(false)
  const [scores, setScores] = useState({ task: 0, coherence: 0, lexical: 0, grammar: 0 })
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [showModel, setShowModel] = useState(false)
  const [compare, setCompare] = useState(null)
  const [busy, setBusy] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiError, setAiError] = useState('')
  const saveTimer = useRef(null)

  const load = async () => {
    setLoading(true)
    try {
      const [promptResult, attemptResult] = await Promise.all([
        ieltsRepository.list('writingPrompts'),
        ieltsRepository.list('writingAttempts'),
      ])
      if (!promptResult?.ok) setError(promptResult?.error || 'Could not load writing prompts')
      else setPrompts(promptResult.items || [])
      if (!attemptResult?.ok) setError(attemptResult?.error || 'Could not load writing attempts')
      else setAttempts(attemptResult.items || [])
    } catch (e) {
      setError(e?.message || 'Could not load the writing lab')
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [])

  const history = useMemo(() => {
    if (!active) return []
    return attempts
      .filter(row => row?.data?.promptId === active.prompt.id && row.id !== active.attempt.id)
      .sort((a, b) => String(b.data.createdAt || '').localeCompare(String(a.data.createdAt || '')))
  }, [attempts, active])

  const timeLimit = active?.prompt?.timeLimitSec || 0
  const remaining = timeLimit ? Math.max(0, timeLimit - elapsed) : 0

  const persist = async (patch = {}) => {
    if (!active) return { ok: false }
    const next = normalizeEntity('writingAttempts', {
      ...active.attempt, text, planning, wordCount: countWords(text), durationSec: elapsed,
      selfScores: scores, ...patch,
    })
    const result = await ieltsRepository.put('writingAttempts', next.id, next)
    if (result?.ok) {
      setActive(previous => previous ? { ...previous, attempt: next } : previous)
      setSaved(true)
    } else setError(result?.error || 'Could not save the writing attempt')
    return result
  }

  useEffect(() => {
    if (!active || finished || timeUp) return
    const id = setInterval(() => setElapsed(value => value + 1), 1000)
    return () => clearInterval(id)
  }, [active?.attempt?.id, finished, timeUp])

  useEffect(() => {
    if (!active || finished || timeUp || !timeLimit) return
    if (elapsed >= timeLimit) setTimeUp(true)
  }, [elapsed, active, finished, timeUp, timeLimit])

  useEffect(() => {
    if (!active) return
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => { persist().catch(() => {}) }, 700)
    return () => clearTimeout(saveTimer.current)
  }, [active?.attempt?.id, text, planning, elapsed, scores])

  const start = async (prompt, draftOf = '') => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const attempt = normalizeEntity('writingAttempts', {
        id: newId('wattempt'), promptId: prompt.id, text: '', wordCount: 0,
        durationSec: 0, draftOf, planning: '', selfScores: { task: 0, coherence: 0, lexical: 0, grammar: 0 },
      })
      const result = await ieltsRepository.put('writingAttempts', attempt.id, attempt)
      if (!result?.ok) { setError(result?.error || 'Could not start the writing attempt'); return }
      setActive({ prompt, attempt })
      setText('')
      setPlanning('')
      setScores({ task: 0, coherence: 0, lexical: 0, grammar: 0 })
      setElapsed(0)
      setFinished(false)
      setTimeUp(false)
      setSaved(false)
      setShowModel(false)
      setCompare(null)
    } catch (e) {
      setError(e?.message || 'Could not start the writing attempt')
    } finally {
      setBusy(false)
    }
  }

  const finish = async () => {
    const result = await persist()
    if (result?.ok) {
      setFinished(true)
      setSaved(true)
      await load()
    }
  }

  const saveScores = async () => {
    const result = await persist({ selfScores: scores })
    if (result?.ok) setSaved(true)
  }

  const getFeedback = async () => {
    if (!active || aiBusy) return
    if (!S.cfg.ai?.consent) { setAiError(tr('aiConsentRequired')); return }
    setAiBusy(true); setAiError('')
    try {
      const feedback = await requestAi(writingFeedbackMessages({
        prompt: active.prompt.prompt, text, selfScores: scores, lang: S.cfg.lang,
      }), { cfg: S.cfg.ai, apiKey: getApiKey() })
      const entry = {
        id: newId('fb'), kind: 'ai', text: feedback, provider: S.cfg.ai.provider,
        model: S.cfg.ai.model, createdAt: new Date().toISOString(),
      }
      const result = await persist({ feedbackEntries: [...(active.attempt.feedbackEntries || []), entry] })
      if (!result?.ok) setAiError(result?.error || tr('aiFailed'))
    } catch (e) { setAiError(e?.message || tr('aiFailed')) }
    finally { setAiBusy(false) }
  }

  const loadSamples = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const result = await loadSampleContent()
      if (!result?.ok) setError(result?.error || 'Could not load sample content')
      else await load()
    } catch (e) {
      setError(e?.message || 'Could not load sample content')
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <Card className="p-6"><p className="text-[0.875rem] text-muted-foreground">{tr('loading')}</p></Card>

  if (active) {
    const prompt = active.prompt
    const aiFeedback = [...(active.attempt.feedbackEntries || [])].reverse().find(entry => entry.kind === 'ai')
    return (
      <div>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[1.125rem] font-semibold tracking-[-.02em]">{prompt.title || tr(prompt.task === 'task2' ? 'task2' : 'task1')}</h2>
            <p className="mt-1 text-[0.8125rem] leading-relaxed text-muted-foreground">{prompt.prompt}</p>
          </div>
          <Button variant="ghost" size="sm" onClick={() => { setActive(null); setFinished(false) }}>{tr('backToPractice')}</Button>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="space-y-4">
            <Card className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[0.8125rem]">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge>{tr(prompt.task === 'task2' ? 'task2' : 'task1')}</Badge>
                  {prompt.minWords ? <span className="text-muted-foreground">{tr('minWords')}: {nf(prompt.minWords)}</span> : null}
                </div>
                <div className="flex items-center gap-2">
                  {!!timeLimit && <Badge>{tr('timeLeft')}: {fmt(remaining)}</Badge>}
                  <Badge>{tr('wordCount')}: {nf(countWords(text))}</Badge>
                  {saved && <Badge>{tr('draftSaved')}</Badge>}
                </div>
              </div>
              {timeUp && <p className="mt-3 rounded-[10px] bg-warning/10 px-3 py-2 text-[0.75rem] text-warning">{tr('writingTimeUp')}</p>}
              <label className="mt-4 block text-[0.75rem] font-medium text-muted-foreground" htmlFor="writing-planning">{tr('planning')}</label>
              <Textarea id="writing-planning" value={planning} onChange={event => setPlanning(event.target.value)}
                className="mt-1.5 min-h-24" disabled={finished} />
              <label className="mt-4 block text-[0.75rem] font-medium text-muted-foreground" htmlFor="writing-answer">{tr('essayDraft')}</label>
              <Textarea id="writing-answer" value={text} onChange={event => setText(event.target.value)}
                className="mt-1.5 min-h-[20rem] text-[0.9375rem] leading-relaxed" disabled={finished} />
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {!finished
                  ? <Button size="sm" onClick={finish} disabled={!text.trim()}>{tr('finishWriting')}</Button>
                  : <Button size="sm" variant="outline" onClick={() => start(prompt, active.attempt.id)}>{tr('startWriting')}</Button>}
                {prompt.modelAnswer && <Button size="sm" variant="ghost" onClick={() => setShowModel(value => !value)}>{showModel ? tr('hideModel') : tr('showModel')}</Button>}
              </div>
              {showModel && prompt.modelAnswer && <div className="mt-3 rounded-[12px] bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] p-4 text-[0.875rem] leading-relaxed">{prompt.modelAnswer}</div>}
            </Card>

            {finished && (
              <Card className="p-5">
                <p className="eyebrow">{tr('selfAssessment')}</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {criteria.map(key => (
                    <label key={key} className="flex items-center justify-between gap-3 text-[0.8125rem]">
                      <span className="text-muted-foreground">{tr(criteriaKeys[key])}</span>
                      <Input type="number" min="0" max="9" step="0.5" value={scores[key]}
                        aria-label={tr(criteriaKeys[key])}
                        onChange={event => setScores(previous => ({ ...previous, [key]: Number(event.target.value) }))}
                        className="h-9 w-20 text-center tabular-nums" />
                    </label>
                  ))}
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Button size="sm" onClick={saveScores}>{tr('saveScores')}</Button>
                  {saved && <span className="text-[0.75rem] text-success">{tr('scoresSaved')}</span>}
                </div>
                <ErrorNoteForm sourceType="writing" sourceId={active.attempt.id} skill="writing" />
                <div className="mt-4 border-t border-border/60 pt-4">
                  <p className="eyebrow">{tr('aiFeedback')}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="outline" disabled={aiBusy} onClick={getFeedback}>{aiBusy ? tr('aiWorking') : tr('getAiFeedback')}</Button>
                  </div>
                  {aiError && <p role="alert" className="mt-2 text-[0.75rem] text-destructive">{aiError}</p>}
                  <p className="mt-2 text-[0.75rem] leading-relaxed text-muted-foreground">{tr('aiFeedbackEstimate')}</p>
                  {aiFeedback && <p className="mt-3 whitespace-pre-wrap rounded-[12px] bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] p-4 text-[0.8125rem] leading-relaxed">{aiFeedback.text}</p>}
                </div>
              </Card>
            )}
          </div>

          <div className="space-y-4">
            {history.length > 0 && (
              <Card className="p-5">
                <p className="eyebrow">{tr('previousDrafts')}</p>
                <div className="mt-3 space-y-2">
                  {history.map(row => (
                    <div key={row.id} className="border-b border-border/60 pb-2 last:border-0 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[0.75rem] text-muted-foreground">{row.data.createdAt?.slice(0, 10)}</span>
                        <span className="text-[0.75rem] tabular-nums text-muted-foreground">{nf(row.data.wordCount || 0)} {tr('wordCount')}</span>
                      </div>
                      <Button variant="ghost" size="xs" onClick={() => setCompare(compare?.id === row.id ? null : row)}>
                        {compare?.id === row.id ? tr('hide') : tr('compareDraft')}
                      </Button>
                      {compare?.id === row.id && <p className="mt-2 whitespace-pre-wrap text-[0.75rem] leading-relaxed text-muted-foreground">{row.data.text}</p>}
                    </div>
                  ))}
                </div>
              </Card>
            )}
            <Card className="p-5">
              <p className="eyebrow">{tr('writingLab')}</p>
              <p className="mt-2 text-[0.75rem] leading-relaxed text-muted-foreground">{tr('writingLabSub')}</p>
            </Card>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[1.125rem] font-semibold tracking-[-.02em]">{tr('writingLab')}</h2>
          <p className="mt-1 text-[0.8125rem] leading-relaxed text-muted-foreground">{tr('writingLabSub')}</p>
        </div>
        {error && <p role="alert" className="text-[0.75rem] text-destructive">{error}</p>}
      </div>
      {prompts.length === 0 ? (
        <Card className="p-8">
          <p className="text-[0.875rem] text-muted-foreground">{tr('noWritingPrompts')}</p>
          <Button className="mt-4" disabled={busy} onClick={loadSamples}>{tr('loadSamples')}</Button>
        </Card>
      ) : (
        <div className="space-y-4">
          {prompts.map(row => {
            const prompt = row.data
            return (
              <Card key={row.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge>{tr(prompt.task === 'task2' ? 'task2' : 'task1')}</Badge>
                      {prompt.taskType && <span className="text-[0.75rem] text-muted-foreground">{prompt.taskType}</span>}
                    </div>
                    <h3 className="mt-2 text-[0.9375rem] font-semibold">{prompt.title || prompt.prompt?.slice(0, 80)}</h3>
                    <p className="mt-1 text-[0.8125rem] leading-relaxed text-muted-foreground">{prompt.prompt}</p>
                    <p className="mt-2 text-[0.75rem] text-muted-foreground">{nf(prompt.minWords || 0)} {tr('wordCount')} · {fmt(prompt.timeLimitSec || 0)}</p>
                  </div>
                  <Button size="sm" disabled={busy} onClick={() => start(prompt)}>{tr('startWriting')}</Button>
                </div>
              </Card>
            )
          })}
          <div className="flex justify-end"><Button variant="ghost" size="sm" disabled={busy} onClick={loadSamples}>{tr('loadSamples')}</Button></div>
        </div>
      )}
    </div>
  )
}
