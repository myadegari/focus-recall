// Add or edit one note inside a dialog: pick the note type and deck, fill the
// fields (with bold and italic), add tags, see the cards live and hear the text.
import { useMemo, useState } from 'react'
import { useApp } from '../../store'
import { Button, Input, Textarea, Label, Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../../ui'
import { t, noteTypeLabel, deckLabel } from './strings'
import CardView from './CardView'
import { fieldsOf, fieldsObject, noteTypeOf, deckName } from '../store/model.js'
import { createNote, updateNote } from '../store/ops.js'
import { renderCard } from '../template-engine/index.js'
import { stripHtml } from '../template-engine/html.js'
import { defaultEngine } from '../tts/engine.js'

export default function Editor({ noteId, deckId: startDeck, onClose, onSaved }) {
  const { S, upFc } = useApp()
  const fc = S.fc
  const lang = S.cfg.lang == 'fa' ? 'fa' : 'en'
  const T = k => t(lang, k)
  const dark = S.cfg.theme === 'dark'
  const note = noteId != null ? fc.notes.find(n => n.id == noteId) : null
  const [ntId, setNtId] = useState(() => (note ? note.noteTypeId : fc.noteTypes[0]?.id))
  const nt = fc.noteTypes.find(x => x.id == ntId) || fc.noteTypes[0]
  const names = fieldsOf(nt)
  const [deck, setDeck] = useState(() => (note ? note.deckId : (fc.decks.some(d => d.id == startDeck) ? startDeck : (fc.decks[0]?.id ?? 1))))
  const [fields, setFields] = useState(() => {
    if (note) { const o = fieldsObject(noteTypeOf(fc, note) || nt, note); return names.map(n => o[n] ?? '') }
    return names.map(() => '')
  })
  const [tags, setTags] = useState(() => (note ? (note.tags || []).join(' ') : ''))
  const [msg, setMsg] = useState('')

  const pickType = id => {
    const next = fc.noteTypes.find(x => x.id == id)
    if (!next) return
    const old = Object.fromEntries(names.map((n, i) => [n, fields[i] || '']))
    setNtId(id)
    setFields(fieldsOf(next).map(n => old[n] ?? ''))
  }
  const setField = (i, v) => setFields(f => f.map((x, k) => (k == i ? v : x)))
  const wrap = (i, tag) => {
    const el = document.getElementById('fc-f-' + i)
    const cur = fields[i] || ''
    if (!el) return setField(i, cur + `<${tag}></${tag}>`)
    const a = el.selectionStart ?? cur.length, b = el.selectionEnd ?? cur.length
    const inner = cur.slice(a, b) || '…'
    const next = `${cur.slice(0, a)}<${tag}>${inner}</${tag}>${cur.slice(b)}`
    setField(i, next)
    requestAnimationFrame(() => { try { el.focus(); el.setSelectionRange(a + tag.length + 2, a + tag.length + 2 + inner.length) } catch {} })
  }

  const fieldObj = useMemo(() => Object.fromEntries(names.map((n, i) => [n, fields[i] || ''])), [fields, ntId])
  const tagList = tags.split(/[\s,]+/).map(s => s.trim()).filter(Boolean)
  const template = nt?.templates?.[0] || null
  const deckTitle = deckName(fc, deck)
  const front = template ? renderCard({ template, noteType: nt, fields: fieldObj, tags: tagList, deck: deckTitle, cardOrd: 0, showAnswer: false }) : null
  const back = template ? renderCard({ template, noteType: nt, fields: fieldObj, tags: tagList, deck: deckTitle, cardOrd: 0, showAnswer: true }) : null
  const frontEmpty = !front || (stripHtml(front.html).trim() === '' && !/<(img|audio|video|hr|table|iframe)\b/i.test(front.html))

  const testVoice = () => {
    const text = stripHtml(fields.find(f => String(f).trim()) || '')
    if (!text) return
    defaultEngine().speak(text, { lang: 'en-US', rate: fc.cfg.ttsRate, voice: fc.cfg.ttsVoice })
  }
  const save = () => {
    if (!fields.some(f => String(f).trim())) { setMsg(T('emptyField')); return }
    // Flush the write at once: the note is on disk before the dialog closes.
    if (note) upFc(f => updateNote(f, note.id, { noteTypeId: nt.id, deckId: deck, fields, tags: tagList }), true)
    else upFc(f => createNote(f, { noteTypeId: nt.id, deckId: deck, fields, tags: tagList }), true)
    setMsg(T('saved'))
    onSaved?.()
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <Label className="mb-1 block text-[0.75rem] text-muted-foreground">{T('noteType')}</Label>
              <Select value={String(nt?.id)} onValueChange={v => pickType(+v)}>
                <SelectTrigger size="sm" aria-label={T('noteType')} className="h-9 w-full text-[0.8125rem]"><SelectValue /></SelectTrigger>
                <SelectContent position="popper">{fc.noteTypes.map(x => <SelectItem key={x.id} value={String(x.id)}>{noteTypeLabel(x.name, lang)}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1 block text-[0.75rem] text-muted-foreground">{T('deck')}</Label>
              <Select value={String(deck)} onValueChange={v => setDeck(+v)}>
                <SelectTrigger size="sm" aria-label={T('deck')} className="h-9 w-full text-[0.8125rem]"><SelectValue /></SelectTrigger>
                <SelectContent position="popper">{fc.decks.map(d => <SelectItem key={d.id} value={String(d.id)}>{deckLabel(d.name, lang)}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-3">
            {names.map((n, i) => (
              <div key={n + i}>
                <div className="mb-1 flex items-center gap-1.5">
                  <Label htmlFor={`fc-f-${i}`} className="text-[0.75rem] text-muted-foreground">{n}</Label>
                  <span className="ms-auto flex items-center gap-1">
                    <Button type="button" variant="ghost" size="icon-xs" title={T('bold')} aria-label={T('bold')} onClick={() => wrap(i, 'b')} className="rounded-[6px] text-[0.75rem] font-bold text-muted-foreground">B</Button>
                    <Button type="button" variant="ghost" size="icon-xs" title={T('italic')} aria-label={T('italic')} onClick={() => wrap(i, 'i')} className="rounded-[6px] text-[0.75rem] italic text-muted-foreground">I</Button>
                  </span>
                </div>
                <Textarea id={`fc-f-${i}`} dir="auto" rows={2} value={fields[i] || ''}
                  onChange={e => setField(i, e.target.value)} className="text-[0.8125rem] leading-relaxed" />
              </div>))}
          </div>

          <div>
            <Label htmlFor="fc-tags" className="mb-1 block text-[0.75rem] text-muted-foreground">{T('addTags')}</Label>
            <Input id="fc-tags" value={tags} onChange={e => setTags(e.target.value)} className="h-9 text-[0.8125rem]" />
          </div>
        </div>

        <div className="min-w-0 rounded-[14px] border border-border/60 bg-[color-mix(in_srgb,var(--foreground)_3%,transparent)] p-4">
          <p className="text-[0.75rem] font-medium text-muted-foreground">{T('preview')}</p>
          {frontEmpty
            ? <p className="mt-3 text-[0.75rem] text-muted-foreground">{T('cardRule')}</p>
            : (<>
              <div className="mt-2 rounded-[10px] border border-border/60 bg-card px-4 py-5">
                <CardView html={front.html} css={nt?.css || ''} media={fc.media || []} dark={dark} className="text-[1.125rem] leading-relaxed" />
              </div>
              <p className="mt-4 text-[0.75rem] font-medium text-muted-foreground">{T('showAnswer')}</p>
              <div className="mt-2 rounded-[10px] border border-border/60 bg-card px-4 py-5">
                <CardView html={back.html} css={nt?.css || ''} media={fc.media || []} dark={dark} className="text-[1.125rem] leading-relaxed" />
              </div>
            </>)}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-4">
        <Button size="sm" variant="outline" onClick={testVoice}>🔊 {T('testVoice')}</Button>
        {!!msg && <span className="text-[0.75rem] text-muted-foreground">{msg}</span>}
        <div className="ms-auto flex items-center gap-2">
          <Button size="sm" variant="ghost" onClick={onClose} className="text-muted-foreground">{T('cancel')}</Button>
          <Button size="sm" onClick={save} className="px-5">{T('save')}</Button>
        </div>
      </div>
    </div>
  )
}
