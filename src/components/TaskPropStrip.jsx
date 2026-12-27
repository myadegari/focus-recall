// The extra properties of a task, from Box's entity strip: kind (task or
// event), box/project, time of day, due time, reminder, location and linked
// notes. The parent owns the draft values; this strip only renders controls,
// all of them shadcn parts (Select, Input, Button), never native controls.
import { useState } from 'react'
import { PlusIcon } from './icons/plus'
import { XIcon } from './icons/x'
import { FolderIcon } from './icons/folder'
import { MapPinIcon } from './icons/map-pin'
import { FileTextIcon } from './icons/file-text'
import { BellIcon } from './icons/bell'
import { CalendarIcon } from './icons/calendar'
import { SunriseIcon } from './icons/sunrise'
import { useApp, today, uid } from '../store'
import { Select, SelectTrigger, SelectContent, SelectItem } from './ui/select'
import { TimePicker } from './ui/time-picker'
import { Button, Input } from '../ui'

export const TOD_KEY = { morning: 'todMorning', day: 'todDay', evening: 'todEvening' }

const chipTrigger = 'h-8 rounded-full border-border/70 px-2.5 text-[0.75rem]'
const inlineInput = 'h-7 w-32 rounded-[6px] bg-[color-mix(in_srgb,var(--foreground)_5%,transparent)] px-1.5 text-[0.75rem] focus-visible:ring-2 focus-visible:ring-ring/50'
const timeField = 'w-[6.5rem]'

export const PropStrip = ({ value, onChange, S, onCreate }) => { const { tr, up } = useApp()
  const [newBox, setNewBox] = useState(''), [newNoteT, setNewNoteT] = useState(''), [newNoteB, setNewNoteB] = useState('')
  const [addingBox, setAddingBox] = useState(false), [addingNote, setAddingNote] = useState(false)
  const boxes = S.boxes || [], notes = S.notes || []
  const makeBox = () => { const title = newBox.trim(); if (!title) return
    const id = uid(); up(s => { s.boxes = [...(s.boxes || []), { id, title, desc: '', kind: 'project', status: 'active', color: '', created: today() }] }); onCreate?.({ kind: 'box', id })
    onChange({ box: id }); setNewBox(''); setAddingBox(false) }
  const makeNote = () => { const title = newNoteT.trim(), body = newNoteB.trim(); if (!title && !body) return
    const n = { id: uid(), title, body, box: value.box || '', created: today() }
    up(s => { s.notes = [...(s.notes || []), n] })
    onCreate?.({ kind: 'note', id: n.id })
    onChange({ notes: [...(value.notes || []), n] }); setNewNoteT(''); setNewNoteB(''); setAddingNote(false) }
  const selBox = value.box ? boxes.find(b => b.id == value.box) : null
  const todLabel = value.tod && value.tod != 'anytime' ? tr(TOD_KEY[value.tod]) : tr('todAnytime')
  return (<div className="flex flex-wrap items-center gap-1.5">
    <Select value={value.kind == 'event' ? 'event' : 'task'} onValueChange={v => onChange({ kind: v })}>
      <SelectTrigger size="sm" aria-label={tr('kind')} className={chipTrigger}>
        <CalendarIcon className="size-3.5 text-muted-foreground" />
        <span>{value.kind == 'event' ? tr('event') : tr('kndTask')}</span>
      </SelectTrigger>
      <SelectContent position="popper" className="min-w-32">
        <SelectItem value="task">{tr('kndTask')}</SelectItem>
        <SelectItem value="event">{tr('event')}</SelectItem>
      </SelectContent>
    </Select>
    <Select value={addingBox ? 'none' : (value.box || 'none')} onValueChange={v => { if (v == '__new') return setAddingBox(true); onChange({ box: v == 'none' ? '' : v }) }}>
      <SelectTrigger size="sm" aria-label={tr('box')} className={chipTrigger}>
        <FolderIcon className="size-3.5 text-muted-foreground" />
        <span>{selBox ? selBox.title : tr('noBox')}</span>
      </SelectTrigger>
      <SelectContent position="popper" className="min-w-36">
        <SelectItem value="none">{tr('noBox')}</SelectItem>
        {boxes.map(b => <SelectItem key={b.id} value={b.id}>{b.title}</SelectItem>)}
        <SelectItem value="__new">{tr('newBox')}</SelectItem>
      </SelectContent>
    </Select>
    {addingBox && (
      <div className="flex items-center gap-1">
        <Input autoFocus value={newBox} onChange={e => setNewBox(e.target.value)} placeholder={tr('boxTitlePh')} aria-label={tr('boxTitlePh')}
          onKeyDown={e => { if (e.key == 'Enter') { e.preventDefault(); makeBox() } if (e.key == 'Escape') setAddingBox(false) }}
          className={inlineInput} />
        <Button type="button" variant="ghost" size="icon-xs" onClick={makeBox} className="text-primary hover:text-primary" aria-label={tr('add')}><PlusIcon className="size-3.5" /></Button>
      </div>)}
    <Select value={value.tod || 'anytime'} onValueChange={v => onChange({ tod: v == 'anytime' ? '' : v })}>
      <SelectTrigger size="sm" aria-label={tr('timeOfDay')} className={chipTrigger}>
        <SunriseIcon className="size-3.5 text-muted-foreground" />
        <span>{todLabel}</span>
      </SelectTrigger>
      <SelectContent position="popper" className="min-w-32">
        <SelectItem value="anytime">{tr('todAnytime')}</SelectItem>
        {['morning', 'day', 'evening'].map(k => <SelectItem key={k} value={k}>{tr(TOD_KEY[k])}</SelectItem>)}
      </SelectContent>
    </Select>
    <span className="flex items-center gap-1.5 rounded-full border border-border/70 ps-2.5 pe-1 py-0.5 text-[0.75rem] text-muted-foreground">
      <BellIcon className="size-3.5" />{tr('reminder')}
      <TimePicker compact locale={S.cfg.lang === 'en' ? 'en' : 'fa'} value={value.remind || ''} onChange={v => onChange({ remind: v || '' })} className={timeField} />
    </span>
    <span className="flex items-center gap-1.5 rounded-full border border-border/70 ps-2.5 pe-1 py-0.5 text-[0.75rem] text-muted-foreground">
      <MapPinIcon className="size-3.5" />{tr('location')}
      <Input value={value.loc || ''} onChange={e => onChange({ loc: e.target.value })} aria-label={tr('location')} placeholder={tr('locPh')} className={inlineInput} />
    </span>
    {(value.notes || []).map(n => (
      <span key={n.id} className="flex max-w-44 items-center gap-1 rounded-full border border-border/70 px-2 py-0.5 text-[0.75rem] text-muted-foreground">
        <FileTextIcon className="size-3.5 shrink-0" /><span className="truncate">{n.title || n.body}</span>
        <Button type="button" variant="ghost" size="icon-xs" onClick={() => onChange({ notes: (value.notes || []).filter(z => z.id != n.id) })} aria-label={tr('delete')}
          className="size-4 rounded-full p-0 hover:text-destructive"><XIcon className="size-3" /></Button>
      </span>))}
    <Select value="none" onValueChange={v => { if (v == '__new') return setAddingNote(true); if (v == 'none') return; const n = notes.find(z => z.id == v); if (n) onChange({ notes: [...(value.notes || []), n] }) }}>
      <SelectTrigger size="sm" aria-label={tr('linkedNote')} className={chipTrigger}>
        <FileTextIcon className="size-3.5 text-muted-foreground" />
        <span>{tr('linkedNote')}</span>
      </SelectTrigger>
      <SelectContent position="popper" className="min-w-40">
        <SelectItem value="none">{tr('linkedNote')}</SelectItem>
        {notes.filter(n => !(value.notes || []).some(z => z.id == n.id)).map(n => <SelectItem key={n.id} value={n.id}>{n.title || n.body}</SelectItem>)}
        <SelectItem value="__new">{tr('addNote')}</SelectItem>
      </SelectContent>
    </Select>
    {addingNote && (
      <div className="flex flex-wrap items-center gap-1">
        <Input autoFocus value={newNoteT} onChange={e => setNewNoteT(e.target.value)} placeholder={tr('noteTitlePh')} aria-label={tr('noteTitlePh')}
          onKeyDown={e => { if (e.key == 'Enter') { e.preventDefault(); makeNote() } if (e.key == 'Escape') setAddingNote(false) }}
          className={'w-28 ' + inlineInput} />
        <Input value={newNoteB} onChange={e => setNewNoteB(e.target.value)} placeholder={tr('noteBodyPh')} aria-label={tr('noteBodyPh')}
          onKeyDown={e => { if (e.key == 'Enter') { e.preventDefault(); makeNote() } if (e.key == 'Escape') setAddingNote(false) }}
          className={inlineInput} />
        <Button type="button" variant="ghost" size="icon-xs" onClick={makeNote} className="text-primary hover:text-primary" aria-label={tr('add')}><PlusIcon className="size-3.5" /></Button>
      </div>)}
    <span className="flex items-center gap-1.5 rounded-full border border-border/70 ps-2.5 pe-1 py-0.5 text-[0.75rem] text-muted-foreground">
      <CalendarIcon className="size-3.5" />{tr('dueTime')}
      <TimePicker compact locale={S.cfg.lang === 'en' ? 'en' : 'fa'} value={value.time || ''} onChange={v => onChange({ time: v || '' })} className={timeField} />
    </span>
  </div>) }
