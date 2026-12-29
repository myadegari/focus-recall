// The review session: one card at a time, answer first, then a grade in 1..4.
// Grading uses the app's FSRS scheduler through the flashcard queue. The sound
// of the card plays in order and always stops when the next card comes.
import { useEffect, useRef, useState } from 'react'
import { useApp } from '../../store'
import Modal from '../../components/Modal'
import { Button, Card, Bar, Badge, cn } from '../../ui'
import { ChevronLeftIcon } from '../../components/icons/chevron-left'
import { CircleCheckIcon } from '../../components/icons/circle-check'
import { InboxIcon } from '../../components/icons/inbox'
import { PauseIcon } from '../../components/icons/pause'
import { RefreshCcwIcon } from '../../components/icons/refresh-ccw'
import { t, deckLabel, templateLabel } from './strings'
import CardView from './CardView'
import Editor from './Editor'
import { queueFor, gradeCard, renderForCard, previewCard, setCardFlags, cardPhase, dayStamp, dueMsOf } from '../store/queue.js'
import { deckName, liveSession } from '../store/model.js'
import { TtsPlayer } from '../tts/session.js'
import { defaultEngine, hasLanguageVoice } from '../tts/engine.js'

const GRADES = [
  [1, 'again', 'border border-destructive/35 bg-destructive/5 text-destructive hover:bg-destructive/10 hover:text-destructive'],
  [2, 'hard', 'border border-border/70 bg-card text-foreground hover:bg-accent'],
  [3, 'good', 'border border-primary/25 bg-primary/10 text-primary hover:bg-primary/15'],
  [4, 'easy', 'border border-transparent bg-primary text-primary-foreground hover:opacity-90'],
]

export default function Review({ deckId, onExit }) {
  const { S, setFc, upFc, tr, nf, notify } = useApp()
  const fc = S.fc
  const lang = S.cfg.lang == 'fa' ? 'fa' : 'en'
  const T = k => t(lang, k)
  const dark = S.cfg.theme === 'dark'
  const cfg = fc.cfg
  const player = useRef(null)
  if (!player.current) player.current = new TtsPlayer(defaultEngine())
  const startedAt = useRef(Date.now())
  // An unfinished session is saved in the store. On return the user chooses to
  // continue it or to start again from the current queue.
  const savedSession = liveSession(fc, deckId)
  const savedIds = savedSession ? savedSession.ids.filter(id => fc.cards.some(c => c.id == id)) : []
  const canResume = savedIds.length > 0
  const freshQueue = () => queueFor(fc, deckId, cfg, new Date()).ids
  const sessionOf = (list, d) => list.length ? { deckId: deckId ?? null, ids: list, done: d, at: Date.now() } : null
  const deckKey = deckId == null ? 'all' : String(deckId)
  // Sessions are keyed per deck in fc.sessions. The old single `session` field is
  // kept as the most-recent pointer for compatibility with older files.
  const writeSession = (f, list, d) => {
    const s = sessionOf(list, d)
    const sessions = { ...(f.sessions || {}) }
    if (s) sessions[deckKey] = s
    else delete sessions[deckKey]
    f.sessions = sessions
    f.session = s || null
  }
  // Store the next queue in the same write as the card data.
  const saveFc = (nextFc, list, d) => { const f = { ...nextFc }; writeSession(f, list, d); return setFc(f) }
  const [ids, setIds] = useState(() => canResume ? savedIds : freshQueue())
  const [done, setDone] = useState(canResume ? savedSession.done || 0 : 0)
  const [resumeAsk, setResumeAsk] = useState(canResume)
  const [editNote, setEditNote] = useState(null)
  const [undoStack, setUndoStack] = useState([])
  const [show, setShow] = useState(false)
  const [typed, setTyped] = useState({})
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
  const aview = card && show ? renderForCard(fc, card, { showAnswer: true, typed }) : null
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
  useEffect(() => { setTyped({}) }, [card?.id])
  useEffect(() => {
    if (!waiting) return
    const iv = setInterval(() => setClock(Date.now()), 500)
    return () => clearInterval(iv)
  }, [waiting, card?.id])
  useEffect(() => { startedAt.current = Date.now() }, [card?.id, waiting])
  // A fresh session is saved at once, so closing the app before the first grade keeps it.
  useEffect(() => { if (!canResume) upFc(f => writeSession(f, ids, done)) }, [])

  const exit = () => { player.current?.stop(); onExit() }
  const startOver = () => {
    player.current?.stop()
    const fresh = freshQueue()
    setIds(fresh); setDone(0); setUndoStack([]); setShow(false)
    setResumeAsk(false); startedAt.current = Date.now()
    saveFc(fc, fresh, 0)
  }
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
    if (!card || waiting || resumeAsk || !cfg.ttsAuto || !hasVoice) return
    if (show) playList(aview?.autoTts || [], introCount)
    else playList(qview?.tts || [], 0)
  }, [card?.id, show, hasVoice, waiting, resumeAsk])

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
  const skipped = (c, today) => { const p = cardPhase(c, today); return p === 'suspended' || p === 'buried' }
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
      if (!c || skipped(c, today)) continue
      if (cardPhase(c, today) === 'learning' && dueMsOf(c) > nowMs) continue
      add(c.id)
    }
    const wait = []
    const consider = id => {
      const c = byId.get(id)
      if (!c || skipped(c, today) || cardPhase(c, today) !== 'learning') return
      const due = dueMsOf(c)
      if (due > nowMs && (!c.due || c.due <= today)) wait.push({ id: c.id, due })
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
    const next = nextIds(res.fc, ids.slice(1), res.card.id, now)
    setUndoStack(st => [...st.slice(-19), { fc, ids, done }])
    saveFc(res.fc, next, done + 1)
    setDone(d => d + 1)
    setIds(next)
    setClock(now.getTime())
    setShow(false)
    startedAt.current = Date.now()
  }
  const undo = () => {
    const last = undoStack[undoStack.length - 1]
    if (!last) return
    player.current?.stop()
    setUndoStack(st => st.slice(0, -1))
    saveFc(last.fc, last.ids, last.done)
    setIds(last.ids)
    setDone(last.done)
    setShow(false)
    setClock(Date.now())
    startedAt.current = Date.now()
  }
  const studyNow = () => { if (waiting) setClock(cardDueMs) }
  const flag = key => {
    if (!card) return
    const now = new Date()
    const next = setCardFlags(fc, card.id, { [key]: true }, now)
    player.current?.stop()
    const rest = ids.slice(1)
    setUndoStack(st => [...st.slice(-19), { fc, ids, done }])
    saveFc(next, rest, done)
    setIds(rest)
    setShow(false)
    setClock(now.getTime())
    startedAt.current = Date.now()
    notify(key === 'suspended' ? T('suspend') : T('bury'), key === 'suspended' ? T('suspendHint') : T('buryHint'))
  }

  useEffect(() => {
    const onKey = e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      // Type-in-the-answer fields live in the card's shadow root. Keyboard events
      // retarget to the host, so inspect the composed path instead of e.target.
      const path = typeof e.composedPath === 'function' ? e.composedPath() : []
      if (path.some(node => {
        const tag = node?.tagName
        return tag == 'INPUT' || tag == 'TEXTAREA' || tag == 'SELECT' || tag == 'BUTTON' || tag == 'A' || node?.isContentEditable
      })) return
      if (!card || waiting || resumeAsk) return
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
  const heading = deckId == null ? T('allDecks') : deckLabel(deckName(fc, deckId), lang)
  const today = dayStamp(new Date(clock))
  const phaseText = card ? cardPhaseLabel(card, T, today) : ''
  const utility = card && !waiting ? (
    <div className="rounded-[12px] border border-border/60 bg-[color-mix(in_srgb,var(--foreground)_3%,transparent)] px-3 py-3">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button variant="outline" size="sm" onClick={() => flag('suspended')} title={T('suspendHint')}>
          <PauseIcon className="size-3.5" />{T('suspend')}
        </Button>
        <Button variant="outline" size="sm" onClick={() => flag('buried')} title={T('buryHint')}>
          <InboxIcon className="size-3.5" />{T('bury')}
        </Button>
        <Button variant="outline" size="sm" onClick={() => setEditNote(card.noteId)}>
          {T('editNote')}
        </Button>
      </div>
      <p className="mt-2 text-center text-[0.6875rem] leading-relaxed text-muted-foreground">{T('suspendHint')} · {T('buryHint')}</p>
    </div>
  ) : null

  return (
    <div className="mx-auto w-full max-w-[780px]" data-fc-review>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={exit} className="px-3">
          <ChevronLeftIcon className="size-4 rtl:rotate-180" />{T('backToDecks')}
        </Button>
        <span className="min-w-0 flex-1 truncate px-1 text-[0.875rem] font-semibold">{heading}</span>
        <span className="rounded-[8px] bg-muted px-2.5 py-1 text-[0.75rem] tabular-nums text-muted-foreground">{nf(done)} / {nf(total)}</span>
        <Button variant="outline" size="sm" onClick={undo} disabled={!undoStack.length} title={T('undoHint')} aria-label={T('undoHint')} className="px-3">
          <RefreshCcwIcon className="size-3.5" />{T('undo')}
        </Button>
      </div>
      <Bar value={total ? done / total * 100 : 100} className="mb-4 h-1.5" label={`${T('review')} ${done}/${total}`} />

      {!card ? (
        <Card className="px-6 py-12 text-center">
          <span className="mx-auto mb-3 grid size-11 place-items-center rounded-full bg-success/15 text-success"><CircleCheckIcon className="size-5" /></span>
          <p className="text-[1.0625rem] font-semibold">{T('sessionDone')}</p>
          <p className="mt-2 text-[0.8125rem] text-muted-foreground">{T('sessionDoneSub')}</p>
          <p className="mt-4 text-[0.8125rem] tabular-nums text-muted-foreground">{T('reviewedToday')}: {nf(done)}</p>
          <Button onClick={exit} className="mt-5 px-5">{T('backToDecks')}</Button>
        </Card>
      ) : waiting ? (
        <Card className="px-6 py-12 text-center">
          <p className="text-[1.0625rem] font-semibold">{T('waitNext')}</p>
          <p className="mt-2 text-[0.8125rem] text-muted-foreground">{T('waitNextSub')}</p>
          <p className="mt-4 text-[0.875rem] tabular-nums text-muted-foreground">{T('waitIn')}: {nf(waitMinutes)} {T('minutes')}</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <Button onClick={studyNow} className="px-5">{T('studyNow')}</Button>
            <Button variant="outline" onClick={exit} className="px-5">{T('backToDecks')}</Button>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 border-b border-border/60 px-4 py-2.5">
              <Badge>{templateLabel(view?.template?.name, lang, nf) || T('newCard')}</Badge>
              <Badge>{deckLabel(view?.deck || deckName(fc, card.deckId), lang)}</Badge>
              {!!phaseText && <Badge>{phaseText}</Badge>}
              <Button variant="ghost" size="sm" onClick={replay} className="ms-auto px-2.5 text-muted-foreground" title="R">
                🔊 {T('replay')}
              </Button>
            </div>
            <div className={cn('px-5 sm:px-8', show ? 'py-7' : 'py-10')}>
              <div className="mx-auto flex min-h-[200px] w-full max-w-[620px] items-center justify-center">
                <CardView html={view?.html || ''} css={view?.nt?.css || ''} media={fc.media || []} dark={dark}
                  playing={playing} onTts={speakOne} autoPlayMedia={!waiting && !resumeAsk}
                  onTyped={(field, value) => setTyped(t => t[field] === value ? t : { ...t, [field]: value })}
                  className="fc-face w-full text-[1.25rem] leading-relaxed" />
              </div>
            </div>
            {!!notice && <p className="px-5 pb-3 text-center text-[0.75rem] text-muted-foreground sm:px-8">{notice}</p>}
          </Card>

          {!hasVoice && (
            <p className="text-[0.75rem] leading-relaxed text-muted-foreground">
              <b className="font-medium text-foreground">{T('noVoice')}.</b> {T('noVoiceSub')}
            </p>
          )}

          {!show ? (
            <div className="flex justify-center">
              <Button onClick={reveal} className="h-12 min-w-52 px-8 text-[0.9375rem]">{T('showAnswer')}</Button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="text-center text-[0.75rem] font-medium text-muted-foreground">{T('gradePrompt')}</p>
              <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label={T('review')}>
                {GRADES.map(([g, key, tone]) => {
                  const p = byRating.get(g)
                  return (
                    <Button key={g} variant="ghost"
                      onClick={() => grade(g)}
                      className={cn('h-auto min-h-[3.75rem] flex-col gap-1 rounded-[10px] px-2.5 py-2.5 text-[0.8125rem] font-semibold leading-tight shadow-none', tone)}>
                      <span className="flex items-center gap-1.5">
                        <span className="grid size-4 place-items-center rounded-[4px] text-[0.625rem] font-medium opacity-65 ring-1 ring-current/25">{nf(g)}</span>
                        <span>{T(key)}</span>
                      </span>
                      <span className="text-[0.6875rem] font-normal opacity-80 tabular-nums">
                        {p ? (p.minutes ? `${nf(p.minutes)} ${T('minutes')}` : `${nf(p.intervalDays)} ${tr('day')}`) : nf(g)}
                      </span>
                    </Button>)
                })}
              </div>
            </div>
          )}
          {utility}
        </div>
      )}
      <Modal open={resumeAsk} onOpenChange={o => { if (!o) setResumeAsk(false) }}
        title={T('resumeTitle')} description={T('resumeBody').replace('{n}', nf(ids.length))}>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={startOver} className="px-4">{T('resumeRestart')}</Button>
          <Button size="sm" onClick={() => setResumeAsk(false)} className="px-4">{T('resumeYes')}</Button>
        </div>
      </Modal>
      <Modal open={editNote != null} onOpenChange={o => { if (!o) setEditNote(null) }}
        title={T('editNote')} description={T('addNoteSub')} className="sm:max-w-[920px]"
        innerClassName="max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:p-6">
        {editNote != null && <Editor key={editNote} noteId={editNote} deckId={card?.deckId}
          onClose={() => setEditNote(null)} onSaved={() => { setEditNote(null); setShow(false) }} />}
      </Modal>
    </div>
  )
}

const cardPhaseLabel = (card, T, day) => {
  if (card.suspended) return T('suspend')
  if (card.buried && (!card.buriedOn || card.buriedOn === day)) return T('bury')
  const s = card.fsrsState?.state
  if (s === 2) return T('reviewCards')
  if (!s && !card.lastReviewedAt) return T('newCards')
  if (s === 1 || s === 3) return T('learning')
  return ''
}
