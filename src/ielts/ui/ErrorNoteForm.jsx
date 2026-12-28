import { useState } from 'react'
import { useApp } from '../../store'
import { Button, Textarea } from '../../ui'
import { ieltsRepository } from '../repository'
import { normalizeEntity, newId, ERROR_CATEGORIES } from '../model'
import { errorLabelKey } from '../errors'

export default function ErrorNoteForm({ sourceType, sourceId, skill, onSaved }) {
  const { tr } = useApp()
  const [category, setCategory] = useState('other')
  const [note, setNote] = useState('')
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async () => {
    if (!note.trim() || busy) return
    setBusy(true)
    setError('')
    try {
      const entry = normalizeEntity('errors', {
        id: newId('err'), sourceType, sourceId, skill, category,
        note: note.trim(), resolved: false,
      })
      const result = await ieltsRepository.put('errors', entry.id, entry)
      if (!result?.ok) { setError(result?.error || 'Could not save the error'); return }
      setSaved(true)
      setNote('')
      onSaved?.(entry)
    } catch (e) {
      setError(e?.message || 'Could not save the error')
    } finally { setBusy(false) }
  }

  return (
    <div className="mt-4 border-t border-border/60 pt-4">
      <p className="eyebrow">{tr('errorBook')}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select value={category} onChange={event => { setCategory(event.target.value); setSaved(false) }}
          aria-label={tr('errorCategory')}
          className="h-8 rounded-[8px] border border-border bg-input px-2 text-[0.75rem]">
          {ERROR_CATEGORIES.map(value => <option key={value} value={value}>{tr(errorLabelKey(value))}</option>)}
        </select>
        <Button size="xs" variant="outline" disabled={busy || !note.trim()} onClick={save}>
          {saved ? tr('errorSaved') : tr('addToError')}
        </Button>
      </div>
      <Textarea value={note} onChange={event => { setNote(event.target.value); setSaved(false) }}
        aria-label={tr('notes')} placeholder={tr('notes')} className="mt-2 min-h-16 text-[0.8125rem]" />
      {error && <p role="alert" className="mt-2 text-[0.75rem] text-destructive">{error}</p>}
    </div>
  )
}
