import { useEffect, useState } from 'react'
import { useApp, today, INT, uid } from '../store'
import { stripHtml } from '../lib/features'
import { Button, Card, PageHeader, cn, Switch } from '../ui'
import { KeyboardIcon } from '../components/icons/keyboard'
import { SunIcon } from '../components/icons/sun'
import { MoonIcon } from '../components/icons/moon'
import { BellIcon } from '../components/icons/bell'
import { BellOffIcon } from '../components/icons/bell-off'
import { DownloadIcon } from '../components/icons/download'
import { UploadIcon } from '../components/icons/upload'
import { LanguagesIcon } from '../components/icons/languages'
import * as ToastMod from '../components/ui/toast'

export default function Settings({ onShortcuts }) {
  const { S, up, tr, nf, exportData, importData, restoreBackup, syncNow } = useApp()
  const toast = ToastMod.useOptionalToast?.()
  const [msg, setMsg] = useState('')
  const [nextRun, setNextRun] = useState('')
  const [quickOn, setQuickOn] = useState(null)
  const refreshQuick = () => window.api?.quickCaptureInfo?.().then(r => setQuickOn(!!r?.on)).catch(() => {})
  useEffect(() => { refreshQuick(); const id = setInterval(refreshQuick, 30000); return () => clearInterval(id) }, [])
  const toggleQuick = async () => { const next = !S.cfg.quick
    cfg('quick', next)
    const r = await window.api?.setQuickCapture?.(next)
    setQuickOn(r?.ok ? next : !!S.cfg.quick)
    if (!r?.ok) setMsg(tr('qcFail')) }
  useEffect(() => { let dead = false
    const refresh = () => window.api?.reminderInfo?.().then(r => { if (!dead) setNextRun(r?.exists ? (r.next || '') : '') }).catch(() => {})
    refresh(); const id = setInterval(refresh, 30000); return () => { dead = true; clearInterval(id) } }, [])
  const doTestReminder = async () => { const r = await window.api?.reminderTest?.()
    setMsg(r?.ok ? tr('remindSent') : tr('remindFail'))
    toast?.toast?.({ title: r?.ok ? tr('remindSent') : tr('remindFail'), description: r?.ok ? '' : tr('remindFail') }) }
  const cfg = (k, v) => up(s => { s.cfg[k] = v })
  const dark = S.cfg.theme == 'dark', sound = !!S.cfg.sound
  const row = 'flex min-h-14 items-center gap-3 px-4 py-3'
  const title = 'min-w-0 flex-1 text-[15px] font-medium'
  const value = 'shrink-0 text-[13px] tabular-nums text-muted-foreground'
  const iconBtn = 'shrink-0 text-muted-foreground hover:text-foreground'
  const group = 'mb-2 px-1 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground'
  const card = 'divide-y divide-border/70 overflow-hidden'
  const ts = S.cfg.textSize || 'normal'
  const setTs = v => cfg('textSize', v)
  const tsBtn = v => (
    <button type="button" aria-pressed={ts == v} onClick={() => setTs(v)}
      className={cn('cursor-pointer rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors',
        ts == v ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:bg-accent')}>{tr(v == 'normal' ? 'tsNormal' : v == 'large' ? 'tsLarge' : 'tsXl')}</button>
  )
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
      const front = stripHtml(parts[0] || '')
      const back = stripHtml(parts.slice(1).join(' ').split('#')[0] || '')
      return { front, back }
    }).filter(c => c.front)
    if (!cards.length) return
    up(s => { for (const c of cards) s.items.push({ id: uid(), title: c.front, note: c.back || undefined, date: today(), done: INT.map(() => false), src: 'anki' }) })
    syncNow(); setMsg(`${tr('ankiDone')}: ${nf(cards.length)}`)
    toast?.toast?.({ title: tr('ankiDone'), description: nf(cards.length) })
  }
  const doRestore = async () => { if (await restoreBackup()) setMsg(tr('bakDone')) }
  const times = ['', '07:00', '09:00', '12:00', '18:00', '21:00']
  return (
    <div>
      <PageHeader title={tr('settings')} sub={tr('settingsSub')} />

      <p className={group}>{tr('grpText')}</p>
      <Card className={card}><div className={row}>
        <span className={title}>{tr('textSize')}</span>
        <span className="flex shrink-0 gap-1.5">{tsBtn('normal')}{tsBtn('large')}{tsBtn('xl')}</span>
      </div></Card>

      <p className={cn(group, 'mt-6')}>{tr('grpAppearance')}</p>
      <Card className={card}>
        <div className={row}>
          <span className={title}>{tr('theme')}</span><span className={value}>{tr(dark ? 'dark' : 'light')}</span>
          <Button variant="ghost" size="icon-sm" title={tr('theme')} aria-label={tr('theme')} className={iconBtn}
            onClick={() => cfg('theme', dark ? 'light' : 'dark')}>
            {dark ? <SunIcon className="size-[19px]" /> : <MoonIcon className="size-[19px]" />}
          </Button>
        </div>
        <div className={row}>
          <span className={title}>{tr('lang')}</span><span className={value}>{S.cfg.lang == 'fa' ? tr('fa') : tr('en')}</span>
          <Button variant="ghost" size="icon-sm" title={tr('lang')} aria-label={tr('lang')} className={iconBtn}
            onClick={() => cfg('lang', S.cfg.lang == 'fa' ? 'en' : 'fa')}>
            <LanguagesIcon className="size-[19px]" />
          </Button>
        </div>
        <div className={row}>
          <span className={title}>{tr('sound')}</span><span className={value}>{tr(sound ? 'on' : 'off')}</span>
          <Button variant="ghost" size="icon-sm" title={tr('sound')} aria-label={tr('sound')} aria-pressed={sound}
            className={cn(iconBtn, sound && 'text-foreground')} onClick={() => cfg('sound', !sound)}>
            {sound ? <BellIcon className="size-[19px]" /> : <BellOffIcon className="size-[19px]" />}
          </Button>
        </div>
      </Card>

      <p className={cn(group, 'mt-6')}>{tr('grpReminders')}</p>
      <Card className={card}>
        <div className={row}>
          <span className={title}>{tr('reminder')}</span>
          <span className="flex shrink-0 items-center gap-2">
            <span className={value}>{S.cfg.remindAt || tr('remindOff')}</span>
            <select aria-label={tr('remindAt')} value={S.cfg.remindAt || ''} onChange={e => cfg('remindAt', e.target.value)}
              className="h-9 rounded-xl border border-border/70 bg-input px-2 text-[13px] outline-none">
              {times.map(t => <option key={t || 'off'} value={t}>{t || tr('remindOff')}</option>)}
            </select>
          </span>
        </div>
        <div className={row}>
          <span className="min-w-0 flex-1">
            <span className={title}>{tr('remindNext')}</span>
            <span className="block text-[12px] leading-relaxed text-muted-foreground">{tr('remindTask')}</span>
          </span>
          <span className={value}>{nextRun || S.cfg.remindAt || tr('remindOff')}</span>
          <Button size="sm" variant="outline" className="shrink-0" onClick={doTestReminder}>{tr('remindTest')}</Button>
        </div>
        <div className={row}>
          <span className={title}>{tr('startAtLogin')}</span>
          <Switch checked={!!S.cfg.autostart} onCheckedChange={v => cfg('autostart', v)} aria-label={tr('startAtLogin')} />
        </div>
        <div className={row}>
          <span className={title}>{tr('quickCapture')}</span>
          <span className={value}>{tr(quickOn == null ? (S.cfg.quick ? 'qcOn' : 'qcOff') : (quickOn ? 'qcOn' : 'qcOff'))}</span>
          <Button variant="ghost" size="icon-sm" title={tr('qcKey')} aria-label={tr('qcKey')} aria-pressed={!!S.cfg.quick} className={iconBtn}
            onClick={toggleQuick}><KeyboardIcon className="size-[19px]" /></Button>
        </div>
        <p className="px-4 pb-3 text-[12px] leading-relaxed text-muted-foreground">{tr('qcKey')} · {tr('cronCapture')}</p>
      </Card>

      <p className={cn(group, 'mt-6')}>{tr('grpData')}</p>
      <Card className={card}>
        <div className={row}>
          <span className={title}>{tr('exportJson')}</span>
          <Button variant="ghost" size="icon-sm" title={tr('exportJson')} aria-label={tr('exportJson')} className={iconBtn} onClick={exportData}>
            <DownloadIcon className="size-[19px]" />
          </Button>
        </div>
        <div className={row}>
          <span className={title}>{tr('importJson')}</span>
          <Button variant="ghost" size="icon-sm" title={tr('importJson')} aria-label={tr('importJson')} className={iconBtn} onClick={importData}>
            <UploadIcon className="size-[19px]" />
          </Button>
        </div>
        <div className={row}>
          <span className={title}>{tr('grpBackup')}</span>
          <span className={value}>{tr('lastBackup')}: {S.cfg.backupAt || tr('never')}</span>
          <Button size="sm" variant="outline" className="shrink-0" onClick={doRestore}>{tr('restoreBackup')}</Button>
        </div>
        <div className={row}>
          <span className="min-w-0 flex-1">
            <span className={title}>{tr('anki')}</span>
            <span className="block text-[12px] leading-relaxed text-muted-foreground">{tr('ankiHint')}</span>
          </span>
          <Button size="sm" variant="outline" className="shrink-0" onClick={importAnki}>{tr('importJson')}</Button>
        </div>
        {!!msg && <p className="px-4 py-3 text-[13px] text-success">{msg}</p>}
      </Card>

      <p className={cn(group, 'mt-6')}>{tr('grpHelp')}</p>
      <Card className={card}>
        <button type="button" onClick={onShortcuts} className={cn(row, 'w-full cursor-pointer text-start transition-colors hover:bg-accent/50')}>
          <span className={title}>{tr('shortcuts')}</span>
          <span className="shrink-0 text-muted-foreground"><KeyboardIcon className="size-[19px]" /></span>
        </button>
      </Card>
    </div>
  )
}
