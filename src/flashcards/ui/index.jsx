// The flashcards page: decks, review, browser, note types and settings in one
// place, plus the import and export dialogs that speak Anki's .apkg format.
import { useState } from 'react'
import { useApp } from '../../store'
import { Button, Chip, PageHeader, Switch, Label, Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../../ui'
import Modal from '../../components/Modal'
import { t } from './strings'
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
  'new-format': 'warnAnki21b', 'no-collection': 'warnNoCollection', 'bad-zip': 'notApkg',
  noteTypeKept: 'warnNoteTypeKept', media: 'warnMedia',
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

export default function Flashcards() {
  const { S, setFc, dailyBackup, tr, nf } = useApp()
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

  const openImport = () => { setImp({ mode: 'ignore', preserve: true, deck: 1 }); setReport(null); setErr(''); setProg(null) }
  const openExport = () => { setExp({ deck: 'all', sched: true, media: true, format: 'apkg' }); setReport(null); setErr(''); setProg(null) }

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
      try { dailyBackup?.() } catch {}
      if (isZip) {
        // The whole package (base64 decode, zip, sql.js, state merge) runs in a Web Worker.
        const res = await runApkgJob('import', {
          ...(picked.bytes ? { bytes: picked.bytes } : { base64: picked.base64 }), fc,
          opts: { mode: imp.mode, preserveScheduling: imp.preserve, now: Date.now(), appCfg: S.cfg },
        }, p => setProg(p))
        setFc(res.fc, true)
        setReport({ kind: 'apkg', ...res.report })
      } else {
        const text = decodeText(picked.bytes || base64ToBytes(picked.base64))
        const res = importText(fc, text, {
          separator: 'tab', hasHeader: true, deckId: imp.deck, noteTypeId: fc.noteTypes[0]?.id,
          now: new Date(), sourceName: picked.name,
        })
        setFc(res.fc, true)
        setReport({ kind: 'text', notesAdded: res.report.added, notesSkipped: res.report.skipped, cardsAdded: 0, warnings: res.report.warnings })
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
        await saveBytes(`${base}.txt`, encodeText(out.text))
        setReport({ kind: 'text', count: out.count })
      } else {
        // Building the .apkg and encoding it for the desktop dialog run in a Web Worker.
        const out = await runApkgJob('export', {
          fc, output: window.api?.saveBytes ? 'base64' : 'bytes',
          opts: { includeScheduling: exp.sched, includeMedia: exp.media, deckIds, now: Date.now() },
        }, p => setProg(p))
        await saveBytes(`${base}.apkg`, out.base64 ?? out.bytes)
        setReport({ kind: 'apkg', ...out.stats })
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

  return (
    <div className="pb-2">
      <PageHeader title={T('flashcards')} sub={T('fcSub')}
        action={<Button onClick={() => setEdit({ noteId: null, deckId: 1 })} className="h-11 rounded-full px-5">{T('addNote')}</Button>} />

      {edit ? (
        <Editor noteId={edit.noteId} deckId={edit.deckId} onClose={() => setEdit(null)} onSaved={() => setEdit(null)} />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-1" role="tablist" aria-label={T('flashcards')}>
            {TABS.map(k => <Chip key={k} active={tab == k} onClick={() => setTab(k)}>{T(TAB_KEY[k])}</Chip>)}
          </div>
          {tab == 'decks' && (
            <DeckList onReview={id => setReview(id)} onAddNote={deckId => setEdit({ noteId: null, deckId })}
              onImport={openImport} onExport={openExport}
              onBrowse={() => setTab('browse')} onTypes={() => setTab('noteTypes')} onSettings={() => setTab('settings')} />)}
          {tab == 'browse' && <Browse onEdit={noteId => setEdit({ noteId, deckId: 1 })} />}
          {tab == 'noteTypes' && <NoteTypes />}
          {tab == 'settings' && <FcSettings />}
        </>
      )}

      <Modal open={!!imp} onOpenChange={o => !o && !busy && setImp(null)} title={T('import')} description={T('importApkg')}>
        {imp && (
          <div className="mt-4 space-y-3">
            <div>
              <Label className="mb-1 block text-[0.75rem] text-muted-foreground">{T('importMode')}</Label>
              <Select value={imp.mode} onValueChange={v => setImp(x => ({ ...x, mode: v }))}>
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
              <Switch checked={imp.preserve} onCheckedChange={v => setImp(x => ({ ...x, preserve: !!v }))} aria-label={T('keepProgress')} />
            </div>
            <div>
              <Label className="mb-1 block text-[0.75rem] text-muted-foreground">{T('pickDeck')}</Label>
              <Select value={String(imp.deck)} onValueChange={v => setImp(x => ({ ...x, deck: +v }))}>
                <SelectTrigger size="sm" aria-label={T('pickDeck')} className="h-9 w-full text-[0.8125rem]"><SelectValue /></SelectTrigger>
                <SelectContent position="popper">{fc.decks.map(d => <SelectItem key={d.id} value={String(d.id)}>{d.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {busy && prog && <ProgressBar label={T(PHASE_KEY[prog.phase] || 'importing')} prog={prog} nf={nf} />}
            {!!err && <p className="rounded-[10px] bg-destructive/10 px-3 py-2 text-[0.75rem] leading-relaxed text-destructive">{err}</p>}
            {report && (
              <div className="rounded-[10px] bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] px-3 py-2.5 text-[0.75rem] leading-relaxed">
                <p className="font-medium">{T('imported')}</p>
                <p className="mt-1 tabular-nums text-muted-foreground">
                  {T('notesAdded')}: {nf(report.notesAdded || 0)} · {T('cardsAdded')}: {nf(report.cardsAdded || 0)}
                  {!!report.notesUpdated && <> · {T('notesUpdated')}: {nf(report.notesUpdated)}</>}
                  {!!report.notesSkipped && <> · {T('notesSkipped')}: {nf(report.notesSkipped)}</>}
                  {!!report.decksAdded && <> · {T('decksAdded')}: {nf(report.decksAdded)}</>}
                  {!!report.logsAdded && <> · {T('logsAdded')}: {nf(report.logsAdded)}</>}
                  {!!report.approx && <> · {T('approx')}: {nf(report.approx)}</>}
                </p>
                {(report.warnings || []).map(w => <p key={w.code} className="mt-1 text-[0.75rem] text-destructive">{warnText(w.code)}</p>)}
              </div>)}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => setImp(null)}>{T('cancel')}</Button>
              <Button size="sm" disabled={busy} onClick={runImport}>{busy ? T('importing') : T('chooseFile')}</Button>
            </div>
          </div>)}
      </Modal>

      <Modal open={!!exp} onOpenChange={o => !o && !busy && setExp(null)} title={T('export')} description={T('exportApkg')}>
        {exp && (
          <div className="mt-4 space-y-3">
            <div>
              <Label className="mb-1 block text-[0.75rem] text-muted-foreground">{T('deck')}</Label>
              <Select value={String(exp.deck)} onValueChange={v => setExp(x => ({ ...x, deck: v }))}>
                <SelectTrigger size="sm" aria-label={T('deck')} className="h-9 w-full text-[0.8125rem]"><SelectValue /></SelectTrigger>
                <SelectContent position="popper">
                  <SelectItem value="all">{T('allDecks')}</SelectItem>
                  {fc.decks.map(d => <SelectItem key={d.id} value={String(d.id)}>{d.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="mb-1 block text-[0.75rem] text-muted-foreground">{T('export')}</Label>
              <Select value={exp.format} onValueChange={v => setExp(x => ({ ...x, format: v }))}>
                <SelectTrigger size="sm" aria-label={T('export')} className="h-9 w-full text-[0.8125rem]"><SelectValue /></SelectTrigger>
                <SelectContent position="popper">
                  <SelectItem value="apkg">{T('exportApkg')}</SelectItem>
                  <SelectItem value="text">{T('exportText')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {exp.format == 'apkg' && (<>
              <div className="flex items-center gap-3">
                <p className="min-w-0 flex-1 text-[0.8125rem] font-medium">{T('keepProgress')}</p>
                <Switch checked={exp.sched} onCheckedChange={v => setExp(x => ({ ...x, sched: !!v }))} aria-label={T('keepProgress')} />
              </div>
              <div className="flex items-center gap-3">
                <p className="min-w-0 flex-1 text-[0.8125rem] font-medium">Media</p>
                <Switch checked={exp.media} onCheckedChange={v => setExp(x => ({ ...x, media: !!v }))} aria-label="Media" />
              </div>
            </>)}
            {busy && prog && <ProgressBar label={T(PHASE_KEY[prog.phase] || 'exporting')} prog={prog} nf={nf} />}
            {!!err && <p className="rounded-[10px] bg-destructive/10 px-3 py-2 text-[0.75rem] leading-relaxed text-destructive">{err}</p>}
            {report && (
              <div className="rounded-[10px] bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] px-3 py-2.5 text-[0.75rem] leading-relaxed">
                <p className="font-medium">{T('exported')}</p>
                {report.kind == 'apkg' && (
                  <p className="mt-1 tabular-nums text-muted-foreground">
                    {T('notesAdded')}: {nf(report.notes || 0)} · {T('cardsAdded')}: {nf(report.cards || 0)} · {T('decksAdded')}: {nf(report.decks || 0)}
                  </p>)}
                {report.kind == 'text' && <p className="mt-1 tabular-nums text-muted-foreground">{T('notesAdded')}: {nf(report.count || 0)}</p>}
              </div>)}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => setExp(null)}>{T('cancel')}</Button>
              <Button size="sm" disabled={busy} onClick={runExport}>{busy ? T('exporting') : T('export')}</Button>
            </div>
          </div>)}
      </Modal>
    </div>
  )
}
