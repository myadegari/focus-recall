import { useEffect, useState } from 'react'
import { useApp } from '../store'
import { Card, Button, Input, Label, Switch } from '../ui'
import { isStandalone, isTauri, useInstallPrompt } from '../lib/pwa'
import { reminderConfig, validReminderTime } from '../lib/reminder'

export default function AppSettings() {
  const { S, up, tr, notify } = useApp()
  const cfg = reminderConfig(S.cfg.reminder)
  const { canInstall, promptInstall } = useInstallPrompt()
  const desktop = isTauri()
  const [standalone, setStandalone] = useState(() => isStandalone())
  const [permission, setPermission] = useState(() => (typeof Notification != 'undefined' ? Notification.permission : 'unsupported'))

  useEffect(() => {
    if (typeof Notification == 'undefined') return
    setPermission(Notification.permission)
  }, [cfg.enabled])

  const setCfg = patch => up(s => { s.cfg.reminder = { ...reminderConfig(s.cfg.reminder), ...patch } })
  const askPermission = async () => {
    if (typeof Notification == 'undefined') return 'unsupported'
    try {
      const result = await Notification.requestPermission()
      setPermission(result)
      return result
    } catch {
      return 'denied'
    }
  }
  const testReminder = async () => {
    if (typeof Notification != 'undefined' && Notification.permission !== 'granted') await askPermission()
    const title = tr('reminderTitle')
    const body = tr('reminderBody')
    if (typeof Notification != 'undefined' && Notification.permission === 'granted') {
      try { new Notification(title, { body, icon: './icon-192.png' }); return } catch { /* fall through to the toast */ }
    }
    notify(title, body)
  }
  const toggleReminder = async value => {
    setCfg({ enabled: !!value })
    if (value && typeof Notification != 'undefined' && Notification.permission === 'default') await askPermission()
  }
  const install = async () => {
    const accepted = await promptInstall()
    if (accepted) { setStandalone(isStandalone()); notify(tr('installDone'), '') }
  }

  const permissionText = permission === 'granted' ? tr('reminderGranted')
    : permission === 'denied' ? tr('reminderDenied')
      : permission === 'unsupported' ? tr('reminderUnsupported') : tr('reminderDefault')

  return (
    <section>
      <p className="mb-2 px-1 text-[0.6875rem] font-semibold tracking-[.07em] text-muted-foreground/80">{tr('grpApp')}</p>
      <Card className="divide-y divide-border/60">
        {!desktop && (
          <div className="flex min-h-14 items-center gap-3 px-4 py-3">
            <span className="min-w-0 flex-1">
              <span className="block text-[0.9375rem] font-medium leading-snug">{tr('installApp')}</span>
              <span className="mt-0.5 block text-[0.75rem] leading-relaxed text-muted-foreground">
                {standalone ? tr('installedApp') : canInstall ? tr('installHint') : tr('installUnavailable')}
              </span>
            </span>
            {!standalone && canInstall && <Button size="sm" variant="outline" className="shrink-0" onClick={install}>{tr('installApp')}</Button>}
          </div>
        )}
        <div className="flex min-h-14 items-center gap-3 px-4 py-3">
          <span className="min-w-0 flex-1">
            <span className="block text-[0.9375rem] font-medium leading-snug">{tr('reminderEnable')}</span>
            <span className="mt-0.5 block text-[0.75rem] leading-relaxed text-muted-foreground">{tr('reminderHint')}</span>
          </span>
          <Switch checked={!!cfg.enabled} onCheckedChange={toggleReminder} aria-label={tr('reminderEnable')} />
        </div>
        <div className="grid gap-4 px-4 py-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="reminder-time">{tr('reminderTime')}</Label>
            <Input id="reminder-time" type="time" value={cfg.time} aria-label={tr('reminderTime')}
              onChange={event => { if (validReminderTime(event.target.value)) setCfg({ time: event.target.value }) }}
              className="mt-1.5 h-10 w-full" />
          </div>
          <div>
            <Label>{tr('reminderPermission')}</Label>
            <p className="mt-2 text-[0.75rem] leading-relaxed text-muted-foreground">{permissionText}</p>
            {typeof Notification != 'undefined' && permission !== 'granted' && permission !== 'denied' && (
              <Button size="sm" variant="outline" className="mt-2" onClick={askPermission}>{tr('reminderAllow')}</Button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <Button size="sm" variant="outline" onClick={testReminder} disabled={permission === 'unsupported'}>{tr('reminderTest')}</Button>
            <span className="text-[0.75rem] text-muted-foreground">{tr('deviceOnly')}</span>
          </div>
        </div>
      </Card>
    </section>
  )
}
