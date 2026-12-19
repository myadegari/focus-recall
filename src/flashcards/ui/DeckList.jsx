// The deck list: every deck with what is due today, and the way into a review,
// a new note, import and export. The tabs above the list own browse, note types
// and settings, so these controls are not repeated here.
import { useState } from 'react'
import { useApp } from '../../store'
import Modal from '../../components/Modal'
import { Button, Card, Badge, Input, Bar, cn } from '../../ui'
import { PlusIcon } from '../../components/icons/plus'
import { t, deckLabel } from './strings'
import { deckCounts, dueTotal, dayDone, dayStamp } from '../store/queue.js'
import { deckDepth, compareDeckNames, deckChildrenIds } from '../store/model.js'
import { ensureDeck, deleteDeck } from '../store/ops.js'

export default function DeckList({ onReview, onAddNote, onImport, onExport }) {
  const { S, upFc, nf } = useApp()
  const fc = S.fc
  const lang = S.cfg.lang == 'fa' ? 'fa' : 'en'
  const T = k => t(lang, k)
  const [name, setName] = useState('')
  const [pending, setPending] = useState(null)
  const now = new Date()
  const decks = fc.decks.slice().sort((a, b) => compareDeckNames(a.name, b.name) || a.id - b.id)
  const all = deckCounts(fc, null, fc.cfg, now)
  const allDue = dueTotal(all)
  const day = dayStamp(now)
  const fmtDay = s => {
    try { return new Date(s + 'T00:00').toLocaleDateString(lang === 'fa' ? 'fa-IR-u-ca-persian' : 'en-US', { month: 'short', day: 'numeric' }) }
    catch { return s }
  }
  // Overall progress of a deck: learned cards out of all cards, cards reviewed today, and the next review day.
  const statsOf = deckId => {
    const ids = deckId == null ? null : new Set(deckChildrenIds(fc, deckId))
    const cards = ids ? fc.cards.filter(c => ids.has(c.deckId)) : fc.cards
    let learned = 0, nextDue = ''
    for (const c of cards) {
      const s = c.fsrsState?.state
      if (s === 1 || s === 2 || s === 3 || c.lastReviewedAt || (+c.reps || 0) > 0) learned++
      if (s === 2 && c.due && c.due > day && (!nextDue || c.due < nextDue)) nextDue = c.due
    }
    const d = dayDone(fc, day, ids)
    return { total: cards.length, learned, studiedToday: d.newDone + d.revDone, nextDue }
  }
  const allStats = statsOf(null)

  const addDeck = () => {
    const n = name.trim()
    if (!n) return
    upFc(f => { ensureDeck(f, n) })
    setName('')
  }
  const removeDeck = id => {
    upFc(f => deleteDeck(f, id))
    setPending(null)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <form onSubmit={e => { e.preventDefault(); addDeck() }} className="flex min-w-52 flex-1 items-center gap-2 sm:max-w-72">
          <Input value={name} onChange={e => setName(e.target.value)} placeholder={T('deckName')} aria-label={T('newDeck')}
            className="h-9 flex-1 text-[0.8125rem]" />
          <Button type="submit" size="sm" variant="secondary" className="h-9 shrink-0 px-3">{T('create')}</Button>
        </form>
        <div className="ms-auto flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant="outline" onClick={onImport} className="h-9 px-3">{T('import')}</Button>
          <Button size="sm" variant="outline" onClick={onExport} className="h-9 px-3">{T('export')}</Button>
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-border/60 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-[0.9375rem] font-semibold">{T('allDecks')}</p>
            <p className="mt-0.5 text-[0.75rem] text-muted-foreground tabular-nums">
              {T('newCards')}: {nf(all.new)} · {T('learning')}: {nf(all.learning)} · {T('reviewCards')}: {nf(all.review)}
            </p>
            {allStats.total > 0 && (
              <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[0.75rem] text-muted-foreground tabular-nums">
                <span>{T('progress')}: {nf(allStats.learned)} / {nf(allStats.total)}</span>
                {allStats.studiedToday > 0 && <span>· {T('reviewedToday')}: {nf(allStats.studiedToday)}</span>}
              </p>
            )}
          </div>
          {allDue > 0 && <Button size="sm" onClick={() => onReview(null)} className="px-4">{T('startReview')}</Button>}
        </div>
        {decks.map(d => {
          const c = deckCounts(fc, d.id, fc.cfg, now)
          const due = dueTotal(c)
          const depth = deckDepth(d.name) - 1
          const st = statsOf(d.id)
          return (
            <div key={d.id} className="flex flex-wrap items-center gap-2 border-b border-border/50 px-4 py-3 last:border-b-0">
              <div className="min-w-0 flex-1" style={{ paddingInlineStart: depth * 16 }}>
                <p className="truncate text-[0.875rem] font-medium">{deckLabel(d.name, lang)}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.75rem] tabular-nums text-muted-foreground">
                  <span className={cn(c.new > 0 && 'text-primary')}>{T('newCards')}: {nf(c.new)}</span>
                  <span>{T('learning')}: {nf(c.learning)}</span>
                  <span>{T('reviewCards')}: {nf(c.review)}</span>
                </p>
                {st.total > 0 && (
                  <div className="mt-1.5 flex items-center gap-2">
                    <Bar value={st.total ? st.learned / st.total * 100 : 0} className="h-1 max-w-40 flex-1" />
                    <span className="text-[0.6875rem] tabular-nums text-muted-foreground">{T('progress')}: {nf(st.learned)} / {nf(st.total)}</span>
                    {st.studiedToday > 0 && <span className="text-[0.6875rem] tabular-nums text-muted-foreground">· {T('reviewedToday')}: {nf(st.studiedToday)}</span>}
                  </div>
                )}
                {due === 0 && st.learned > 0 && (
                  <p className="mt-1 text-[0.72rem] leading-relaxed text-muted-foreground">
                    {st.nextDue ? `${T('todayDone')} ${T('nextReview')}: ${fmtDay(st.nextDue)}` : T('todayDone')}
                  </p>
                )}
              </div>
              {due > 0 && (<>
                <Badge className="bg-primary/10 text-primary">{T('due')}: {nf(due)}</Badge>
                <Button size="sm" onClick={() => onReview(d.id)} className="px-3">{T('startReview')}</Button>
              </>)}
              <Button size="icon-sm" variant="ghost" onClick={() => onAddNote(d.id)} aria-label={T('addNote')} title={T('addNote')} className="text-muted-foreground hover:text-foreground"><PlusIcon className="size-4" /></Button>
              <Button size="sm" variant="ghost" onClick={() => setPending(d.id)} className="px-2.5 text-muted-foreground hover:text-destructive">{T('deleteDeck')}</Button>
            </div>)
        })}
      </Card>

      <Modal open={pending != null} onOpenChange={o => !o && setPending(null)}
        title={T('deleteDeck')} description={T('deleteDeckConfirm')}>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={() => setPending(null)} className="px-4">{T('cancel')}</Button>
          <Button variant="destructive" size="sm" onClick={() => removeDeck(pending)} className="px-4">{T('delete')}</Button>
        </div>
      </Modal>

      {!fc.notes.length && (
        <div className="rounded-[16px] border border-dashed border-border/70 px-6 py-10 text-center">
          <p className="text-[0.875rem] font-medium">{T('emptyDeck')}</p>
          <p className="mt-1.5 text-[0.75rem] text-muted-foreground">{T('emptyDeckSub')}</p>
        </div>
      )}
    </div>
  )
}
