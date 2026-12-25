// The card browser: every note in one table, with a text search, a deck filter,
// and edit / delete on each row.
import { useMemo, useState } from 'react'
import { useApp } from '../../store'
import Modal from '../../components/Modal'
import { Button, Card, Input, Badge, Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../../ui'
import { t, deckLabel, noteTypeLabel } from './strings'
import { fieldsOf, fieldsObject, noteTypeOf, deckName, deckChildrenIds } from '../store/model.js'
import { deleteNote } from '../store/ops.js'
import { stripHtml } from '../template-engine/html.js'
import { normText } from '../../lib/features.js'

export default function Browse({ onEdit }) {
  const { S, upFc, nf } = useApp()
  const fc = S.fc
  const lang = S.cfg.lang == 'fa' ? 'fa' : 'en'
  const T = k => t(lang, k)
  const [q, setQ] = useState('')
  const [deck, setDeck] = useState('all')
  const [pending, setPending] = useState(null)
  const needle = normText(q)

  const rows = useMemo(() => {
    const ids = deck == 'all' ? null : new Set(deckChildrenIds(fc, +deck))
    const out = []
    for (const note of fc.notes) {
      if (ids && !ids.has(note.deckId)) continue
      const nt = noteTypeOf(fc, note)
      const names = nt ? fieldsOf(nt) : []
      const obj = nt ? fieldsObject(nt, note) : {}
      const cards = fc.cards.filter(c => c.noteId == note.id)
      const first = stripHtml(obj[names[0]] || '') || stripHtml(note.fields?.[0] || '')
      const hay = normText([first, ...names.map(n => stripHtml(obj[n] || '')), (note.tags || []).join(' '), deckLabel(deckName(fc, note.deckId), lang), noteTypeLabel(nt?.name, lang)].join(' '))
      if (needle && !hay.includes(needle)) continue
      out.push({ note, nt, names, obj, cards, first })
    }
    return out
  }, [fc, q, deck, lang])

  const remove = note => {
    upFc(f => deleteNote(f, note.id), true)
    setPending(null)
  }
  const unsuspend = note => upFc(f => {
    for (const c of f.cards) if (c.noteId == note.id) c.suspended = false
  }, true)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input value={q} onChange={e => setQ(e.target.value)} placeholder={T('search')} aria-label={T('search')}
          className="h-9 min-w-48 flex-1 text-[0.8125rem] sm:max-w-80" />
        <Select value={deck} onValueChange={setDeck}>
          <SelectTrigger size="sm" aria-label={T('deck')} className="h-9 w-44 text-[0.8125rem]"><SelectValue /></SelectTrigger>
          <SelectContent position="popper">
            <SelectItem value="all">{T('allDecks')}</SelectItem>
            {fc.decks.map(d => <SelectItem key={d.id} value={String(d.id)}>{deckLabel(d.name, lang)}</SelectItem>)}
          </SelectContent>
        </Select>
        <span className="ms-auto text-[0.75rem] tabular-nums text-muted-foreground">{nf(rows.length)}</span>
      </div>

      <Card className="overflow-hidden">
        {rows.map(({ note, nt, names, obj, cards, first }) => (
          <div key={note.id} className="flex flex-wrap items-center gap-2.5 border-b border-border/50 px-4 py-3 last:border-b-0">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[0.875rem] font-medium" dir="auto">{first || '—'}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.75rem] text-muted-foreground">
                <span>{deckLabel(deckName(fc, note.deckId), lang)}</span>
                <span>· {noteTypeLabel(nt?.name, lang)}</span>
                <span>· {T('cardOf')}: {nf(cards.length)}</span>
                {!!(note.tags || []).length && <span>· {(note.tags || []).map(x => '#' + x).join(' ')}</span>}
              </p>
              {names.length > 1 && (
                <p className="mt-1 line-clamp-1 text-[0.75rem] text-muted-foreground" dir="auto">
                  {names.slice(1).map(n => stripHtml(obj[n] || '')).filter(Boolean).join(' · ')}
                </p>)}
            </div>
            {cards.some(c => c.suspended) && (<>
              <Badge>{T('suspend')}</Badge>
              <Button size="sm" variant="outline" onClick={() => unsuspend(note)} className="px-3">{T('unsuspend')}</Button>
            </>)}
            <Button size="sm" variant="outline" onClick={() => onEdit(note.id)} className="px-3">{T('edit')}</Button>
            <Button size="sm" variant="ghost" onClick={() => setPending(note)} aria-label={T('deleteNamed').replace('{name}', first || '')} className="px-2.5 text-muted-foreground hover:text-destructive">{T('delete')}</Button>
          </div>))}
        {!rows.length && <p className="px-4 py-10 text-center text-[0.8125rem] text-muted-foreground">{T('noResults')}</p>}
      </Card>

      <Modal open={!!pending} onOpenChange={o => !o && setPending(null)}
        title={T('delete')} description={T('deleteNoteConfirm')}>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={() => setPending(null)} className="px-4">{T('cancel')}</Button>
          <Button variant="destructive" size="sm" onClick={() => remove(pending)} className="px-4">{T('delete')}</Button>
        </div>
      </Modal>
    </div>
  )
}
