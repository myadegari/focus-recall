// Flashcard settings: the English voice, its speed, auto-play, and the daily
// limits for new cards and reviews.
import { useEffect, useState } from 'react'
import { useApp } from '../../store'
import { Button, Card, Input, Label, Switch, Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '../../ui'
import { t, deckLabel } from './strings'
import { setDeckCaps } from '../store/ops.js'
import { compareDeckNames } from '../store/model.js'
import { defaultEngine, pickVoice, hasLanguageVoice } from '../tts/engine.js'

const SAMPLE = 'Practice makes perfect. Listen and repeat.'

// Daily limits of one deck. Empty means "use the global limit".
function DeckCaps({ d, lang, T, onSave }) {
  const [newCap, setNewCap] = useState(d.cfg?.newPerDay == null ? '' : String(d.cfg.newPerDay))
  const [revCap, setRevCap] = useState(d.cfg?.revPerDay == null ? '' : String(d.cfg.revPerDay))
  const save = (key, raw, set) => {
    const clean = String(raw).trim()
    const v = clean === '' ? null : (Number.isFinite(+clean) && +clean >= 0 ? Math.min(9999, Math.round(+clean)) : null)
    set(v == null ? '' : String(v))
    onSave(d.id, { newPerDay: key === 'newPerDay' ? v : d.cfg?.newPerDay ?? null, revPerDay: key === 'revPerDay' ? v : d.cfg?.revPerDay ?? null })
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="min-w-0 flex-1 truncate text-[0.8125rem]">{deckLabel(d.name, lang)}</span>
      <Input inputMode="numeric" value={newCap} onChange={e => setNewCap(e.target.value)} onBlur={() => save('newPerDay', newCap, setNewCap)}
        placeholder="—" aria-label={`${T('newCards')} · ${deckLabel(d.name, lang)}`} className="h-9 w-20 text-center text-[0.8125rem] tabular-nums" />
      <Input inputMode="numeric" value={revCap} onChange={e => setRevCap(e.target.value)} onBlur={() => save('revPerDay', revCap, setRevCap)}
        placeholder="—" aria-label={`${T('reviewCards')} · ${deckLabel(d.name, lang)}`} className="h-9 w-20 text-center text-[0.8125rem] tabular-nums" />
    </div>
  )
}

export default function FcSettings() {
  const { S, upFc, nf } = useApp()
  const fc = S.fc
  const cfg = fc.cfg
  const lang = S.cfg.lang == 'fa' ? 'fa' : 'en'
  const T = k => t(lang, k)
  const [voices, setVoices] = useState([])
  const [rate, setRate] = useState(String(cfg.ttsRate))
  const [newCap, setNewCap] = useState(String(cfg.newPerDay))
  const [revCap, setRevCap] = useState(String(cfg.revPerDay))

  useEffect(() => {
    const engine = defaultEngine()
    const load = () => { try { setVoices(engine.listVoices() || []) } catch { setVoices([]) } }
    load()
    window.speechSynthesis?.addEventListener?.('voiceschanged', load)
    return () => window.speechSynthesis?.removeEventListener?.('voiceschanged', load)
  }, [])

  const english = voices.filter(v => /^en\b/i.test(String(v.lang || '').replace(/_/g, '-')))
  const best = pickVoice(voices, 'en-US')
  const hasVoice = hasLanguageVoice(voices, 'en-US')
  const patch = p => upFc(f => { f.cfg = { ...f.cfg, ...p } })
  const saveRate = () => {
    const n = Number(rate)
    const v = Number.isFinite(n) ? Math.min(2, Math.max(0.25, Math.round(n * 100) / 100)) : cfg.ttsRate
    setRate(String(v)); patch({ ttsRate: v })
  }
  const saveCap = (key, raw, fallback, set) => {
    const n = Math.round(Number(raw))
    const v = Number.isFinite(n) && n >= 0 ? Math.min(9999, n) : fallback
    set(String(v)); patch({ [key]: v })
  }
  const testVoice = () => {
    defaultEngine().speak(SAMPLE, { lang: 'en-US', rate: cfg.ttsRate, voice: cfg.ttsVoice })
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-4">
        <h2 className="text-[0.9375rem] font-semibold">{T('tts')}</h2>
        <p className="mt-1 text-[0.75rem] text-muted-foreground">{T('ttsHint')}</p>
        {!hasVoice && (
          <p className="mt-3 rounded-[10px] bg-destructive/10 px-3 py-2 text-[0.75rem] leading-relaxed text-destructive">
            <b className="font-medium">{T('noVoice')}.</b> {T('noVoiceSub')}
          </p>)}
        <div className="mt-3 space-y-3">
          <div>
            <Label className="mb-1 block text-[0.75rem] text-muted-foreground">{T('voice')}</Label>
            <Select value={cfg.ttsVoice || 'auto'} onValueChange={v => patch({ ttsVoice: v == 'auto' ? '' : v })}>
              <SelectTrigger size="sm" aria-label={T('voice')} className="h-9 w-full text-[0.8125rem]"><SelectValue /></SelectTrigger>
              <SelectContent position="popper">
                <SelectItem value="auto">{best ? `${T('voice')}: ${best.name}` : T('voice')}</SelectItem>
                {english.map(v => <SelectItem key={v.voiceURI || v.name} value={v.voiceURI || v.name}>{v.name} ({String(v.lang).replace('_', '-')})</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <Label htmlFor="fc-rate" className="mb-1 block text-[0.75rem] text-muted-foreground">{T('rate')}</Label>
              <Input id="fc-rate" inputMode="decimal" value={rate} onChange={e => setRate(e.target.value)} onBlur={saveRate}
                className="h-9 w-24 text-center text-[0.8125rem] tabular-nums" />
            </div>
            <Button size="sm" variant="outline" onClick={testVoice} className="h-9 px-3">🔊 {T('testVoice')}</Button>
          </div>
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[0.8125rem] font-medium">{T('ttsAuto')}</p>
            </div>
            <Switch checked={cfg.ttsAuto !== false} onCheckedChange={v => patch({ ttsAuto: !!v })} aria-label={T('ttsAuto')} />
          </div>
        </div>
      </Card>

      <Card className="p-4">
        <h2 className="text-[0.9375rem] font-semibold">{T('settings')}</h2>
        <div className="mt-3 space-y-3">
          <div className="flex items-center gap-3">
            <Label htmlFor="fc-new" className="min-w-0 flex-1 text-[0.8125rem]">{T('newCards')}</Label>
            <Input id="fc-new" inputMode="numeric" value={newCap} onChange={e => setNewCap(e.target.value)}
              onBlur={() => saveCap('newPerDay', newCap, cfg.newPerDay, setNewCap)}
              className="h-9 w-20 text-center text-[0.8125rem] tabular-nums" />
          </div>
          <div className="flex items-center gap-3">
            <Label htmlFor="fc-rev" className="min-w-0 flex-1 text-[0.8125rem]">{T('reviewCards')}</Label>
            <Input id="fc-rev" inputMode="numeric" value={revCap} onChange={e => setRevCap(e.target.value)}
              onBlur={() => saveCap('revPerDay', revCap, cfg.revPerDay, setRevCap)}
              className="h-9 w-20 text-center text-[0.8125rem] tabular-nums" />
          </div>
          <p className="text-[0.75rem] leading-relaxed text-muted-foreground">
            {T('newCards')}: {nf(cfg.newPerDay)} · {T('reviewCards')}: {nf(cfg.revPerDay)}
          </p>
        </div>
      </Card>

      <Card className="p-4 lg:col-span-2">
        <h2 className="text-[0.9375rem] font-semibold">{T('deckLimits')}</h2>
        <p className="mt-1 text-[0.75rem] text-muted-foreground">{T('deckLimitsHint')}</p>
        <div className="mt-3 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2 text-[0.75rem] text-muted-foreground">
            <span className="min-w-0 flex-1" />
            <span className="w-20 text-center">{T('newCards')}</span>
            <span className="w-20 text-center">{T('reviewCards')}</span>
          </div>
          {fc.decks.slice().sort((a, b) => compareDeckNames(a.name, b.name) || a.id - b.id).map(d => (
            <DeckCaps key={d.id} d={d} lang={lang} T={T}
              onSave={(id, caps) => upFc(f => setDeckCaps(f, id, caps))} />
          ))}
        </div>
      </Card>
    </div>
  )
}
