// Note types: the fields, the card templates and the CSS of each kind of note.
// The imported Anki models (for example the irregular verbs) show up here too.
import { useState } from 'react'
import { useApp } from '../../store'
import { Button, Card, Input, Textarea, Label, Badge, Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../../ui'
import { t, noteTypeLabel } from './strings'
import { fieldsOf, syncNoteCards } from '../store/model.js'
import { XIcon } from '../../components/icons/x'

const DEFAULT_CSS = '.card { font-family: Arial, sans-serif; font-size: 22px; text-align: center; }'
let editorKey = 0
const nextKey = () => `nt-new-${++editorKey}`

// When a field is renamed, template tokens that still name the old field must
// follow it. Only field references inside {{...}} are touched; card prose and
// CSS stay exactly as the user wrote them.
function renameFieldRefs(src, map) {
  if (!map.size) return src
  return String(src || '').replace(/\{\{([\s\S]*?)\}\}/g, (all, inner) => {
    let prefix = '', body = inner
    const lead = /^(\s*[#^/]\s*)/.exec(inner)
    if (lead) { prefix = lead[1]; body = inner.slice(lead[0].length) }
    const colon = body.lastIndexOf(':')
    const head = colon >= 0 ? body.slice(0, colon + 1) : ''
    const name = (colon >= 0 ? body.slice(colon + 1) : body).trim()
    const next = map.get(name.toLowerCase())
    return next ? `{{${prefix}${head}${next}}}` : all
  })
}

function TypeEditor({ nt, onSave, T, lang, nf, ask }) {
  const [name, setName] = useState(nt.name || '')
  const [type, setType] = useState(nt.type === 'cloze' ? 'cloze' : 'standard')
  const [fields, setFields] = useState(() => fieldsOf(nt).map((n, i) => ({ key: `old-f-${i}`, name: n, source: i })))
  const [templates, setTemplates] = useState(() => (nt.templates || []).map((x, i) => ({ key: `old-t-${i}`, source: i, name: x.name || '', qfmt: x.qfmt || '', afmt: x.afmt || '' })))
  const [css, setCss] = useState(nt.css || '')
  const [sortField, setSortField] = useState(() => Math.min(Math.max(0, +nt.sortField || 0), Math.max(0, fieldsOf(nt).length - 1)))
  const [msg, setMsg] = useState('')

  const setField = (i, v) => setFields(f => f.map((x, k) => (k == i ? { ...x, name: v } : x)))
  const setTpl = (i, patch) => setTemplates(ts => ts.map((x, k) => (k == i ? { ...x, ...patch } : x)))
  const addField = () => setFields(f => [...f, { key: nextKey(), name: `${T('field')} ${nf(f.length + 1)}`, source: -1 }])
  const removeField = async i => { if (fields.length <= 1) return
    if (!await ask({ title: T('delete'), body: `${T('field')}: ${fields[i].name}`, ok: T('delete') })) return
    setFields(f => f.filter((_, k) => k != i))
    setSortField(s => s == i ? 0 : s > i ? s - 1 : s) }
  const addTemplate = () => setTemplates(ts => [...ts, {
    key: nextKey(), source: -1, name: `${T('cardOf')} ${nf(ts.length + 1)}`, qfmt: '{{Front}}', afmt: '{{FrontSide}}\n\n<hr id="answer">\n\n{{Back}}',
  }])
  const removeTemplate = async i => { if (templates.length <= 1) return
    if (!await ask({ title: T('delete'), body: templates[i].name || T('templatesTab'), ok: T('delete') })) return
    setTemplates(ts => ts.filter((_, k) => k != i)) }
  const save = () => {
    const clean = fields.map((f, i) => ({ name: String(f.name || `${T('field')} ${nf(i + 1)}`).trim() || `${T('field')} ${nf(i + 1)}`, ord: i }))
    if (new Set(clean.map(f => f.name.toLowerCase())).size != clean.length) {
      setMsg(T('fieldDup')); return
    }
    const oldNames = fieldsOf(nt)
    const rename = new Map()
    fields.forEach(f => { const old = f.source >= 0 ? oldNames[f.source] : ''; if (old && old != f.name) rename.set(old.toLowerCase(), f.name) })
    const mapped = templates.map(x => ({
      name: x.name, qfmt: renameFieldRefs(x.qfmt, rename), afmt: renameFieldRefs(x.afmt, rename),
    }))
    onSave({
      ...nt, name: name.trim() || nt.name, type,
      fields: clean,
      templates: mapped.map((x, i) => ({ ...x, name: x.name || `${T('cardOf')} ${nf(i + 1)}`, ord: i })),
      css, sortField: Math.min(sortField, Math.max(0, clean.length - 1)),
    }, { fieldSource: fields.map(f => f.source), templateSource: templates.map(x => x.source) })
    // A second save in the same editor must map against the already-saved type,
    // not against the type as it was when this editor first opened.
    setFields(f => f.map((x, i) => ({ ...x, key: `old-f-${i}`, source: i })))
    setTemplates(ts => ts.map((x, i) => ({ ...x, key: `old-t-${i}`, source: i })))
    setMsg(T('saved'))
  }

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-[0.9375rem] font-semibold">{noteTypeLabel(nt.name, lang)}</h2>
        <Badge>{type === 'cloze' ? T('cloze') : T('standard')}</Badge>
        <Button size="sm" onClick={save} className="ms-auto px-4">{T('save')}</Button>
        {!!msg && <span className="text-[0.75rem] text-muted-foreground">{msg}</span>}
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div>
          <Label htmlFor="nt-name" className="mb-1 block text-[0.75rem] text-muted-foreground">{T('noteType')}</Label>
          <Input id="nt-name" value={name} onChange={e => setName(e.target.value)} className="h-9 text-[0.8125rem]" />
        </div>
        <div>
          <Label className="mb-1 block text-[0.75rem] text-muted-foreground">{T('typeLabel')}</Label>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger size="sm" aria-label={T('typeLabel')} className="h-9 w-full text-[0.8125rem]"><SelectValue /></SelectTrigger>
            <SelectContent position="popper">
              <SelectItem value="standard">{T('standard')}</SelectItem>
              <SelectItem value="cloze">{T('cloze')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="mt-4">
        <div className="mb-1.5 flex items-center gap-2">
          <p className="text-[0.75rem] font-medium text-muted-foreground">{T('fieldsTab')}</p>
          <Button size="sm" variant="outline" onClick={addField} className="ms-auto h-7 rounded-[8px] px-2.5 text-[0.75rem]">{T('addField')}</Button>
        </div>
        <div className="space-y-1.5">
          {fields.map((f, i) => (
            <div key={f.key} className="flex items-center gap-2">
              <span className="w-6 shrink-0 text-center text-[0.6875rem] tabular-nums text-muted-foreground">{nf(i + 1)}</span>
              <Input value={f.name} onChange={e => setField(i, e.target.value)} aria-label={`${T('field')} ${nf(i + 1)}`} className="h-8 text-[0.8125rem]" />
              <Button type="button" variant="ghost" size="icon-xs" disabled={fields.length <= 1} onClick={() => removeField(i)} aria-label={`${T('delete')}: ${f.name}`} title={T('delete')} className="shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><XIcon className="size-3.5" /></Button>
            </div>))}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <Label htmlFor="nt-sort" className="text-[0.75rem] text-muted-foreground">{T('sortField')}</Label>
          <Select value={String(sortField)} onValueChange={v => setSortField(+v)}>
            <SelectTrigger size="sm" aria-label={T('sortField')} className="h-8 w-44 text-[0.8125rem]"><SelectValue /></SelectTrigger>
          <SelectContent position="popper">{fields.map((f, i) => <SelectItem key={f.key} value={String(i)}>{f.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>

      <div className="mt-4">
        <div className="mb-1.5 flex items-center gap-2">
          <p className="text-[0.75rem] font-medium text-muted-foreground">{T('templatesTab')}</p>
          <Button size="sm" variant="outline" onClick={addTemplate} className="ms-auto h-7 rounded-[8px] px-2.5 text-[0.75rem]">{T('addTemplate')}</Button>
        </div>
        <div className="space-y-3">
          {templates.map((tp, i) => (
            <div key={tp.key} className="rounded-[12px] border border-border/60 p-3">
              <div className="flex items-center gap-2">
                <Input value={tp.name} onChange={e => setTpl(i, { name: e.target.value })} aria-label={`${T('templatesTab')} ${nf(i + 1)}`} className="h-8 text-[0.8125rem]" />
                <Button type="button" variant="ghost" size="icon-xs" disabled={templates.length <= 1} onClick={() => removeTemplate(i)} aria-label={`${T('delete')}: ${tp.name}`} title={T('delete')} className="shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><XIcon className="size-3.5" /></Button>
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <div>
                  <Label className="mb-1 block text-[0.6875rem] text-muted-foreground">{T('frontTpl')}</Label>
                  <Textarea dir="ltr" rows={4} value={tp.qfmt} onChange={e => setTpl(i, { qfmt: e.target.value })} className="font-mono text-[0.75rem] leading-relaxed" />
                </div>
                <div>
                  <Label className="mb-1 block text-[0.6875rem] text-muted-foreground">{T('backTpl')}</Label>
                  <Textarea dir="ltr" rows={4} value={tp.afmt} onChange={e => setTpl(i, { afmt: e.target.value })} className="font-mono text-[0.75rem] leading-relaxed" />
                </div>
              </div>
            </div>))}
        </div>
      </div>

      <div className="mt-4">
        <Label htmlFor="nt-css" className="mb-1 block text-[0.75rem] text-muted-foreground">{T('cssTab')}</Label>
        <Textarea id="nt-css" dir="ltr" rows={5} value={css} onChange={e => setCss(e.target.value)} className="font-mono text-[0.75rem] leading-relaxed" />
      </div>
    </Card>
  )
}

export default function NoteTypes() {
  const { S, upFc, nf, ask } = useApp()
  const fc = S.fc
  const lang = S.cfg.lang == 'fa' ? 'fa' : 'en'
  const T = k => t(lang, k)
  const [sel, setSel] = useState(() => fc.noteTypes[0]?.id)
  const nt = fc.noteTypes.find(x => x.id == sel) || fc.noteTypes[0]

  const saveType = (next, meta = {}) => upFc(f => {
    const i = f.noteTypes.findIndex(x => x.id == next.id)
    if (i < 0) return
    const old = f.noteTypes[i]
    const notes = f.notes.filter(n => n.noteTypeId == next.id)
    // Removing a template shifts the ordinals of the ones after it. Remap the
    // existing card's template index before syncing, so its review history stays
    // attached instead of being deleted and rebuilt as a new card.
    const dropped = new Set()
    if (Array.isArray(meta.fieldSource)) {
      for (const note of notes) note.fields = meta.fieldSource.map(src => src >= 0 ? String(note.fields?.[src] ?? '') : '')
    }
    if (old.type !== next.type) {
      for (const note of notes) for (const card of f.cards) if (card.noteId == note.id) dropped.add(card.id)
    } else if (Array.isArray(meta.templateSource)) {
      const remap = new Map()
      meta.templateSource.forEach((src, newIndex) => { if (src >= 0) remap.set(src, newIndex) })
      for (const note of notes) for (const card of f.cards) if (card.noteId == note.id) {
        const idx = remap.get(card.templateIndex)
        if (idx == null) dropped.add(card.id)
        else card.templateIndex = idx
      }
    }
    if (dropped.size) f.cards = f.cards.filter(c => !dropped.has(c.id))
    f.noteTypes[i] = next
    // Templates/type may now generate a different set of cards. Existing cards
    // keep their scheduling; new template/cloze cards are created as new cards.
    for (const note of notes) syncNoteCards(f, note)
  }, true)
  const addType = () => {
    const id = Date.now()
    const f1 = T('fieldFront'), f2 = T('fieldBack')
    const next = {
      id, name: T('newType'), type: 'standard',
      fields: [{ name: f1, ord: 0 }, { name: f2, ord: 1 }],
      templates: [{ name: `${T('cardOf')} 1`, ord: 0, qfmt: `{{${f1}}}`, afmt: `{{FrontSide}}\n\n<hr id="answer">\n\n{{${f2}}}` }],
      css: DEFAULT_CSS, sortField: 0,
    }
    upFc(f => { f.noteTypes.push(next) }, true)
    setSel(id)
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
      <Card className="h-fit overflow-hidden">
        <div className="flex items-center gap-2 border-b border-border/60 px-3 py-2.5">
          <p className="text-[0.75rem] font-medium text-muted-foreground">{T('noteTypes')}</p>
          <Button size="sm" variant="outline" onClick={addType} className="ms-auto h-7 rounded-[8px] px-2.5 text-[0.75rem]">{T('newType')}</Button>
        </div>
        {fc.noteTypes.map(x => (
          <button key={x.id} type="button" onClick={() => setSel(x.id)}
            className={`block w-full truncate px-3 py-2.5 text-start text-[0.8125rem] transition-colors hover:bg-accent/70 ${x.id == nt?.id ? 'bg-accent/70 font-medium' : ''}`}>
            {noteTypeLabel(x.name, lang)}
          </button>))}
      </Card>
      {nt && <TypeEditor key={nt.id} nt={nt} onSave={saveType} T={T} lang={lang} nf={nf} ask={ask} />}
    </div>
  )
}
