import { useRef, useState } from 'react'
import { useApp } from '../../store'
import { Card, Button, Input, Label, Switch } from '../../ui'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select'
import {
  POKKA_VOICES, asrReady, speechClientAvailable, speechConfig, synthesizeSpeech, ttsReady,
} from '../speech'

function PathRow({ id, label, value, placeholder, onChange, browseKind, browseLabel, children }) {
  const pick = async () => {
    const picked = await window.api?.speech?.pick(browseKind)
    if (picked) onChange(picked)
  }
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <div className="mt-1.5 flex flex-wrap gap-2">
        <Input id={id} value={value || ''} onChange={event => onChange(event.target.value)}
          placeholder={placeholder} className="h-9 min-w-0 flex-1" />
        {browseKind && <Button type="button" size="sm" variant="outline" onClick={pick}>{browseLabel}</Button>}
        {children}
      </div>
    </div>
  )
}

export default function AudioSettings() {
  const { S, up, tr } = useApp()
  const cfg = speechConfig(S.cfg.speech)
  const audioRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')

  const update = patch => up(state => { state.cfg.speech = { ...speechConfig(state.cfg.speech), ...patch } })

  const importGz = async kind => {
    if (busy || !speechClientAvailable()) return
    setBusy(true); setError(''); setNote('')
    try {
      const picked = await window.api.speech.pick(kind)
      if (!picked) return
      const result = await window.api.speech.importGz(picked)
      if (!result?.ok) { setError(result?.error || tr('modelImportFailed')); return }
      update(kind === 'vad' ? { asrVad: result.path } : { asrModel: result.path })
      setNote(`${tr('modelImported')}: ${result.path}`)
    } catch (e) { setError(e?.message || tr('modelImportFailed')) }
    finally { setBusy(false) }
  }

  const testVoice = async () => {
    if (busy || !speechClientAvailable()) return
    setBusy(true); setError(''); setNote('')
    try {
      const speech = await synthesizeSpeech(tr('voiceTestText'), cfg)
      const audio = audioRef.current || new Audio()
      audioRef.current = audio
      audio.src = speech.url
      audio.onended = () => URL.revokeObjectURL(speech.url)
      await audio.play()
      setNote(tr('speechTestDone'))
    } catch (e) { setError(e?.message || tr('aiFailed')) }
    finally { setBusy(false) }
  }

  const invalid = !speechClientAvailable()

  return (
    <section>
      <p className="mb-2 px-1 text-[0.6875rem] font-semibold tracking-[.07em] text-muted-foreground/80">{tr('grpSpeech')}</p>
      <Card className="divide-y divide-border/60">
        <div className="px-4 py-3">
          <p className="text-[0.8125rem] leading-relaxed text-muted-foreground">{tr('grpSpeechSub')}</p>
          {invalid && <p role="alert" className="mt-2 text-[0.75rem] text-destructive">{tr('speechDesktopOnly')}</p>}
        </div>

        <div className="grid gap-4 px-4 py-4">
          <div className="flex items-center gap-3">
            <span className="min-w-0 flex-1">
              <span className="block text-[0.9375rem] font-medium leading-snug">{tr('asrEnable')}</span>
              <span className="mt-0.5 block text-[0.75rem] text-muted-foreground">{asrReady(cfg) ? tr('asrReady') : tr('asrMissing')}</span>
            </span>
            <Switch checked={!!cfg.asrEnabled} onCheckedChange={value => update({ asrEnabled: !!value })}
              aria-label={tr('asrEnable')} />
          </div>
          <PathRow id="asr-helper" label={tr('asrHelper')} value={cfg.asrHelper}
            onChange={value => update({ asrHelper: value })} browseKind="helper" browseLabel={tr('browse')} />
          <PathRow id="asr-model" label={tr('asrModel')} value={cfg.asrModel}
            onChange={value => update({ asrModel: value })} browseKind="model" browseLabel={tr('browse')}>
            <Button type="button" size="sm" variant="outline" disabled={busy || invalid} onClick={() => importGz('model')}>{tr('importGz')}</Button>
          </PathRow>
          <PathRow id="asr-vad" label={tr('asrVad')} value={cfg.asrVad}
            onChange={value => update({ asrVad: value })} browseKind="vad" browseLabel={tr('browse')}>
            <Button type="button" size="sm" variant="outline" disabled={busy || invalid} onClick={() => importGz('vad')}>{tr('importGz')}</Button>
          </PathRow>
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <Label htmlFor="asr-lang">{tr('asrLang')}</Label>
              <Select value={cfg.asrLang} onValueChange={value => update({ asrLang: value })}>
                <SelectTrigger id="asr-lang" aria-label={tr('asrLang')} className="mt-1.5 h-10 w-full"><SelectValue /></SelectTrigger>
                <SelectContent position="popper">
                  <SelectItem value="en">{tr('english')}</SelectItem>
                  <SelectItem value="fa">{tr('persian')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <div className="grid gap-4 px-4 py-4">
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <Label htmlFor="tts-engine">{tr('ttsEngine')}</Label>
              <Select value={cfg.ttsEngine} onValueChange={value => update({ ttsEngine: value })}>
                <SelectTrigger id="tts-engine" aria-label={tr('ttsEngine')} className="mt-1.5 h-10 w-full"><SelectValue /></SelectTrigger>
                <SelectContent position="popper">
                  <SelectItem value="browser">{tr('ttsBrowser')}</SelectItem>
                  <SelectItem value="pokka">{tr('ttsPokka')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="pokka-voice">{tr('pokkaVoice')}</Label>
              <Select value={cfg.pokkaVoice} onValueChange={value => update({ pokkaVoice: value })}>
                <SelectTrigger id="pokka-voice" aria-label={tr('pokkaVoice')} className="mt-1.5 h-10 w-full"><SelectValue /></SelectTrigger>
                <SelectContent position="popper">
                  {POKKA_VOICES.map(voice => <SelectItem key={voice.id} value={voice.id}>{voice.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          {cfg.ttsEngine === 'pokka' && (
            <>
              <PathRow id="pokka-helper" label={tr('pokkaHelper')} value={cfg.pokkaHelper}
                onChange={value => update({ pokkaHelper: value })} browseKind="helper" browseLabel={tr('browse')} />
              <PathRow id="pokka-bundle" label={tr('pokkaBundle')} value={cfg.pokkaBundle}
                onChange={value => update({ pokkaBundle: value })} browseKind="bundle" browseLabel={tr('browse')} />
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <Label htmlFor="pokka-backend">{tr('pokkaBackend')}</Label>
                  <Select value={cfg.pokkaBackend} onValueChange={value => update({ pokkaBackend: value })}>
                    <SelectTrigger id="pokka-backend" aria-label={tr('pokkaBackend')} className="mt-1.5 h-10 w-full"><SelectValue /></SelectTrigger>
                    <SelectContent position="popper">
                      <SelectItem value="cpu">CPU</SelectItem>
                      <SelectItem value="gpu">GPU (wgpu)</SelectItem>
                      <SelectItem value="metal">Metal</SelectItem>
                      <SelectItem value="wgpu">wgpu</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-end gap-3 pb-2">
                  <Switch checked={!!cfg.pokkaQ8Flow} onCheckedChange={value => update({ pokkaQ8Flow: !!value })}
                    aria-label={tr('pokkaQ8Flow')} />
                  <span className="text-[0.8125rem] leading-snug">{tr('pokkaQ8Flow')}</span>
                </div>
              </div>
              <p className="text-[0.75rem] leading-relaxed text-muted-foreground">
                {ttsReady(cfg) ? tr('pokkaReady') : tr('pokkaMissing')}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button type="button" size="sm" variant="outline" disabled={busy || !ttsReady(cfg)} onClick={testVoice}>{tr('testVoice')}</Button>
                <span className="text-[0.75rem] text-muted-foreground">{tr('deviceOnly')}</span>
              </div>
            </>
          )}
        </div>

        {(error || note) && (
          <div className="px-4 py-3">
            {error && <p role="alert" className="text-[0.75rem] text-destructive">{error}</p>}
            {note && <p className="text-[0.75rem] leading-relaxed text-muted-foreground">{note}</p>}
          </div>
        )}
      </Card>
    </section>
  )
}
