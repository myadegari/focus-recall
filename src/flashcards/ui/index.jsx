// The flashcards page: decks, review, browser, note types and settings in one
// place, plus the import and export dialogs that speak Anki's .apkg format.
import { useEffect, useState } from 'react'
import { useApp } from '../../store'
import { Button, PageHeader, Switch, Label, Select, SelectTrigger, SelectValue, SelectContent, SelectItem, Tabs, TabsList, TabsTrigger } from '../../ui'
import Modal from '../../components/Modal'
import { CircleCheckIcon } from '../../components/icons/circle-check'
import { t, deckLabel } from './strings'
import DeckList from './DeckList'
import Review from './Review'
import Browse from './Browse'
import Editor from './Editor'
import NoteTypes from './NoteTypes'
import FcSettings from './FcSettings'
import { pickBytes, saveBytes, decodeText, encodeText } from './files.js'
import { importText, exportText } from '../anki-format/text.js'
import { runApkgJob } from '../anki-format/worker-client.js'
import { base64ToBytes } from '../anki-format/media.js'

const TABS = ['decks', 'browse', 'noteTypes', 'settings']
const TAB_KEY = { decks: 'decks', browse: 'browse', noteTypes: 'noteTypes', settings: 'settings' }
const WARN_KEY = {
  'no-collection': 'warnNoCollection', 'bad-zip': 'notApkg', 'bad-package': 'notApkg',
  noteTypeKept: 'warnNoteTypeKept', media: 'warnMedia',
  noRows: 'warnRow', missingNoteType: 'warnRow', fieldCount: 'warnRow', badOrdinal: 'warnRow',
}
const PHASE_KEY = { decode: 'phaseDecode', encode: 'phaseEncode', read: 'phaseRead', notes: 'phaseNotes', cards: 'phaseCards', media: 'phaseMedia', zip: 'phaseZip' }
const NO_COUNT_PHASES = new Set(['read', 'zip', 'decode', 'encode'])

// Progress bar for a running .apkg job (import or export).
function ProgressBar({ label, prog, nf }) {
  const pct = Math.max(0, Math.min(100, Math.round(prog?.pct ?? 0)))
  const count = prog && prog.total > 1 && !NO_COUNT_PHASES.has(prog.phase)
    ? ` · ${nf(prog.done)} / ${nf(prog.total)}` : ''
  return (
    <div className="space-y-1.5" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={label}>
      <div className="flex items-center justify-between gap-2 text-[0.75rem] text-muted-foreground">
        <span>{label}{count}</span>
        <span className="tabular-nums">{pct}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--foreground)_12%,transparent)]">
        <div className="h-full rounded-full bg-primary transition-[width] duration-200" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

// The clear "it worked" block: icon, counts, deck name, warnings.
function SuccessBox({ title, sub, children, warnings, warnText }) {
  return (
    <div className="rounded-[12px] border border-success/30 bg-success/10 px-3.5 py-3.5">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-success/20 text-success">
          <CircleCheckIcon className="size-4" />
        </span>
        <div className="min-w-0 flex-1 text-[0.8125rem] leading-relaxed">
          <p className="font-semibold text-foreground">{title}</p>
          {sub && <p className="mt-0.5 text-[0.75rem] text-muted-foreground">{sub}</p>}
          {children}
          {(warnings || []).map(w => <p key={w.code + (w.detail || '')} className="mt-1 text-[0.75rem] text-destructive">{warnText(w.code)}</p>)}
        </div>
      </div>
    </div>
  )
}

export default function Flashcards({ focus, clearFocus, heading, sub }) {
  const { S, setFc, dailyBackup, nf } = useApp()
  const fc = S.fc
  const lang = S.cfg.lang == 'fa' ? 'fa' : 'en'
  const T = k => t(lang, k)
  const [tab, setTab] = useState('decks')
  const [review, setReview] = useState(undefined)
  const [edit, setEdit] = useState(null)
  const [imp, setImp] = useState(null)
  const [exp, setExp] = useState(null)
  const [busy, setBusy] = useState(false)
  const [prog, setProg] = useState(null)
  const [report, setReport] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    if (!focus?.id) return
    setReview(undefined)
    if (focus.kind === 'deck') { setTab('decks'); clearFocus?.(); return }
    if (focus.kind === 'fcn') {
      const note = S.fc.notes.find(n => n.id == focus.id)
      if (note) { setTab('browse'); setEdit({ noteId: note.id, deckId: note.deckId }) }
    }
    clearFocus?.()
  }, [focus])

  const openImport = () => { setImp({ mode: 'ignore', preserve: true, deck: 1 }); setReport(null); setErr(''); setProg(null) }
  const openExport = () => { setExp({ deck: 'all', sched: true, media: true, format: 'apkg' }); setReport(null); setErr(''); setProg(null) }
  const closeImport = () => { setImp(null); if (report) setTab('decks') }

  const runImport = async () => {
    if (busy || !imp) return
    setErr(''); setReport(null); setProg(null)
    const picked = await pickBytes()
    if (!picked) return
    setBusy(true)
    try {
      const isZip = /\.(apkg|colpkg|zip)$/i.test(picked.name) || (picked.bytes
        ? picked.bytes[0] === 0x50 && picked.bytes[1] === 0x4b
        : String(picked.base64 || '').startsWith('UEs'))
      const beforeDecks = new Set(fc.decks.map(d => d.name))
      const beforeCards = fc.cards.length
      try { dailyBackup?.() } catch {}
      if (isZip) {
        // The whole package (base64 decode, zip, sql.js, state merge) runs in a Web Worker.
        const res = await runApkgJob('import', {
          ...(picked.bytes ? { bytes: picked.bytes } : { base64: picked.base64 }), fc,
          opts: { mode: imp.mode, preserveScheduling: imp.preserve, now: Date.now(), appCfg: S.cfg },
        }, p => setProg(p))
        // Wait for the disk write before the success state shows.
        await Promise.resolve(setFc(res.fc, true))
        const deckName = res.fc.decks.find(d => !beforeDecks.has(d.name))?.name
          || res.fc.decks.find(d => d.id == imp.deck)?.name || ''
        setTab('decks')
        setReport({ kind: 'apkg', ...res.report, deckName })
      } else {
        const text = decodeText(picked.bytes || base64ToBytes(picked.base64))
        const separator = /\.csv$/i.test(picked.name) ? 'comma' : text.includes('\t') ? 'tab' : text.includes(',') ? 'comma' : 'tab'
        const res = importText(fc, text, {
          separator, hasHeader: true,
          deckId: imp.deck, noteTypeId: fc.noteTypes[0]?.id, mode: imp.mode,
          now: new Date(), sourceName: picked.name,
        })
        await Promise.resolve(setFc(res.fc, true))
        const deckName = res.fc.decks.find(d => !beforeDecks.has(d.name))?.name
          || res.fc.decks.find(d => d.id == imp.deck)?.name || ''
        setTab('decks')
        setReport({
          kind: 'text', notesAdded: res.report.added, notesSkipped: res.report.skipped,
          notesUpdated: res.report.updated,
          cardsAdded: Math.max(0, res.fc.cards.length - beforeCards),
          decksAdded: res.report.decksCreated || 0, warnings: res.report.warnings, deckName,
        })
      }
    } catch (e) {
      const code = e?.code || ''
      setErr(WARN_KEY[code] ? T(WARN_KEY[code]) : `${T('importFail')}${e?.message ? ' — ' + e.message : ''}`)
    }
    setBusy(false)
    setProg(null)
  }

  const runExport = async () => {
    if (busy || !exp) return
    setErr(''); setReport(null); setProg(null)
    setBusy(true)
    try {
      const deckIds = exp.deck == 'all' ? null : [+exp.deck]
      const base = `focus-recall-${new Date().toISOString().slice(0, 10)}`
      if (exp.format == 'text') {
        const out = exportText(fc, { deckIds })
        const path = await saveBytes(`${base}.txt`, encodeText(out.text))
        if (path !== '') setReport({ kind: 'text', count: out.count })
      } else {
        // Building the .apkg and encoding it for the desktop dialog run in a Web Worker.
        const out = await runApkgJob('export', {
          fc, output: window.api?.saveBytes ? 'base64' : 'bytes',
          opts: { includeScheduling: exp.sched, includeMedia: exp.media, deckIds, now: Date.now() },
        }, p => setProg(p))
        const path = await saveBytes(`${base}.apkg`, out.base64 ?? out.bytes)
        if (path !== '') setReport({ kind: 'apkg', ...out.stats })
      }
    } catch (e) {
      setErr(`${T('exportFail')}${e?.message ? ' — ' + e.message : ''}`)
    }
    setBusy(false)
    setProg(null)
  }

  const warnText = code => T(WARN_KEY[code] || 'importFail')

  if (review !== undefined) {
    return <Review deckId={review} onExit={() => setReview(undefined)} />
  }

  const impDone = !!report && !busy
  const expDone = !!report && !busy

  return (
    <div className="pb-2">
      <PageHeader title={heading || T('flashcards')} sub={sub || T('fcSub')}
        action={<Button onClick={() => setEdit({ noteId: null, deckId: fc.decks[0].id })} className="h-11 px-5">{T('addNote')}</Button>} />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-4 grid w-full grid-cols-4 sm:inline-flex sm:w-auto">
          {TABS.map(k => <TabsTrigger key={k} value={k} className="justify-center">{T(TAB_KEY[k])}</TabsTrigger>)}
        </TabsList>
      </Tabs>
      {tab == 'decks' && (
        <DeckList onReview={id => setReview(id)} onAddNote={deckId => setEdit({ noteId: null, deckId })}
          onImport={openImport} onExport={openExport} />)}
      {tab == 'browse' && <Browse onEdit={noteId => setEdit({ noteId, deckId: fc.decks[0].id })} />}
      {tab == 'noteTypes' && <NoteTypes />}
      {tab == 'settings' && <FcSettings />}

      <Modal open={!!edit} onOpenChange={o => !o && setEdit(null)}
        title={edit?.noteId != null ? T('editNote') : T('addNote')} description={T('addNoteSub')}
        className="sm:max-w-[920px]" innerClassName="max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:p-6">
        {edit && <Editor key={edit.noteId ?? 'new'} noteId={edit.noteId} deckId={edit.deckId}
          onClose={() => setEdit(null)} onSaved={() => setEdit(null)} />}
      </Modal>

      <Modal open={!!imp} onOpenChange={o => { if (!o && !busy) closeImport() }}
        title={impDone ? T('imported') : T('import')} description={impDone ? T('importedSub') : T('importApkg')}>
        {imp && (
          <div className="mt-4 space-y-3">
            {impDone ? (<>
              <SuccessBox title={T('imported')} warnings={report.warnings} warnText={warnText}>
                <p className="mt-1 tabular-nums text-muted-foreground">
                  {T('notesAdded')}: {nf(report.notesAdded || 0)} · {T('cardsAdded')}: {nf(report.cardsAdded || 0)}
                  {!!report.notesUpdated && <> · {T('notesUpdated')}: {nf(report.notesUpdated)}</>}
                  {!!report.notesSkipped && <> · {T('notesSkipped')}: {nf(report.notesSkipped)}</>}
                  {!!report.decksAdded && <> · {T('decksAdded')}: {nf(report.decksAdded)}</>}
                  {!!report.logsAdded && <> · {T('logsAdded')}: {nf(report.logsAdded)}</>}
                  {!!report.approx && <> · {T('approx')}: {nf(report.approx)}</>}
                </p>
                {!!report.deckName && (
                  <p className="mt-1 text-muted-foreground">{T('deck')}: <b className="font-medium text-foreground">{deckLabel(report.deckName, lang)}</b></p>
                )}
              </SuccessBox>
              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <Button variant="outline" size="sm" onClick={() => { setReport(null); setErr(''); setProg(null) }}>{T('importAnother')}</Button>
                <Button size="sm" onClick={closeImport} className="px-4">{T('viewDecks')}</Button>
              </div>
            </>) : (<>
              <div>
                <Label className="mb-1 block text-[0.75rem] text-muted-foreground">{T('importMode')}</Label>
                <Select value={imp.mode} disabled={busy} onValueChange={v => setImp(x => ({ ...x, mode: v }))}>
                  <SelectTrigger size="sm" aria-label={T('importMode')} className="h-9 w-full text-[0.8125rem]"><SelectValue /></SelectTrigger>
                  <SelectContent position="popper">
                    <SelectItem value="ignore">{T('modeIgnore')}</SelectItem>
                    <SelectItem value="update">{T('modeUpdate')}</SelectItem>
                    <SelectItem value="new">{T('modeCopy')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[0.8125rem] font-medium">{T('keepProgress')}</p>
                  <p className="mt-0.5 text-[0.75rem] leading-relaxed text-muted-foreground">{T('keepProgressSub')}</p>
                </div>
                <Switch checked={imp.preserve} disabled={busy} onCheckedChange={v => setImp(x => ({ ...x, preserve: !!v }))} aria-label={T('keepProgress')} />
              </div>
              <div>
                <Label className="mb-1 block text-[0.75rem] text-muted-foreground">{T('pickDeck')}</Label>
                <Select value={String(imp.deck)} disabled={busy} onValueChange={v => setImp(x => ({ ...x, deck: +v }))}>
                  <SelectTrigger size="sm" aria-label={T('pickDeck')} className="h-9 w-full text-[0.8125rem]"><SelectValue /></SelectTrigger>
                  <SelectContent position="popper">{fc.decks.map(d => <SelectItem key={d.id} value={String(d.id)}>{deckLabel(d.name, lang)}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              {busy && prog && <ProgressBar label={T(PHASE_KEY[prog.phase] || 'importing')} prog={prog} nf={nf} />}
              {!!err && <p className="rounded-[10px] bg-destructive/10 px-3 py-2 text-[0.75rem] leading-relaxed text-destructive">{err}</p>}
              <div className="flex justify-end gap-2 pt-1">
                <Button variant="ghost" size="sm" disabled={busy} onClick={() => setImp(null)} className="text-muted-foreground">{T('cancel')}</Button>
                <Button size="sm" disabled={busy} onClick={runImport} className="px-4">{busy ? T('importing') : T('chooseFile')}</Button>
              </div>
            </>)}
          </div>)}
      </Modal>

      <Modal open={!!exp} onOpenChange={o => !o && !busy && setExp(null)}
        title={expDone ? T('exported') : T('export')} description={T('exportApkg')}>
        {exp && (
          <div className="mt-4 space-y-3">
            {expDone ? (<>
              <SuccessBox title={T('exported')}>
                {report.kind == 'apkg' && (
                  <p className="mt-1 tabular-nums text-muted-foreground">
                    {T('notesAdded')}: {nf(report.notes || 0)} · {T('cardsAdded')}: {nf(report.cards || 0)} · {T('decksAdded')}: {nf(report.decks || 0)}
                  </p>)}
                {report.kind == 'text' && <p className="mt-1 tabular-nums text-muted-foreground">{T('notesAdded')}: {nf(report.count || 0)}</p>}
              </SuccessBox>
              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <Button variant="outline" size="sm" onClick={() => { setReport(null); setErr(''); setProg(null) }}>{T('exportAnother')}</Button>
                <Button size="sm" onClick={() => setExp(null)} className="px-4">{T('close')}</Button>
              </div>
            </>) : (<>
              <div>
                <Label className="mb-1 block text-[0.75rem] text-muted-foreground">{T('deck')}</Label>
                <Select value={String(exp.deck)} disabled={busy} onValueChange={v => setExp(x => ({ ...x, deck: v }))}>
                  <SelectTrigger size="sm" aria-label={T('deck')} className="h-9 w-full text-[0.8125rem]"><SelectValue /></SelectTrigger>
                  <SelectContent position="popper">
                    <SelectItem value="all">{T('allDecks')}</SelectItem>
                    {fc.decks.map(d => <SelectItem key={d.id} value={String(d.id)}>{deckLabel(d.name, lang)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="mb-1 block text-[0.75rem] text-muted-foreground">{T('typeLabel')}</Label>
                <Select value={exp.format} disabled={busy} onValueChange={v => setExp(x => ({ ...x, format: v }))}>
                  <SelectTrigger size="sm" aria-label={T('typeLabel')} className="h-9 w-full text-[0.8125rem]"><SelectValue /></SelectTrigger>
                  <SelectContent position="popper">
                    <SelectItem value="apkg">{T('exportApkg')}</SelectItem>
                    <SelectItem value="text">{T('exportText')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {exp.format == 'apkg' && (<>
                <div className="flex items-center gap-3">
                  <p className="min-w-0 flex-1 text-[0.8125rem] font-medium">{T('keepProgress')}</p>
                  <Switch checked={exp.sched} disabled={busy} onCheckedChange={v => setExp(x => ({ ...x, sched: !!v }))} aria-label={T('keepProgress')} />
                </div>
                <div className="flex items-center gap-3">
                  <p className="min-w-0 flex-1 text-[0.8125rem] font-medium">{T('media')}</p>
                  <Switch checked={exp.media} disabled={busy} onCheckedChange={v => setExp(x => ({ ...x, media: !!v }))} aria-label={T('media')} />
                </div>
              </>)}
              {busy && prog && <ProgressBar label={T(PHASE_KEY[prog.phase] || 'exporting')} prog={prog} nf={nf} />}
              {!!err && <p className="rounded-[10px] bg-destructive/10 px-3 py-2 text-[0.75rem] leading-relaxed text-destructive">{err}</p>}
              <div className="flex justify-end gap-2 pt-1">
                <Button variant="ghost" size="sm" disabled={busy} onClick={() => setExp(null)} className="text-muted-foreground">{T('cancel')}</Button>
                <Button size="sm" disabled={busy} onClick={runExport} className="px-4">{busy ? T('exporting') : T('export')}</Button>
              </div>
            </>)}
          </div>)}
      </Modal>
    </div>
  )
}
