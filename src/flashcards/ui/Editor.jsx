// Add or edit one note: pick the note type and deck, fill the fields (with bold
// and italic), add tags, see the cards live and hear the text with the voice.
import { useMemo, useState } from 'react'
import { useApp } from '../../store'
import { Button, Card, Input, Textarea, Label, Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../../ui'
import { t } from './strings'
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
  const note = noteId != null ? fc.notes.find(n => n.id == noteId) : null
  const [ntId, setNtId] = useState(() => (note ? note.noteTypeId : fc.noteTypes[0]?.id))
  const nt = fc.noteTypes.find(x => x.id == ntId) || fc.noteTypes[0]
  const names = fieldsOf(nt)
  const [deck, setDeck] = useState(() => (note ? note.deckId : (startDeck || 1)))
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
    if (note) upFc(f => updateNote(f, note.id, { noteTypeId: nt.id, deckId: deck, fields, tags: tagList }))
    else upFc(f => createNote(f, { noteTypeId: nt.id, deckId: deck, fields, tags: tagList }))
    setMsg(T('saved'))
    onSaved?.()
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[0.9375rem] font-semibold">{note ? T('edit') : T('addNote')}</h2>
          <Button variant="ghost" size="sm" onClick={onClose} className="ms-auto rounded-full text-muted-foreground">{T('cancel')}</Button>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <div>
            <Label className="mb-1 block text-[0.75rem] text-muted-foreground">{T('noteType')}</Label>
            <Select value={String(nt?.id)} onValueChange={v => pickType(+v)}>
              <SelectTrigger size="sm" aria-label={T('noteType')} className="h-9 w-full text-[0.8125rem]"><SelectValue /></SelectTrigger>
              <SelectContent position="popper">{fc.noteTypes.map(x => <SelectItem key={x.id} value={String(x.id)}>{x.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <Label className="mb-1 block text-[0.75rem] text-muted-foreground">{T('deck')}</Label>
            <Select value={String(deck)} onValueChange={v => setDeck(+v)}>
              <SelectTrigger size="sm" aria-label={T('deck')} className="h-9 w-full text-[0.8125rem]"><SelectValue /></SelectTrigger>
              <SelectContent position="popper">{fc.decks.map(d => <SelectItem key={d.id} value={String(d.id)}>{d.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>

        <div className="mt-3 space-y-3">
          {names.map((n, i) => (
            <div key={n + i}>
              <div className="mb-1 flex items-center gap-1.5">
                <Label htmlFor={`fc-f-${i}`} className="text-[0.75rem] text-muted-foreground">{n}</Label>
                <span className="ms-auto flex items-center gap-1">
                  <Button type="button" variant="ghost" size="icon-xs" title="Bold" aria-label="Bold" onClick={() => wrap(i, 'b')} className="text-[0.75rem] font-bold text-muted-foreground">B</Button>
                  <Button type="button" variant="ghost" size="icon-xs" title="Italic" aria-label="Italic" onClick={() => wrap(i, 'i')} className="text-[0.75rem] italic text-muted-foreground">I</Button>
                </span>
              </div>
              <Textarea id={`fc-f-${i}`} dir="auto" rows={2} value={fields[i] || ''}
                onChange={e => setField(i, e.target.value)} className="text-[0.8125rem] leading-relaxed" />
            </div>))}
        </div>

        <div className="mt-3">
          <Label htmlFor="fc-tags" className="mb-1 block text-[0.75rem] text-muted-foreground">{T('addTags')}</Label>
          <Input id="fc-tags" value={tags} onChange={e => setTags(e.target.value)} className="h-9 text-[0.8125rem]" />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={save} className="rounded-full px-4">{T('save')}</Button>
          <Button size="sm" variant="outline" onClick={testVoice} className="rounded-full">🔊 {T('testVoice')}</Button>
          {!!msg && <span className="text-[0.75rem] text-muted-foreground">{msg}</span>}
        </div>
      </Card>

      <Card className="p-4">
        <p className="text-[0.75rem] font-medium text-muted-foreground">{T('preview')}</p>
        {frontEmpty
          ? <p className="mt-3 text-[0.75rem] text-muted-foreground">{T('cardRule')}</p>
          : (<>
            <div className="mt-2 rounded-[12px] border border-border/60 px-4 py-5">
              <CardView html={front.html} css={nt?.css || ''} media={fc.media || []} className="text-[1.125rem] leading-relaxed" />
            </div>
            <p className="mt-4 text-[0.75rem] font-medium text-muted-foreground">{T('showAnswer')}</p>
            <div className="mt-2 rounded-[12px] border border-border/60 px-4 py-5">
              <CardView html={back.html} css={nt?.css || ''} media={fc.media || []} className="text-[1.125rem] leading-relaxed" />
            </div>
          </>)}
      </Card>
    </div>
  )
}
