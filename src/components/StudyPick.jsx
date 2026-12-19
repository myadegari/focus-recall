import { useState } from 'react'
import { PlusIcon } from './icons/plus'
import { useApp, today, uid } from '../store'
import { leaves, leafName } from '../lib/books'
import { Button, cn } from '../ui'
import { Input } from './ui/input'
import Modal from './Modal'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from './ui/select'
import { Combobox } from './ui/combobox'
// One item of a book, with its page count, for the places that log or plan a reading.
// The list is searchable: a book with 145 lessons stays quick to use.
export function UnitSelect({ book, value, onChange, className }) {
  const { tr, nf } = useApp(), ls = leaves(book), ok = ls.some(l => l.key == value)
  if (!ls.length) return null
  const options = ls.map(l => ({
    value: l.key,
    label: `${leafName(book, l, tr, nf)}${l.pages ? ` · ${nf(l.pages)} ${tr('page')}` : ''}`,
    keywords: `${nf(l.no)} ${l.part ? nf(l.unit.no) + '.' + nf(l.no) : ''} ${l.title || ''} ${l.unit?.title || ''}`,
  }))
  return (<Combobox value={ok ? value : ''} onValueChange={v => onChange(v)} options={options}
    placeholder={tr('pickUnit')} searchPlaceholder={tr('searchUnit')} emptyText={tr('noUnitMatch')}
    ariaLabel={tr('studyUnit')} className={className}
    triggerClassName="h-8 max-w-[13rem] border-border/60 bg-transparent px-2 text-[0.75rem]"
    contentClassName="max-h-none" />)
}
/** Pick the book and the unit a study/practice task is about — or add a book right here. */
export default function StudyPick({ book, unit, onChange, compact = false }) {
  const { S, up, tr, nf } = useApp(), books = S.books || [], b = books.find(x => x.id == book)
  const [open, setOpen] = useState(false), [title, setTitle] = useState('')
  const addBook = () => { const t = title.trim(); if (!t) return; const id = uid()
    up(s => { s.books = [...(s.books || []), { id, title: t, author: '', created: today(), label: 'section', units: [] }] })
    onChange({ book: id, unit: '' }); setTitle(''); setOpen(false) }
  return (<>
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      <Select value={b ? b.id : 'none'} onValueChange={v => { if (v == '__new') return setOpen(true); onChange({ book: v == 'none' ? '' : v, unit: '' }) }}>
        <SelectTrigger size="sm" aria-label={tr('studyBook')} className={cn('h-8 max-w-[12rem] rounded-lg border-border/60 bg-transparent px-2', compact ? 'text-[0.75rem] text-muted-foreground' : 'text-[0.75rem]')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper" className="min-w-44">
          <SelectItem value="none">{tr('studyBook')}</SelectItem>
          {books.map(x => <SelectItem key={x.id} value={x.id}>{x.title}</SelectItem>)}
          <SelectItem value="__new">{tr('newBook')}</SelectItem>
        </SelectContent>
      </Select>
      {b && <UnitSelect book={b} value={unit} onChange={v => onChange({ book: b.id, unit: v })} />}
      {b && !leaves(b).length && !compact && <span className="text-[0.75rem] text-muted-foreground">{tr('noStructure')}</span>}
    </div>
    <Modal open={open} onOpenChange={setOpen} title={tr('newBook')} description={tr('newBookSub')}>
      <div className="mt-4 flex gap-2">
        <Input autoFocus value={title} onChange={e => setTitle(e.target.value)} onKeyDown={e => e.key == 'Enter' && addBook()} placeholder={tr('addBook')} aria-label={tr('addBook')} />
        <Button onClick={addBook} disabled={!title.trim()} aria-label={tr('add')} className="shrink-0 px-3"><PlusIcon className="size-4" /></Button>
      </div>
    </Modal>
  </>)
}