// The deck list: every deck with what is due today, and the way into a review,
// a new note, import and export.
import { useState } from 'react'
import { useApp } from '../../store'
import { Button, Card, Badge, Input, cn } from '../../ui'
import { t } from './strings'
import { deckCounts, dueTotal } from '../store/queue.js'
import { deckDepth } from '../store/model.js'
import { ensureDeck, deleteDeck } from '../store/ops.js'

export default function DeckList({ onReview, onAddNote, onImport, onExport, onBrowse, onTypes, onSettings }) {
  const { S, upFc, nf } = useApp()
  const fc = S.fc
  const lang = S.cfg.lang == 'fa' ? 'fa' : 'en'
  const T = k => t(lang, k)
  const [name, setName] = useState('')
  const now = new Date()
  const decks = fc.decks.slice().sort((a, b) => String(a.name).localeCompare(String(b.name)))
  const all = deckCounts(fc, null, fc.cfg, now)
  const allDue = dueTotal(all)

  const addDeck = () => {
    const n = name.trim()
    if (!n) return
    upFc(f => { ensureDeck(f, n) })
    setName('')
  }
  const removeDeck = id => {
    if (id == 1) return
    if (!window.confirm(T('deleteDeckConfirm'))) return
    upFc(f => deleteDeck(f, id))
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <form onSubmit={e => { e.preventDefault(); addDeck() }} className="flex min-w-52 flex-1 items-center gap-2 sm:max-w-72">
          <Input value={name} onChange={e => setName(e.target.value)} placeholder={T('deckName')} aria-label={T('newDeck')}
            className="h-9 flex-1 text-[0.8125rem]" />
          <Button type="submit" size="sm" variant="secondary" className="h-9 shrink-0 rounded-full px-3">{T('create')}</Button>
        </form>
        <div className="ms-auto flex flex-wrap items-center gap-1.5">
          <Button size="sm" variant="outline" onClick={() => onAddNote(1)} className="rounded-full">{T('addNote')}</Button>
          <Button size="sm" variant="outline" onClick={onImport} className="rounded-full">{T('import')}</Button>
          <Button size="sm" variant="outline" onClick={onExport} className="rounded-full">{T('export')}</Button>
          <Button size="sm" variant="ghost" onClick={onBrowse} className="rounded-full text-muted-foreground">{T('browse')}</Button>
          <Button size="sm" variant="ghost" onClick={onTypes} className="rounded-full text-muted-foreground">{T('noteTypes')}</Button>
          <Button size="sm" variant="ghost" onClick={onSettings} className="rounded-full text-muted-foreground">{T('settings')}</Button>
        </div>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-border/60 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-[0.9375rem] font-semibold">{T('allDecks')}</p>
            <p className="mt-0.5 text-[0.75rem] text-muted-foreground tabular-nums">
              {T('newCards')}: {nf(all.new)} · {T('learning')}: {nf(all.learning)} · {T('reviewCards')}: {nf(all.review)}
            </p>
          </div>
          <Button size="sm" disabled={!allDue} onClick={() => onReview(null)} className="rounded-full px-4">{T('startReview')}</Button>
        </div>
        {decks.map(d => {
          const c = deckCounts(fc, d.id, fc.cfg, now)
          const due = dueTotal(c)
          const depth = deckDepth(d.name) - 1
          return (
            <div key={d.id} className="flex flex-wrap items-center gap-3 border-b border-border/50 px-4 py-3 last:border-b-0">
              <div className="min-w-0 flex-1" style={{ paddingInlineStart: depth * 16 }}>
                <p className="truncate text-[0.875rem] font-medium">{d.name}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.75rem] tabular-nums text-muted-foreground">
                  <span className={cn(c.new > 0 && 'text-primary')}>{T('newCards')}: {nf(c.new)}</span>
                  <span>{T('learning')}: {nf(c.learning)}</span>
                  <span>{T('reviewCards')}: {nf(c.review)}</span>
                </p>
              </div>
              <Badge className={cn(due > 0 && 'bg-primary/10 text-primary')}>{T('due')}: {nf(due)}</Badge>
              <Button size="sm" variant={due ? 'default' : 'outline'} disabled={!due} onClick={() => onReview(d.id)} className="rounded-full">{T('startReview')}</Button>
              <Button size="sm" variant="ghost" onClick={() => onAddNote(d.id)} className="rounded-full text-muted-foreground">{T('addNote')}</Button>
              {d.id != 1 && <Button size="sm" variant="ghost" onClick={() => removeDeck(d.id)} className="rounded-full text-muted-foreground hover:text-destructive">{T('deleteDeck')}</Button>}
            </div>)
        })}
      </Card>

      {!fc.notes.length && (
        <div className="rounded-[16px] border border-dashed border-border/70 px-6 py-10 text-center">
          <p className="text-[0.875rem] font-medium">{T('emptyDeck')}</p>
          <p className="mt-1.5 text-[0.75rem] text-muted-foreground">{T('emptyDeckSub')}</p>
        </div>
      )}
    </div>
  )
}
