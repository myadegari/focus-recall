// Boxes and linked notes are created from a task's property strip. This list is
// the missing management surface: rename nothing, but see every reference and
// remove the ones that are no longer wanted, without leaving dangling task links.
import { useEffect } from 'react'
import { useApp } from '../store'
import Modal from './Modal'
import { Button, Badge } from '../ui'
import { FolderIcon } from './icons/folder'
import { FileTextIcon } from './icons/file-text'
import { TrashIcon } from './icons/trash'

export default function ReferencesDialog({ open, onOpenChange, focusRef }) {
  const { S, up, tr, nf, ask } = useApp()
  const boxes = S.boxes || [], notes = S.notes || []
  const target = focusRef ? `ref-target-${focusRef.kind}-${focusRef.id}` : ''
  useEffect(() => {
    if (!open || !target) return
    document.getElementById(target)?.scrollIntoView?.({ block: 'center' })
  }, [open, target])

  const removeBox = async b => {
    const name = b.title || tr('unnamedBox')
    if (!await ask({ title: tr('delBox'), body: name, ok: tr('delete') })) return
    up(s => {
      s.boxes = (s.boxes || []).filter(x => x.id != b.id)
      for (const t of s.tasks || []) if (t.box == b.id) t.box = ''
      for (const n of s.notes || []) if (n.box == b.id) n.box = ''
    })
  }
  const removeNote = async n => {
    const name = n.title || n.body || tr('unnamedNote')
    if (!await ask({ title: tr('delNote'), body: name, ok: tr('delete') })) return
    up(s => {
      s.notes = (s.notes || []).filter(x => x.id != n.id)
      for (const t of s.tasks || []) if (Array.isArray(t.notes)) t.notes = t.notes.filter(x => x.id != n.id)
    })
  }
  const row = (id, active) => `${id} rounded-[10px] px-2 py-2 transition-colors ${active ? 'bg-primary/10 ring-1 ring-primary/30' : 'hover:bg-accent/50'}`

  return (
    <Modal open={open} onOpenChange={onOpenChange} title={`${tr('boxes')} · ${tr('notes')}`}
      className="sm:max-w-[560px]" innerClassName="max-h-[calc(100dvh-2rem)] overflow-y-auto">
      <div className="mt-4 space-y-5">
        <section>
          <div className="mb-1.5 flex items-center gap-2">
            <h3 className="text-[0.8125rem] font-semibold">{tr('boxes')}</h3>
            <Badge>{nf(boxes.length)}</Badge>
          </div>
          <div className="space-y-0.5">
            {boxes.map(b => {
              const used = (S.tasks || []).filter(t => t.box == b.id).length
              return (<div key={b.id} id={`ref-target-box-${b.id}`} className={row('flex items-start gap-2.5', target === `ref-target-box-${b.id}`)}>
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><FolderIcon className="size-3.5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.8125rem] font-medium">{b.title || tr('unnamedBox')}</span>
                  <span className="mt-0.5 block truncate text-[0.75rem] text-muted-foreground">{b.desc || `${nf(used)} ${tr('agenda')}`}</span>
                </span>
                <Button type="button" variant="ghost" size="icon-xs" onClick={() => removeBox(b)} title={tr('delBox')} aria-label={`${tr('delBox')}: ${b.title || tr('unnamedBox')}`}
                  className="shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><TrashIcon className="size-3.5" /></Button>
              </div>)
            })}
            {!boxes.length && <p className="px-2 py-1 text-[0.75rem] text-muted-foreground">{tr('none')}</p>}
          </div>
        </section>
        <section>
          <div className="mb-1.5 flex items-center gap-2">
            <h3 className="text-[0.8125rem] font-semibold">{tr('notes')}</h3>
            <Badge>{nf(notes.length)}</Badge>
          </div>
          <div className="space-y-0.5">
            {notes.map(n => {
              const used = (S.tasks || []).filter(t => (t.notes || []).some(x => x.id == n.id)).length
              return (<div key={n.id} id={`ref-target-note-${n.id}`} className={row('flex items-start gap-2.5', target === `ref-target-note-${n.id}`)}>
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><FileTextIcon className="size-3.5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.8125rem] font-medium">{n.title || tr('unnamedNote')}</span>
                  <span className="mt-0.5 block whitespace-pre-wrap break-words text-[0.75rem] leading-relaxed text-muted-foreground">{n.body || `${nf(used)} ${tr('agenda')}`}</span>
                </span>
                <Button type="button" variant="ghost" size="icon-xs" onClick={() => removeNote(n)} title={tr('delNote')} aria-label={`${tr('delNote')}: ${n.title || n.body || tr('unnamedNote')}`}
                  className="shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><TrashIcon className="size-3.5" /></Button>
              </div>)
            })}
            {!notes.length && <p className="px-2 py-1 text-[0.75rem] text-muted-foreground">{tr('none')}</p>}
          </div>
        </section>
      </div>
    </Modal>
  )
}
