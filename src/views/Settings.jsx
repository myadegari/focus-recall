// Everything the app can be told: its look, its files, its keys.
// One row per choice, grouped by what the choice is about.
import { useEffect, useState } from 'react'
import { useApp, today, INT, uid } from '../store'
import { stripHtml } from '../lib/features'
import { Button, Card, PageHeader, Chip, cn, Switch } from '../ui'
import { KeyboardIcon } from '../components/icons/keyboard'
import { SunIcon } from '../components/icons/sun'
import { MoonIcon } from '../components/icons/moon'
import { BellIcon } from '../components/icons/bell'
import { BellOffIcon } from '../components/icons/bell-off'
import { DownloadIcon } from '../components/icons/download'
import { UploadIcon } from '../components/icons/upload'
import { LanguagesIcon } from '../components/icons/languages'

const Row = ({ children, className }) => <div className={cn('flex min-h-14 items-center gap-3 px-4 py-3', className)}>{children}</div>
const Title = ({ children, sub }) => (
  <span className="min-w-0 flex-1">
    <span className="block text-[0.9375rem] font-medium leading-snug">{children}</span>
    {sub && <span className="mt-0.5 block text-[0.75rem] leading-relaxed text-muted-foreground">{sub}</span>}
  </span>)

export default function Settings({ onShortcuts }) {
  const { S, up, tr, nf, exportData, importData, restoreBackup, syncNow } = useApp()
  const [msg, setMsg] = useState(''), [quickOn, setQuickOn] = useState(null)
  const refreshQuick = () => window.api?.quickCaptureInfo?.().then(r => setQuickOn(!!r?.on)).catch(() => {})
  useEffect(() => { refreshQuick(); const id = setInterval(refreshQuick, 30000); return () => clearInterval(id) }, [])
  const toggleQuick = async () => { const next = !S.cfg.quick
    cfg('quick', next)
    const r = await window.api?.setQuickCapture?.(next)
    setQuickOn(r?.ok ? next : !!S.cfg.quick)
    if (!r?.ok) setMsg(tr('qcFail')) }
  const cfg = (k, v) => up(s => { s.cfg[k] = v })
  const dark = S.cfg.theme == 'dark', sound = !!S.cfg.sound, ts = S.cfg.textSize || 'normal'
  const importAnki = async () => {
    let raw = ''
    try { raw = window.api?.openJson ? await window.api.openJson() : await new Promise(res => {
      const i = document.createElement('input'); i.type = 'file'; i.accept = '.txt,.tsv,text/plain,text/tab-separated-values'
      i.onchange = () => { const f = i.files?.[0]; if (!f) return res(''); f.text().then(t => res(t), () => res('')) }
      i.oncancel = () => res(''); i.click() }) } catch { raw = '' }
    if (!raw) return
    const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean)
    const cards = lines.map(l => {
      const parts = l.split('\t')
      return { front: stripHtml(parts[0] || ''), back: stripHtml(parts.slice(1).join(' ').split('#')[0] || '') }
    }).filter(c => c.front)
    if (!cards.length) return
    up(s => { for (const c of cards) s.items.push({ id: uid(), title: c.front, note: c.back || undefined, date: today(), done: INT.map(() => false), src: 'anki' }) })
    syncNow(); setMsg(`${tr('ankiDone')}: ${nf(cards.length)}`)
    toast?.toast?.({ title: tr('ankiDone'), description: nf(cards.length) })
  }
  const doRestore = async () => { if (await restoreBackup()) setMsg(tr('bakDone')) }
  const group = 'mb-2 px-1 text-[0.6875rem] font-semibold tracking-[.07em] text-muted-foreground/80'
  return (
    <div className="mx-auto max-w-[46rem]">
      <PageHeader title={tr('settings')} sub={tr('settingsSub')} />
      <div className="space-y-6">
        <section>
          <p className={group}>{tr('grpText')}</p>
          <Card className="divide-y divide-border/60"><Row>
            <Title>{tr('textSize')}</Title>
            <span className="flex shrink-0 gap-1.5">
              {[['normal', 'tsNormal'], ['large', 'tsLarge'], ['xl', 'tsXl']].map(([v, k]) => <Chip key={v} active={ts == v} onClick={() => cfg('textSize', v)}>{tr(k)}</Chip>)}
            </span>
          </Row></Card>
        </section>
        <section>
          <p className={group}>{tr('grpAppearance')}</p>
          <Card className="divide-y divide-border/60">
            <Row>
              <Title>{tr('theme')}</Title>
              <span className="text-[0.8125rem] text-muted-foreground">{tr(dark ? 'dark' : 'light')}</span>
              <Button variant="ghost" size="icon-sm" title={tr('theme')} aria-label={tr('theme')} className="text-muted-foreground hover:text-foreground"
                onClick={() => cfg('theme', dark ? 'light' : 'dark')}>{dark ? <SunIcon className="size-[19px]" /> : <MoonIcon className="size-[19px]" />}</Button>
            </Row>
            <Row>
              <Title>{tr('lang')}</Title>
              <span className="text-[0.8125rem] text-muted-foreground">{S.cfg.lang == 'fa' ? tr('fa') : tr('en')}</span>
              <Button variant="ghost" size="icon-sm" title={tr('lang')} aria-label={tr('lang')} className="text-muted-foreground hover:text-foreground"
                onClick={() => cfg('lang', S.cfg.lang == 'fa' ? 'en' : 'fa')}><LanguagesIcon className="size-[19px]" /></Button>
            </Row>
            <Row>
              <Title>{tr('sound')}</Title>
              <span className="text-[0.8125rem] text-muted-foreground">{tr(sound ? 'on' : 'off')}</span>
              <Button variant="ghost" size="icon-sm" title={tr('sound')} aria-label={tr('sound')} aria-pressed={sound}
                className={cn('text-muted-foreground hover:text-foreground', sound && 'text-foreground')} onClick={() => cfg('sound', !sound)}>
                {sound ? <BellIcon className="size-[19px]" /> : <BellOffIcon className="size-[19px]" />}</Button>
            </Row>
          </Card>
        </section>
        <section>
          <p className={group}>{tr('grpStartup')}</p>
          <Card className="divide-y divide-border/60">
            <Row><Title>{tr('startAtLogin')}</Title><Switch checked={!!S.cfg.autostart} onCheckedChange={v => cfg('autostart', v)} aria-label={tr('startAtLogin')} /></Row>
            <Row>
              <Title sub={`${tr('qcKey')} · ${tr('cronCapture')}`}>{tr('quickCapture')}</Title>
              <span className="text-[0.8125rem] text-muted-foreground">{tr(quickOn == null ? (S.cfg.quick ? 'qcOn' : 'qcOff') : (quickOn ? 'qcOn' : 'qcOff'))}</span>
              <Button variant="ghost" size="icon-sm" title={tr('qcKey')} aria-label={tr('qcKey')} aria-pressed={!!S.cfg.quick}
                className="text-muted-foreground hover:text-foreground" onClick={toggleQuick}><KeyboardIcon className="size-[19px]" /></Button>
            </Row>
          </Card>
        </section>
        <section>
          <p className={group}>{tr('grpData')}</p>
          <Card className="divide-y divide-border/60">
            <Row>
              <Title>{tr('exportJson')}</Title>
              <Button variant="ghost" size="icon-sm" title={tr('exportJson')} aria-label={tr('exportJson')} className="text-muted-foreground hover:text-foreground" onClick={exportData}><DownloadIcon className="size-[19px]" /></Button>
            </Row>
            <Row>
              <Title>{tr('importJson')}</Title>
              <Button variant="ghost" size="icon-sm" title={tr('importJson')} aria-label={tr('importJson')} className="text-muted-foreground hover:text-foreground" onClick={importData}><UploadIcon className="size-[19px]" /></Button>
            </Row>
            <Row>
              <Title sub={`${tr('lastBackup')}: ${S.cfg.backupAt || tr('never')}`}>{tr('grpBackup')}</Title>
              <Button size="sm" variant="outline" className="shrink-0" onClick={doRestore}>{tr('restoreBackup')}</Button>
            </Row>
            <Row>
              <Title sub={tr('ankiHint')}>{tr('anki')}</Title>
              <Button size="sm" variant="outline" className="shrink-0" onClick={importAnki}>{tr('importJson')}</Button>
            </Row>
            {!!msg && <p className="px-4 py-3 text-[0.8125rem] text-success">{msg}</p>}
          </Card>
        </section>
        <section>
          <p className={group}>{tr('grpHelp')}</p>
          <Card>
            <Button variant="ghost" onClick={onShortcuts} className="h-auto w-full justify-between rounded-[16px] px-4 py-3 text-start font-normal hover:bg-accent/50">
              <Title>{tr('shortcuts')}</Title>
              <span className="shrink-0 text-muted-foreground"><KeyboardIcon className="size-[19px]" /></span>
            </Button>
          </Card>
        </section>
      </div>
    </div>
  )
}
