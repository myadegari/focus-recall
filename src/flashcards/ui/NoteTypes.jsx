// Note types: the fields, the card templates and the CSS of each kind of note.
// The imported Anki models (for example the irregular verbs) show up here too.
import { useState } from 'react'
import { useApp } from '../../store'
import { Button, Card, Input, Textarea, Label, Badge, Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../../ui'
import { t, noteTypeLabel } from './strings'
import { fieldsOf } from '../store/model.js'

const DEFAULT_CSS = '.card { font-family: Arial, sans-serif; font-size: 22px; text-align: center; }'

function TypeEditor({ nt, onSave, T, lang, nf }) {
  const [name, setName] = useState(nt.name || '')
  const [type, setType] = useState(nt.type === 'cloze' ? 'cloze' : 'standard')
  const [fields, setFields] = useState(() => fieldsOf(nt))
  const [templates, setTemplates] = useState(() => (nt.templates || []).map(x => ({ name: x.name || '', qfmt: x.qfmt || '', afmt: x.afmt || '' })))
  const [css, setCss] = useState(nt.css || '')
  const [sortField, setSortField] = useState(() => Math.min(Math.max(0, +nt.sortField || 0), Math.max(0, fieldsOf(nt).length - 1)))
  const [msg, setMsg] = useState('')

  const setField = (i, v) => setFields(f => f.map((x, k) => (k == i ? v : x)))
  const setTpl = (i, patch) => setTemplates(ts => ts.map((x, k) => (k == i ? { ...x, ...patch } : x)))
  const addField = () => setFields(f => [...f, `${T('field')} ${nf(f.length + 1)}`])
  const addTemplate = () => setTemplates(ts => [...ts, {
    name: `${T('cardOf')} ${nf(ts.length + 1)}`, qfmt: '{{Front}}', afmt: '{{FrontSide}}\n\n<hr id="answer">\n\n{{Back}}',
  }])
  const save = () => {
    const clean = fields.map((n, i) => ({ name: String(n || `${T('field')} ${nf(i + 1)}`).trim() || `${T('field')} ${nf(i + 1)}`, ord: i }))
    onSave({
      ...nt, name: name.trim() || nt.name, type,
      fields: clean,
      templates: templates.map((x, i) => ({ ...x, name: x.name || `${T('cardOf')} ${nf(i + 1)}`, ord: i })),
      css, sortField: Math.min(sortField, Math.max(0, clean.length - 1)),
    })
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
            <div key={i} className="flex items-center gap-2">
              <span className="w-6 shrink-0 text-center text-[0.6875rem] tabular-nums text-muted-foreground">{nf(i + 1)}</span>
              <Input value={f} onChange={e => setField(i, e.target.value)} aria-label={`${T('field')} ${nf(i + 1)}`} className="h-8 text-[0.8125rem]" />
            </div>))}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <Label htmlFor="nt-sort" className="text-[0.75rem] text-muted-foreground">{T('sortField')}</Label>
          <Select value={String(sortField)} onValueChange={v => setSortField(+v)}>
            <SelectTrigger size="sm" aria-label={T('sortField')} className="h-8 w-44 text-[0.8125rem]"><SelectValue /></SelectTrigger>
            <SelectContent position="popper">{fields.map((f, i) => <SelectItem key={i} value={String(i)}>{f}</SelectItem>)}</SelectContent>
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
            <div key={i} className="rounded-[12px] border border-border/60 p-3">
              <Input value={tp.name} onChange={e => setTpl(i, { name: e.target.value })} aria-label={`${T('templatesTab')} ${nf(i + 1)}`} className="h-8 text-[0.8125rem]" />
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
  const { S, upFc, nf } = useApp()
  const fc = S.fc
  const lang = S.cfg.lang == 'fa' ? 'fa' : 'en'
  const T = k => t(lang, k)
  const [sel, setSel] = useState(() => fc.noteTypes[0]?.id)
  const nt = fc.noteTypes.find(x => x.id == sel) || fc.noteTypes[0]

  const saveType = next => upFc(f => {
    const i = f.noteTypes.findIndex(x => x.id == next.id)
    if (i >= 0) f.noteTypes[i] = next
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
      {nt && <TypeEditor key={nt.id} nt={nt} onSave={saveType} T={T} lang={lang} nf={nf} />}
    </div>
  )
}
