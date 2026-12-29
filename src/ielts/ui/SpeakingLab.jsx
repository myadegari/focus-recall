import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../../store'
import { Card, Button, Badge, Input, Textarea } from '../../ui'
import { ieltsRepository } from '../repository'
import { normalizeEntity, newId } from '../model'
import { loadSampleContent } from '../samples'
import ErrorNoteForm from './ErrorNoteForm'
import { requestAi, getApiKey, speakingFeedbackMessages } from '../ai'
import {
  asrReady, speechConfig, speechSummary, synthesizeSpeech, transcribeAudio, ttsReady,
} from '../speech'

const scoreKeys = {
  fluency: 'critFluency',
  lexical: 'critLexical',
  grammar: 'critGrammar',
  pronunciation: 'critPronunciation',
}
const initialScores = { fluency: 0, lexical: 0, grammar: 0, pronunciation: 0 }

export default function SpeakingLab() {
  const { S, tr, nf, fmt, notify } = useApp()
  const [prompts, setPrompts] = useState([])
  const [attempts, setAttempts] = useState([])
  const [active, setActive] = useState(null)
  const [phase, setPhase] = useState('ready')
  const [prepLeft, setPrepLeft] = useState(0)
  const [speakLeft, setSpeakLeft] = useState(0)
  const [scores, setScores] = useState(initialScores)
  const [transcript, setTranscript] = useState('')
  const [notes, setNotes] = useState('')
  const [audioUrl, setAudioUrl] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [showModel, setShowModel] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiError, setAiError] = useState('')
  const [asrBusy, setAsrBusy] = useState(false)
  const [asrError, setAsrError] = useState('')
  const [speechInfo, setSpeechInfo] = useState(null)
  const [ttsBusy, setTtsBusy] = useState(false)
  const [ttsError, setTtsError] = useState('')
  const recordedBlobRef = useRef(null)
  const speechAudioRef = useRef(null)
  const recorderRef = useRef(null)
  const streamRef = useRef(null)
  const chunksRef = useRef([])
  const speakLeftRef = useRef(0)
  const stopRecordingRef = useRef(null)
  speakLeftRef.current = speakLeft

  const load = async () => {
    setLoading(true)
    try {
      const [promptResult, attemptResult] = await Promise.all([
        ieltsRepository.list('speakingPrompts'),
        ieltsRepository.list('speakingAttempts'),
      ])
      if (!promptResult?.ok) setError(promptResult?.error || 'Could not load speaking prompts')
      else setPrompts(promptResult.items || [])
      if (!attemptResult?.ok) setError(attemptResult?.error || 'Could not load speaking attempts')
      else setAttempts(attemptResult.items || [])
    } catch (e) {
      setError(e?.message || 'Could not load the speaking lab')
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

  useEffect(() => {
    if (phase !== 'prep') return
    const id = setInterval(() => setPrepLeft(value => Math.max(0, value - 1)), 1000)
    return () => clearInterval(id)
  }, [phase])

  useEffect(() => {
    if (phase === 'prep' && prepLeft === 0) setPhase('ready')
  }, [phase, prepLeft])

  useEffect(() => {
    if (phase !== 'recording') return
    const id = setInterval(() => setSpeakLeft(value => Math.max(0, value - 1)), 1000)
    return () => clearInterval(id)
  }, [phase])

  useEffect(() => {
    if (phase === 'recording' && speakLeft === 0) stopRecordingRef.current?.()
  }, [phase, speakLeft])

  useEffect(() => () => {
    const recorder = recorderRef.current
    if (recorder && recorder.state !== 'inactive') recorder.stop()
    streamRef.current?.getTracks?.().forEach(track => track.stop())
  }, [])

  const start = async prompt => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const attempt = normalizeEntity('speakingAttempts', {
        id: newId('sattempt'), promptId: prompt.id, audioAssetId: '', durationSec: 0,
        transcript: '', selfScores: { ...initialScores }, notes: '',
      })
      const result = await ieltsRepository.put('speakingAttempts', attempt.id, attempt)
      if (!result?.ok) { setError(result?.error || 'Could not start the speaking attempt'); return }
      setActive({ prompt, attempt })
      setPhase(prompt.prepTimeSec > 0 ? 'prep' : 'ready')
      setPrepLeft(prompt.prepTimeSec || 0)
      setSpeakLeft(prompt.speakTimeSec || 0)
      setScores({ ...initialScores })
      setTranscript('')
      setNotes('')
      setAudioUrl('')
      recordedBlobRef.current = null
      setSpeechInfo(null)
      setAsrError('')
      setTtsError('')
      setSaved(false)
      setShowModel(false)
    } catch (e) {
      setError(e?.message || 'Could not start the speaking attempt')
    } finally {
      setBusy(false)
    }
  }

  const saveAttempt = async (attempt, audioAssetId = attempt.audioAssetId) => {
    const next = normalizeEntity('speakingAttempts', {
      ...attempt, audioAssetId, selfScores: scores, transcript, notes,
    })
    const result = await ieltsRepository.put('speakingAttempts', next.id, next)
    if (result?.ok) {
      setActive(previous => previous ? { ...previous, attempt: next } : previous)
      setSaved(true)
    } else setError(result?.error || 'Could not save the speaking attempt')
    return result
  }

  const startRecording = async () => {
    if (!active) return
    setError('')
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError(tr('recordingUnavailable'))
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      chunksRef.current = []
      streamRef.current = stream
      recorderRef.current = recorder
      recorder.ondataavailable = event => { if (event.data?.size) chunksRef.current.push(event.data) }
      recorder.onstop = async () => {
        stream.getTracks().forEach(track => track.stop())
        streamRef.current = null
        recorderRef.current = null
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        let audioAssetId = ''
        try {
          const bytes = new Uint8Array(await blob.arrayBuffer())
          const asset = await ieltsRepository.assetImport({
            id: `speaking-${active.attempt.id}`, name: `speaking-${active.attempt.id}.webm`,
            mime: blob.type || 'audio/webm', bytes,
          })
          if (asset?.ok) audioAssetId = asset.asset.id
        } catch { /* the attempt can still be saved without the audio file */ }
        const nextAttempt = {
          ...active.attempt,
          audioAssetId,
          durationSec: Math.max(0, (active.prompt.speakTimeSec || 0) - speakLeftRef.current),
          selfScores: scores, transcript, notes,
        }
        await saveAttempt(nextAttempt, audioAssetId)
        recordedBlobRef.current = blob
        setAudioUrl(URL.createObjectURL(blob))
        setPhase('review')
      }
      recorder.start()
      setSpeakLeft(active.prompt.speakTimeSec || 0)
      setPhase('recording')
    } catch {
      setError(tr('microphoneError'))
    }
  }

  const stopRecording = () => {
    const recorder = recorderRef.current
    if (recorder && recorder.state !== 'inactive') recorder.stop()
  }
  stopRecordingRef.current = stopRecording

  const transcribe = async () => {
    if (asrBusy || !recordedBlobRef.current) return
    setAsrBusy(true); setAsrError('')
    try {
      const result = await transcribeAudio(recordedBlobRef.current, speechConfig(S.cfg.speech))
      setTranscript(result.text || '')
      setSpeechInfo(speechSummary(result.words || [], result.durationSec || 0))
      notify(tr('transcriptFilled'), '')
    } catch (e) { setAsrError(e?.message || tr('transcribeFailed')) }
    finally { setAsrBusy(false) }
  }

  const playWithPokka = async text => {
    if (ttsBusy || !text) return
    setTtsBusy(true); setTtsError('')
    try {
      const speech = await synthesizeSpeech(text, speechConfig(S.cfg.speech))
      const audio = speechAudioRef.current || new Audio()
      speechAudioRef.current = audio
      audio.src = speech.url
      audio.onended = () => URL.revokeObjectURL(speech.url)
      await audio.play()
    } catch (e) { setTtsError(e?.message || tr('aiFailed')) }
    finally { setTtsBusy(false) }
  }

  const saveReview = async () => {
    if (!active) return
    await saveAttempt(active.attempt)
  }

  const getFeedback = async () => {
    if (!active || aiBusy) return
    if (!S.cfg.ai?.consent) { setAiError(tr('aiConsentRequired')); return }
    if (!transcript.trim()) { setAiError(tr('aiTranscriptRequired')); return }
    setAiBusy(true); setAiError('')
    try {
      const feedback = await requestAi(speakingFeedbackMessages({
        prompt: active.prompt.prompt, transcript, notes, selfScores: scores, lang: S.cfg.lang,
      }), { cfg: S.cfg.ai, apiKey: getApiKey() })
      const entry = {
        id: newId('fb'), kind: 'ai', text: feedback, provider: S.cfg.ai.provider,
        model: S.cfg.ai.model, createdAt: new Date().toISOString(),
      }
      const result = await saveAttempt({ ...active.attempt, feedbackEntries: [...(active.attempt.feedbackEntries || []), entry] })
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
    const partKey = prompt.part === 2 ? 'part2' : prompt.part === 3 ? 'part3' : 'part1'
    const prep = phase === 'prep'
    const recording = phase === 'recording'
    const review = phase === 'review'
    const aiFeedback = [...(active.attempt.feedbackEntries || [])].reverse().find(entry => entry.kind === 'ai')
    return (
      <div>
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{tr(partKey)}</Badge>
              {!!prompt.prepTimeSec && <span className="text-[0.75rem] text-muted-foreground">{tr('prepTime')}: {fmt(prompt.prepTimeSec)}</span>}
              <span className="text-[0.75rem] text-muted-foreground">{tr('speakingTime')}: {fmt(prompt.speakTimeSec || 0)}</span>
              {saved && <Badge>{tr('draftSaved')}</Badge>}
            </div>
            <h2 className="mt-3 whitespace-pre-wrap text-[1.125rem] font-semibold leading-snug tracking-[-.01em]">{prompt.prompt}</h2>
            {prompt.cueCard && (
              <div className="mt-3 rounded-[12px] bg-[color-mix(in_srgb,var(--foreground)_5%,transparent)] p-4 text-[0.875rem] leading-relaxed">
                <p className="eyebrow mb-2">{tr('cueCard')}</p>
                {prompt.cueCard}
              </div>
            )}
          </div>
          <Button variant="ghost" size="sm" onClick={() => setActive(null)}>{tr('backToPractice')}</Button>
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="space-y-4">
            <Card className="p-5">
              {prep && (
                <div>
                  <p className="eyebrow">{tr('prepTime')}</p>
                  <b className="mt-2 block text-[2rem] leading-none tabular-nums">{fmt(prepLeft)}</b>
                  <p className="mt-3 text-[0.8125rem] leading-relaxed text-muted-foreground">{tr('speakingLabSub')}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button size="sm" onClick={startRecording}>{tr('startRecording')}</Button>
                  </div>
                </div>
              )}
              {!prep && !recording && !review && (
                <div>
                  <p className="eyebrow">{tr('speakingLab')}</p>
                  <p className="mt-2 text-[0.8125rem] leading-relaxed text-muted-foreground">{tr('speakingLabSub')}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button size="sm" disabled={busy} onClick={startRecording}>{tr('startRecording')}</Button>
                  </div>
                </div>
              )}
              {recording && (
                <div>
                  <p className="eyebrow">{tr('audioRecording')}</p>
                  <b className="mt-2 block text-[2rem] leading-none tabular-nums">{fmt(speakLeft)}</b>
                  <p className="mt-3 text-[0.8125rem] text-muted-foreground">{tr('speakingLabSub')}</p>
                  <div className="mt-4"><Button size="sm" variant="outline" onClick={stopRecording}>{tr('stopRecording')}</Button></div>
                </div>
              )}
              {review && (
                <div>
                  <p className="eyebrow">{tr('audioRecording')}</p>
                  {audioUrl
                    ? <audio controls src={audioUrl} className="mt-3 w-full" />
                    : <p className="mt-2 text-[0.8125rem] text-muted-foreground">{tr('audioUnavailable')}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => start(prompt)}>{tr('reRecord')}</Button>
                    {prompt.modelAnswer && <Button size="sm" variant="ghost" onClick={() => setShowModel(value => !value)}>{showModel ? tr('hideModel') : tr('showModel')}</Button>}
                    {recordedBlobRef.current && asrReady(S.cfg.speech) && (
                      <Button size="sm" variant="outline" disabled={asrBusy} onClick={transcribe}>
                        {asrBusy ? tr('transcribing') : tr('transcribeRecording')}
                      </Button>
                    )}
                  </div>
                  {asrError && <p role="alert" className="mt-2 text-[0.75rem] text-destructive">{asrError}</p>}
                  {speechInfo && (
                    <div className="mt-3 rounded-[12px] bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] p-3">
                      <p className="eyebrow">{tr('speechStats')}</p>
                      <div className="mt-2 grid grid-cols-3 gap-2 text-[0.75rem]">
                        <span><b className="block tabular-nums text-[0.9375rem]">{nf(speechInfo.wordsPerMinute)}</b>{tr('wordsPerMinute')}</span>
                        <span><b className="block tabular-nums text-[0.9375rem]">{nf(speechInfo.pauseSec)}s</b>{tr('pauseTotal')}</span>
                        <span><b className="block tabular-nums text-[0.9375rem]">{nf(speechInfo.longestPauseSec)}s</b>{tr('longestPause')}</span>
                      </div>
                      <p className="mt-2 text-[0.6875rem] leading-relaxed text-muted-foreground">{tr('speechStatsHint')}</p>
                    </div>
                  )}
                  {showModel && prompt.modelAnswer && <p className="mt-3 rounded-[12px] bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] p-4 text-[0.875rem] leading-relaxed">{prompt.modelAnswer}</p>}
                  {showModel && prompt.modelAnswer && ttsReady(S.cfg.speech) && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <Button size="sm" variant="outline" disabled={ttsBusy} onClick={() => playWithPokka(prompt.modelAnswer)}>
                        {ttsBusy ? tr('aiWorking') : tr('playModelPokka')}
                      </Button>
                      {ttsError && <span role="alert" className="text-[0.75rem] text-destructive">{ttsError}</span>}
                    </div>
                  )}
                </div>
              )}
              {error && <p role="alert" className="mt-3 text-[0.75rem] text-destructive">{error}</p>}
            </Card>

            {review && (
              <Card className="p-5">
                <p className="eyebrow">{tr('selfAssessment')}</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {Object.entries(scoreKeys).map(([key, labelKey]) => (
                    <label key={key} className="flex items-center justify-between gap-3 text-[0.8125rem]">
                      <span className="text-muted-foreground">{tr(labelKey)}</span>
                      <Input type="number" min="0" max="9" step="0.5" value={scores[key]} aria-label={tr(labelKey)}
                        onChange={event => setScores(previous => ({ ...previous, [key]: Number(event.target.value) }))}
                        className="h-9 w-20 text-center tabular-nums" />
                    </label>
                  ))}
                </div>
                <label className="mt-4 block text-[0.75rem] font-medium text-muted-foreground" htmlFor="speaking-transcript">{tr('transcriptOptional')}</label>
                <Textarea id="speaking-transcript" value={transcript} onChange={event => setTranscript(event.target.value)}
                  className="mt-1.5 min-h-24" />
                <label className="mt-3 block text-[0.75rem] font-medium text-muted-foreground" htmlFor="speaking-notes">{tr('notes')}</label>
                <Textarea id="speaking-notes" value={notes} onChange={event => setNotes(event.target.value)} className="mt-1.5 min-h-20" />
                <div className="mt-4"><Button size="sm" onClick={saveReview}>{tr('saveScores')}</Button>{saved && <span className="ms-3 text-[0.75rem] text-success">{tr('scoresSaved')}</span>}</div>
                <ErrorNoteForm sourceType="speaking" sourceId={active.attempt.id} skill="speaking" />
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
                    <div key={row.id} className="flex items-center justify-between gap-2 border-b border-border/60 pb-2 text-[0.75rem] last:border-0 last:pb-0">
                      <span className="text-muted-foreground">{row.data.createdAt?.slice(0, 10)}</span>
                      <span className="tabular-nums text-muted-foreground">{nf(row.data.durationSec || 0)}s</span>
                    </div>
                  ))}
                </div>
              </Card>
            )}
            <Card className="p-5">
              <p className="eyebrow">{tr('speakingLab')}</p>
              <p className="mt-2 text-[0.75rem] leading-relaxed text-muted-foreground">{tr('speakingLabSub')}</p>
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
          <h2 className="text-[1.125rem] font-semibold tracking-[-.02em]">{tr('speakingLab')}</h2>
          <p className="mt-1 text-[0.8125rem] leading-relaxed text-muted-foreground">{tr('speakingLabSub')}</p>
        </div>
        {error && <p role="alert" className="text-[0.75rem] text-destructive">{error}</p>}
      </div>
      {prompts.length === 0 ? (
        <Card className="p-8">
          <p className="text-[0.875rem] text-muted-foreground">{tr('noSpeakingPrompts')}</p>
          <Button className="mt-4" disabled={busy} onClick={loadSamples}>{tr('loadSamples')}</Button>
        </Card>
      ) : (
        <div className="space-y-4">
          {prompts.map(row => {
            const prompt = row.data
            const partKey = prompt.part === 2 ? 'part2' : prompt.part === 3 ? 'part3' : 'part1'
            return (
              <Card key={row.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Badge>{tr(partKey)}</Badge>
                    <h3 className="mt-2 whitespace-pre-wrap text-[0.9375rem] font-semibold leading-snug">{prompt.prompt}</h3>
                    {prompt.cueCard && <p className="mt-1 whitespace-pre-wrap text-[0.8125rem] leading-relaxed text-muted-foreground">{prompt.cueCard}</p>}
                    <p className="mt-2 text-[0.75rem] text-muted-foreground">{tr('prepTime')}: {nf(prompt.prepTimeSec || 0)}s · {tr('speakingTime')}: {nf(prompt.speakTimeSec || 0)}s</p>
                  </div>
                  <Button size="sm" disabled={busy} onClick={() => start(prompt)}>{tr('startSpeaking')}</Button>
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
