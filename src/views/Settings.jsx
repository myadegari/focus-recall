// Everything the app can be told: its look, its files, its keys.
// One row per choice, grouped by what the choice is about.
import { useEffect, useState } from 'react'
import { useApp, today, INT, uid } from '../store'
import { stripHtml } from '../lib/features'
import { Button, Card, PageHeader, Chip, cn, Switch } from '../ui'
import { KeyboardIcon } from '../components/icons/keyboard'
import { DownloadIcon } from '../components/icons/download'
import { UploadIcon } from '../components/icons/upload'
import { APP_VERSION, canUpdate } from '../lib/updater'

const Row = ({ children, className }) => <div className={cn('flex min-h-14 items-center gap-3 px-4 py-3', className)}>{children}</div>
const Title = ({ children, sub }) => (
  <span className="min-w-0 flex-1">
    <span className="block text-[0.9375rem] font-medium leading-snug">{children}</span>
    {sub && <span className="mt-0.5 block text-[0.75rem] leading-relaxed text-muted-foreground">{sub}</span>}
  </span>)

export default function Settings({ onShortcuts, onCheckUpdate }) {
  const { S, up, tr, nf, fd, exportData, importData, restoreBackup, syncNow } = useApp()
  const [msg, setMsg] = useState(''), [quickOn, setQuickOn] = useState(null)
  const [checking, setChecking] = useState(false), [upMsg, setUpMsg] = useState('')
  const checkUpdates = async () => {
    setChecking(true); setUpMsg('')
    const r = await onCheckUpdate?.({ manual: true })
    setChecking(false)
    if (r == 'latest') setUpMsg(tr('updLatest'))
    else if (r == 'error') setUpMsg(tr('updOffline'))
    else if (r == 'off') setUpMsg(tr('updDesktop'))
  }
  const refreshQuick = () => window.api?.quickCaptureInfo?.().then(r => setQuickOn(!!r?.on)).catch(() => {})
  useEffect(() => { refreshQuick(); const id = setInterval(refreshQuick, 30000); return () => clearInterval(id) }, [])
  const toggleQuick = async next => {
    cfg('quick', next)
    const r = await window.api?.setQuickCapture?.(next)
    setQuickOn(r?.ok ? next : !!S.cfg.quick)
    if (!r?.ok) setMsg(tr('qcFail')) }
  const cfg = (k, v) => up(s => { s.cfg[k] = v })
  const dark = S.cfg.theme == 'dark', sound = !!S.cfg.sound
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
          <p className={group}>{tr('grpAppearance')}</p>
          <Card className="divide-y divide-border/60">
            <Row>
              <Title>{tr('theme')}</Title>
              <span className="flex shrink-0 gap-1.5" role="group" aria-label={tr('theme')} title={tr('theme')}>
                <Chip active={!dark} onClick={() => cfg('theme', 'light')} aria-label={tr('light')}>{tr('light')}</Chip>
                <Chip active={dark} onClick={() => cfg('theme', 'dark')} aria-label={tr('dark')}>{tr('dark')}</Chip>
              </span>
            </Row>
            <Row>
              <Title>{tr('lang')}</Title>
              <span className="flex shrink-0 gap-1.5" role="group" aria-label={tr('lang')}>
                <Chip active={S.cfg.lang == 'fa'} onClick={() => cfg('lang', 'fa')} title={tr('lang')}>{tr('fa')}</Chip>
                <Chip active={S.cfg.lang == 'en'} onClick={() => cfg('lang', 'en')} title={tr('lang')}>{tr('en')}</Chip>
              </span>
            </Row>
            <Row>
              <Title>{tr('sound')}</Title>
              <Switch checked={sound} onCheckedChange={v => cfg('sound', v)} aria-label={tr('sound')} />
            </Row>
          </Card>
        </section>
        <section>
          <p className={group}>{tr('grpStartup')}</p>
          <Card className="divide-y divide-border/60">
            <Row><Title>{tr('startAtLogin')}</Title><Switch checked={!!S.cfg.autostart} onCheckedChange={v => cfg('autostart', v)} aria-label={tr('startAtLogin')} /></Row>
            <Row>
              <Title sub={`${tr('qcKey')} · ${tr('cronCapture')}`}>{tr('quickCapture')}</Title>
              <Switch checked={quickOn == null ? !!S.cfg.quick : quickOn} onCheckedChange={toggleQuick} aria-label={tr('quickCapture')} />
            </Row>
          </Card>
        </section>
        <section>
          <p className={group}>{tr('grpData')}</p>
          <Card className="divide-y divide-border/60">
            <Row>
              <Title>{tr('exportJson')}</Title>
              <Button size="sm" variant="outline" className="shrink-0" onClick={exportData}><DownloadIcon className="size-4" />{tr('exportJson')}</Button>
            </Row>
            <Row>
              <Title>{tr('importJson')}</Title>
              <Button size="sm" variant="outline" className="shrink-0" onClick={importData}><UploadIcon className="size-4" />{tr('importJson')}</Button>
            </Row>
            <Row>
              <Title sub={`${tr('lastBackup')}: ${S.cfg.backupAt ? fd(S.cfg.backupAt) : tr('never')}`}>{tr('grpBackup')}</Title>
              <Button size="sm" variant="outline" className="shrink-0" onClick={doRestore}>{tr('restoreBackup')}</Button>
            </Row>
            <Row>
              <Title sub={tr('ankiHint')}>{tr('anki')}</Title>
              <Button size="sm" variant="outline" className="shrink-0" onClick={importAnki}>{tr('ankiImport')}</Button>
            </Row>
            {!!msg && <p className="px-4 py-3 text-[0.8125rem] text-success">{msg}</p>}
          </Card>
        </section>
        <section>
          <p className={group}>{tr('grpHelp')}</p>
          <Card className="divide-y divide-border/60">
            <Row>
              <Title sub={canUpdate ? tr('updSub') : tr('updDesktop')}>{tr('updVersion')} {APP_VERSION}</Title>
              <Button size="sm" variant="outline" className="shrink-0" disabled={checking || !canUpdate} onClick={checkUpdates}>
                {checking ? tr('updChecking') : tr('updCheck')}
              </Button>
            </Row>
            {!!upMsg && <p className="px-4 py-3 text-[0.8125rem] text-muted-foreground">{upMsg}</p>}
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
