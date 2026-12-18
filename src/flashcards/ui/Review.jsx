// The review session: one card at a time, answer first, then a grade in 1..4.
// Grading uses the app's FSRS scheduler through the flashcard queue. The sound
// of the card plays in order and always stops when the next card comes.
import { useEffect, useRef, useState } from 'react'
import { useApp } from '../../store'
import { Button, Card, Bar, Badge, cn } from '../../ui'
import { t } from './strings'
import CardView from './CardView'
import { queueFor, gradeCard, renderForCard, previewCard, setCardFlags, cardPhase, dayStamp, dueMsOf } from '../store/queue.js'
import { deckName } from '../store/model.js'
import { TtsPlayer } from '../tts/session.js'
import { defaultEngine, hasLanguageVoice } from '../tts/engine.js'

const GRADES = [
  [1, 'again', 'border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive'],
  [2, 'hard', ''],
  [3, 'good', ''],
  [4, 'easy', ''],
]

export default function Review({ deckId, onExit }) {
  const { S, setFc, tr, nf } = useApp()
  const fc = S.fc
  const lang = S.cfg.lang == 'fa' ? 'fa' : 'en'
  const T = k => t(lang, k)
  const cfg = fc.cfg
  const player = useRef(null)
  if (!player.current) player.current = new TtsPlayer(defaultEngine())
  const startedAt = useRef(Date.now())
  const [ids, setIds] = useState(() => queueFor(fc, deckId, cfg, new Date()).ids)
  const [done, setDone] = useState(0)
  const [undoStack, setUndoStack] = useState([])
  const [show, setShow] = useState(false)
  const [playing, setPlaying] = useState(-1)
  const [hasVoice, setHasVoice] = useState(true)
  const [notice, setNotice] = useState('')
  const [clock, setClock] = useState(() => Date.now())

  const card = ids.length ? fc.cards.find(c => c.id == ids[0]) || null : null
  // A learning card comes back after its minute step, not at once.
  const cardDueMs = card?.dueAt ? Date.parse(card.dueAt) : NaN
  const waiting = !!card && cardPhase(card) === 'learning' && Number.isFinite(cardDueMs) && cardDueMs > clock
  const waitMinutes = waiting ? Math.max(1, Math.ceil((cardDueMs - clock) / 60000)) : 0
  const qview = card ? renderForCard(fc, card, { showAnswer: false }) : null
  const aview = card && show ? renderForCard(fc, card, { showAnswer: true }) : null
  const view = show ? aview : qview
  const ttsList = view?.tts || []
  const introCount = qview?.tts?.length || 0

  // No English voice means the session still works, only without sound.
  useEffect(() => {
    const engine = defaultEngine()
    const check = () => { try { setHasVoice(hasLanguageVoice(engine.listVoices(), 'en-US')) } catch { setHasVoice(false) } }
    check()
    window.speechSynthesis?.addEventListener?.('voiceschanged', check)
    return () => window.speechSynthesis?.removeEventListener?.('voiceschanged', check)
  }, [])
  useEffect(() => () => { player.current?.stop() }, [])
  useEffect(() => { setNotice('') }, [card?.id])
  useEffect(() => {
    if (!waiting) return
    const iv = setInterval(() => setClock(Date.now()), 500)
    return () => clearInterval(iv)
  }, [waiting, card?.id])
  useEffect(() => { startedAt.current = Date.now() }, [card?.id, waiting])

  const playList = (list, offset = 0) => {
    const p = player.current
    const items = (list || []).filter(it => it && it.text).map(it => ({ ...it, rate: it.rate || cfg.ttsRate }))
    if (!items.length) return
    setPlaying(offset)
    p.play(items, {
      voice: cfg.ttsVoice,
      onItem: i => setPlaying(offset + i),
      onError: () => {},
    }).finally(() => setPlaying(-1))
  }

  // Sound on a new card or on the answer: the question reads its own lines, the
  // answer only reads the lines it adds (never the question again).
  useEffect(() => {
    player.current?.stop()
    setPlaying(-1)
    if (!card || waiting || !cfg.ttsAuto || !hasVoice) return
    if (show) playList(aview?.autoTts || [], introCount)
    else playList(qview?.tts || [], 0)
  }, [card?.id, show, hasVoice, waiting])

  const reveal = () => { if (card && !show && !waiting) setShow(true) }
  const replay = () => {
    if (!card) return
    if (!hasVoice) { setNotice(T('noVoice')); return }
    playList(ttsList, 0)
  }
  const speakOne = i => {
    const it = ttsList[i]
    if (!it) return
    if (!hasVoice) { setNotice(T('noVoice')); return }
    playList([it], i)
  }
  // Keep the session queue in order: learning cards due now, then the rest of
  // today's queue, then learning cards that are due later today.
  const nextIds = (nextFc, restIds, newId, now) => {
    const nowMs = now.getTime()
    const today = dayStamp(now)
    const byId = new Map(nextFc.cards.map(c => [c.id, c]))
    const seen = new Set()
    const out = []
    const add = id => { if (!seen.has(id)) { seen.add(id); out.push(id) } }
    for (const c of queueFor(nextFc, deckId, cfg, now).learning) add(c.id)
    for (const id of restIds) {
      const c = byId.get(id)
      if (!c || c.suspended || c.buried) continue
      if (cardPhase(c) === 'learning' && dueMsOf(c) > nowMs) continue
      add(c.id)
    }
    const wait = []
    const consider = id => {
      const c = byId.get(id)
      if (!c || c.suspended || c.buried || cardPhase(c) !== 'learning') return
      const due = dueMsOf(c)
      if (due > nowMs && c.due === today) wait.push({ id: c.id, due })
    }
    for (const id of restIds) consider(id)
    if (newId != null) consider(newId)
    wait.sort((a, b) => a.due - b.due)
    for (const w of wait) add(w.id)
    return out
  }
  const grade = g => {
    if (!card || !show || waiting) return
    const now = new Date()
    const res = gradeCard(fc, card.id, g, cfg, now, { durationMs: Date.now() - startedAt.current })
    if (!res) return
    player.current?.stop()
    setUndoStack(st => [...st.slice(-19), { fc, ids, done }])
    setFc(res.fc)
    setDone(d => d + 1)
    setIds(cur => nextIds(res.fc, cur.slice(1), res.card.id, now))
    setClock(now.getTime())
    setShow(false)
    startedAt.current = Date.now()
  }
  const undo = () => {
    const last = undoStack[undoStack.length - 1]
    if (!last) return
    player.current?.stop()
    setUndoStack(st => st.slice(0, -1))
    setFc(last.fc)
    setIds(last.ids)
    setDone(last.done)
    setShow(false)
    setClock(Date.now())
    startedAt.current = Date.now()
  }
  const studyNow = () => { if (waiting) setClock(cardDueMs) }
  const flag = key => {
    if (!card) return
    const next = setCardFlags(fc, card.id, { [key]: true })
    player.current?.stop()
    setUndoStack(st => [...st.slice(-19), { fc, ids, done }])
    setFc(next)
    setIds(cur => cur.slice(1))
    setShow(false)
    setClock(Date.now())
    startedAt.current = Date.now()
  }

  useEffect(() => {
    const onKey = e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const tag = e.target?.tagName
      if (tag == 'INPUT' || tag == 'TEXTAREA' || tag == 'SELECT' || e.target?.isContentEditable) return
      if (!card || waiting) return
      if (e.code == 'Space') { e.preventDefault(); if (!show) reveal(); else replay(); return }
      if (e.code == 'KeyR') { e.preventDefault(); replay(); return }
      if (e.code == 'Enter') { e.preventDefault(); if (!show) reveal(); else grade(3); return }
      if (e.code == 'KeyU') { e.preventDefault(); undo(); return }
      if (/^Digit[1-4]$/.test(e.code) && show) { e.preventDefault(); grade(+e.code.slice(5)) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const total = done + ids.length
  const previews = card ? previewCard(card, cfg, new Date()) : []
  const byRating = new Map(previews.map(p => [p.rating, p]))
  const heading = deckId == null ? T('allDecks') : deckName(fc, deckId)

  return (
    <div className="mx-auto w-full max-w-[760px]">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => { player.current?.stop(); onExit() }} className="rounded-full text-muted-foreground">
          {T('backToDecks')}
        </Button>
        <span className="truncate text-[0.8125rem] font-medium text-muted-foreground">{heading}</span>
        <span className="ms-auto text-[0.75rem] tabular-nums text-muted-foreground">{nf(done)} / {nf(total)}</span>
        <Button variant="outline" size="sm" onClick={undo} disabled={!undoStack.length} className="rounded-full">{T('undo')}</Button>
      </div>
      <Bar value={total ? done / total * 100 : 100} className="mb-4 h-1.5" />

      {!card ? (
        <Card className="px-6 py-12 text-center">
          <p className="text-[1.0625rem] font-semibold">{T('sessionDone')}</p>
          <p className="mt-2 text-[0.8125rem] text-muted-foreground">{T('sessionDoneSub')}</p>
          <p className="mt-4 text-[0.8125rem] tabular-nums text-muted-foreground">{T('reviewedToday')}: {nf(done)}</p>
          <Button onClick={onExit} className="mt-5 rounded-full px-5">{T('backToDecks')}</Button>
        </Card>
      ) : waiting ? (
        <Card className="px-6 py-12 text-center">
          <p className="text-[1.0625rem] font-semibold">{T('waitNext')}</p>
          <p className="mt-2 text-[0.8125rem] text-muted-foreground">{T('waitNextSub')}</p>
          <p className="mt-4 text-[0.875rem] tabular-nums text-muted-foreground">{T('waitIn')}: {nf(waitMinutes)} {T('minutes')}</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <Button onClick={studyNow} className="rounded-full px-5">{T('studyNow')}</Button>
            <Button variant="outline" onClick={() => { player.current?.stop(); onExit() }} className="rounded-full px-5">{T('backToDecks')}</Button>
          </div>
        </Card>
      ) : (
        <>
          <Card className="overflow-hidden">
            <div className="flex items-center gap-2 border-b border-border/60 px-4 py-2.5">
              <Badge>{view?.template?.name || T('newCard')}</Badge>
              <Badge>{deckName(fc, card.deckId)}</Badge>
              {cardPhaseLabel(card, T) && <Badge>{cardPhaseLabel(card, T)}</Badge>}
              <span className="ms-auto flex items-center gap-1.5">
                <Button variant="ghost" size="sm" onClick={replay} className="rounded-full text-muted-foreground" title="R">🔊 {T('replay')}</Button>
              </span>
            </div>
            <div className="px-5 py-8 sm:px-8">
              <CardView html={view?.html || ''} css={view?.nt?.css || ''} media={fc.media || []}
                playing={playing} onTts={speakOne} className="fc-face text-[1.25rem] leading-relaxed" />
            </div>
            {!!notice && <p className="px-5 pb-3 text-[0.75rem] text-muted-foreground sm:px-8">{notice}</p>}
          </Card>

          {!hasVoice && (
            <p className="mt-3 text-[0.75rem] leading-relaxed text-muted-foreground">
              <b className="font-medium text-foreground">{T('noVoice')}.</b> {T('noVoiceSub')}
            </p>
          )}

          <div className="mt-4 flex flex-col items-center gap-3">
            {!show ? (
              <Button onClick={reveal} className="h-11 rounded-full px-8 text-[0.9375rem]">{T('showAnswer')}</Button>
            ) : (
              <>
                <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label={T('review')}>
                  {GRADES.map(([g, key, tone]) => {
                    const p = byRating.get(g)
                    return (
                      <Button key={g} variant={g == 4 ? 'default' : g == 1 ? 'outline' : 'secondary'}
                        onClick={() => grade(g)}
                        className={cn('h-auto flex-col gap-0.5 rounded-[14px] px-3 py-2.5 text-[0.8125rem] leading-tight', tone)}>
                        <span>{T(key)}</span>
                        <span className="text-[0.6875rem] font-normal opacity-75 tabular-nums">
                          {p ? (p.minutes ? `${nf(p.minutes)} ${T('minutes')}` : `${nf(p.intervalDays)} ${tr('day')}`) : nf(g)}
                        </span>
                      </Button>)
                  })}
                </div>
              </>
            )}
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <Button variant="ghost" size="sm" onClick={() => flag('suspended')} className="rounded-full text-muted-foreground">{T('suspend')}</Button>
              <Button variant="ghost" size="sm" onClick={() => flag('buried')} className="rounded-full text-muted-foreground">{T('bury')}</Button>
              <Button variant="ghost" size="sm" onClick={undo} disabled={!undoStack.length} className="rounded-full text-muted-foreground">{T('undo')}</Button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

const cardPhaseLabel = (card, T) => {
  if (card.suspended) return T('suspend')
  const s = card.fsrsState?.state
  if (s === 2) return T('reviewCards')
  if (!s && !card.lastReviewedAt) return T('newCards')
  if (s === 1 || s === 3) return T('learning')
  return ''
}
