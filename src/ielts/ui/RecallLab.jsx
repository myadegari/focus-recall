import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../../store'
import { Card, Button, Badge, Input, Textarea, Label, Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../../ui'
import Modal from '../../components/Modal'
import { ieltsRepository } from '../repository'
import { normalizeEntity, newId } from '../model'
import { loadSampleContent } from '../samples'
import { pickInterleaved, recallStats, recallTimeLimit, RECALL_KIND_LABEL_KEYS } from '../recall'

const KINDS = ['short-answer', 'free-recall', 'teach-back', 'timed-quiz']

export default function RecallLab() {
  const { tr, nf, fmt, notify } = useApp()
  const [prompts, setPrompts] = useState([])
  const [responses, setResponses] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [newKind, setNewKind] = useState('short-answer')
  const [newPrompt, setNewPrompt] = useState('')
  const [newPoints, setNewPoints] = useState('')
  const [session, setSession] = useState([])
  const [index, setIndex] = useState(0)
  const [responseText, setResponseText] = useState('')
  const [elapsed, setElapsed] = useState(0)
  const [timedOut, setTimedOut] = useState(false)
  const [finished, setFinished] = useState(false)
  const [score, setScore] = useState(0)
  const [sessionDone, setSessionDone] = useState(false)
  const [sessionScores, setSessionScores] = useState([])
  const finishRef = useRef(null)

  const load = async () => {
    setLoading(true)
    try {
      const [promptResult, responseResult] = await Promise.all([
        ieltsRepository.list('recallPrompts'), ieltsRepository.list('recallResponses'),
      ])
      setPrompts((promptResult?.items || []).map(row => row.data).filter(Boolean))
      setResponses((responseResult?.items || []).map(row => row.data).filter(Boolean))
    } catch (e) { setError(e?.message || 'Could not load recall prompts') }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])

  const active = session[index] || null
  const limits = active ? recallTimeLimit(active) : 0
  const stats = useMemo(() => recallStats(responses), [responses])

  useEffect(() => {
    if (!active || finished || timedOut || !limits) return
    const id = setInterval(() => setElapsed(value => value + 1), 1000)
    return () => clearInterval(id)
  }, [active?.id, finished, timedOut, limits])

  useEffect(() => {
    if (!active || finished || timedOut || !limits) return
    if (elapsed >= limits) {
      setTimedOut(true)
      finishRef.current?.()
    }
  }, [elapsed, active, finished, timedOut, limits])

  const begin = list => {
    if (!list.length) return
    setSession(list)
    setIndex(0)
    setResponseText('')
    setElapsed(0)
    setTimedOut(false)
    setFinished(false)
    setScore(0)
    setSessionDone(false)
    setSessionScores([])
    setError('')
  }

  const start = prompt => begin([prompt])
  const startInterleaved = () => begin(pickInterleaved(prompts, { limit: Math.min(5, prompts.length) }))

  const finish = () => {
    if (!active || finished || !responseText.trim()) return
    setFinished(true)
  }
  finishRef.current = finish

  const saveResponse = async () => {
    if (!active || !responseText.trim() || busy) return
    setBusy(true)
    try {
      const response = normalizeEntity('recallResponses', {
        id: newId('rresp'), promptId: active.id, text: responseText.trim(), timeSec: elapsed, selfScore: Number(score),
      })
      const result = await ieltsRepository.put('recallResponses', response.id, response)
      if (!result?.ok) { setError(result?.error || 'Could not save the response'); return }
      const nextScores = [...sessionScores, Number(score)]
      setSessionScores(nextScores)
      setResponses(previous => [...previous, response])
      notify(tr('responseSaved'), '')
      if (index + 1 < session.length) {
        setIndex(index + 1)
        setResponseText('')
        setElapsed(0)
        setTimedOut(false)
        setFinished(false)
        setScore(0)
      } else {
        setSessionDone(true)
      }
    } catch (e) { setError(e?.message || 'Could not save the response') }
    finally { setBusy(false) }
  }

  const createPrompt = async () => {
    if (!newPrompt.trim() || busy) return
    setBusy(true)
    try {
      const prompt = normalizeEntity('recallPrompts', {
        id: newId('recall'), kind: newKind, prompt: newPrompt.trim(),
        expectedPoints: newPoints.split(/[,،\n]/).map(point => point.trim()).filter(Boolean),
      })
      const result = await ieltsRepository.put('recallPrompts', prompt.id, prompt)
      if (!result?.ok) { setError(result?.error || 'Could not create the prompt'); return }
      setPrompts(previous => [...previous, prompt])
      setCreateOpen(false); setNewPrompt(''); setNewPoints(''); setNewKind('short-answer')
      notify(tr('promptCreated'), '')
    } catch (e) { setError(e?.message || 'Could not create the prompt') }
    finally { setBusy(false) }
  }

  const loadSamples = async () => {
    if (busy) return
    setBusy(true)
    try {
      const result = await loadSampleContent()
      if (!result?.ok) setError(result?.error || 'Could not load sample content')
      else await load()
    } catch (e) { setError(e?.message || 'Could not load sample content') }
    finally { setBusy(false) }
  }

  const kindLabel = kind => tr(RECALL_KIND_LABEL_KEYS[kind] || 'activeRecall')
  const back = () => { setSession([]); setIndex(0); setSessionDone(false); setResponseText(''); setElapsed(0) }

  if (loading) return <Card className="p-6"><p className="text-[0.875rem] text-muted-foreground">{tr('loading')}</p></Card>

  if (sessionDone) {
    return (
      <div>
        <div className="mb-4">
          <h2 className="text-[1.125rem] font-semibold tracking-[-.02em]">{tr('sessionComplete')}</h2>
          <p className="mt-1 text-[0.8125rem] text-muted-foreground">{tr('recallSub')}</p>
        </div>
        <Card className="p-6">
          <p className="eyebrow">{tr('averageScore')}</p>
          <b className="mt-2 block text-[2rem] tabular-nums">{nf(Math.round((sessionScores.reduce((sum, value) => sum + value, 0) / Math.max(1, sessionScores.length)) * 10) / 10)}</b>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={startInterleaved}>{tr('practiceAgain')}</Button>
            <Button variant="outline" onClick={back}>{tr('backToRecall')}</Button>
          </div>
        </Card>
      </div>
    )
  }

  if (active) {
    return (
      <div>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{kindLabel(active.kind)}</Badge>
              <span className="text-[0.75rem] text-muted-foreground">{tr('questionOf').replace('{n}', nf(index + 1)).replace('{t}', nf(session.length))}</span>
              {!!limits && <Badge>{tr('timeLeft')}: {fmt(Math.max(0, limits - elapsed))}</Badge>}
            </div>
            <h2 className="mt-3 whitespace-pre-wrap text-[1.125rem] font-semibold leading-snug">{active.prompt}</h2>
          </div>
          <Button variant="ghost" size="sm" onClick={back}>{tr('backToRecall')}</Button>
        </div>
        <Card className="p-5">
          <p className="eyebrow">{tr('response')}</p>
          <Textarea value={responseText} onChange={event => setResponseText(event.target.value)} disabled={finished} aria-label={tr('response')}
            className="mt-2 min-h-56 text-[0.9375rem] leading-relaxed" />
          {timedOut && <p className="mt-3 rounded-[10px] bg-warning/10 px-3 py-2 text-[0.75rem] text-warning">{tr('recallTimeUp')}</p>}
          {error && <p role="alert" className="mt-3 text-[0.75rem] text-destructive">{error}</p>}
          {!finished ? (
            <div className="mt-3"><Button size="sm" onClick={finish} disabled={!responseText.trim()}>{tr('finishResponse')}</Button></div>
          ) : (
            <div className="mt-4">
              {active.expectedPoints?.length > 0 && (
                <div className="rounded-[12px] bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] p-4">
                  <p className="eyebrow">{tr('expectedPoints')}</p>
                  <ul className="mt-2 list-disc space-y-1 ps-5 text-[0.8125rem] leading-relaxed">
                    {active.expectedPoints.map(point => <li key={point}>{point}</li>)}
                  </ul>
                </div>
              )}
              <label className="mt-4 block text-[0.75rem] text-muted-foreground" htmlFor="recall-score">{tr('selfScore')}</label>
              <Input id="recall-score" type="number" min="0" max="5" step="0.5" value={score}
                onChange={event => setScore(Number(event.target.value))} className="mt-1.5 h-9 w-24 text-center tabular-nums" />
              <div className="mt-4 flex flex-wrap gap-2">
                <Button size="sm" onClick={saveResponse} disabled={busy || !responseText.trim()}>{tr('saveResponse')}</Button>
                {index + 1 < session.length && <span className="self-center text-[0.75rem] text-muted-foreground">{tr('nextPrompt')}: {nf(index + 2)}</span>}
              </div>
            </div>
          )}
        </Card>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[1.125rem] font-semibold tracking-[-.02em]">{tr('activeRecall')}</h2>
          <p className="mt-1 text-[0.8125rem] leading-relaxed text-muted-foreground">{tr('recallSub')}</p>
          {stats.count > 0 && <p className="mt-1 text-[0.75rem] text-muted-foreground">{tr('averageScore')}: {nf(Math.round(stats.average * 10) / 10)}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={busy || prompts.length < 2} onClick={startInterleaved}>{tr('startInterleaved')}</Button>
          <Button size="sm" onClick={() => setCreateOpen(true)}>{tr('createRecallPrompt')}</Button>
        </div>
      </div>
      {error && <Card className="mb-4 p-4"><p role="alert" className="text-[0.8125rem] text-destructive">{error}</p></Card>}
      {prompts.length === 0 ? (
        <Card className="p-8">
          <p className="text-[0.875rem] text-muted-foreground">{tr('noRecallPrompts')}</p>
          <Button className="mt-4" disabled={busy} onClick={loadSamples}>{tr('loadSamples')}</Button>
        </Card>
      ) : (
        <div className="space-y-4">
          {prompts.map(prompt => (
            <Card key={prompt.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <Badge>{kindLabel(prompt.kind)}</Badge>
                  <p className="mt-2 whitespace-pre-wrap text-[0.9375rem] leading-relaxed">{prompt.prompt}</p>
                  {prompt.expectedPoints?.length > 0 && <p className="mt-1 text-[0.75rem] text-muted-foreground">{prompt.expectedPoints.length} {tr('expectedPoints')}</p>}
                </div>
                <Button size="sm" disabled={busy} onClick={() => start(prompt)}>{tr('startRecall')}</Button>
              </div>
            </Card>
          ))}
          <div className="flex justify-end"><Button variant="ghost" size="sm" disabled={busy} onClick={loadSamples}>{tr('loadSamples')}</Button></div>
        </div>
      )}

      <Modal open={createOpen} onOpenChange={setCreateOpen} title={tr('createRecallPrompt')} className="sm:max-w-xl">
        <div className="mt-4 space-y-3">
          <Label htmlFor="recall-kind">{tr('recallKind')}</Label>
          <Select value={newKind} onValueChange={setNewKind}>
            <SelectTrigger id="recall-kind" aria-label={tr('recallKind')} className="h-10 w-full"><SelectValue /></SelectTrigger>
            <SelectContent position="popper">{KINDS.map(kind => <SelectItem key={kind} value={kind}>{kindLabel(kind)}</SelectItem>)}</SelectContent>
          </Select>
          <Label htmlFor="recall-prompt">{tr('recallPrompt')}</Label>
          <Textarea id="recall-prompt" value={newPrompt} onChange={event => setNewPrompt(event.target.value)} className="min-h-24" />
          <Label htmlFor="recall-points">{tr('expectedPoints')}</Label>
          <Input id="recall-points" value={newPoints} onChange={event => setNewPoints(event.target.value)} placeholder={tr('expectedPointsHint')} className="h-10" />
          <div className="flex justify-end gap-2"><Button variant="ghost" size="sm" onClick={() => setCreateOpen(false)}>{tr('cancel')}</Button><Button size="sm" disabled={busy || !newPrompt.trim()} onClick={createPrompt}>{tr('save')}</Button></div>
        </div>
      </Modal>
    </div>
  )
}
