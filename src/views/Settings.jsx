// Everything the app can be told: its look, its files, its keys.
// One row per choice, grouped by what the choice is about.
import { useEffect, useState } from 'react'
import { useApp, today, uid } from '../store'
import { useOptionalToast } from '../components/ui/toast'
import { stripHtml } from '../lib/features'
import { normCfg, newItemFields, reconcileWithLadder, switchMethodItems, FSRS_PRESETS, reviewLogCount, canOptimize, OPTIMIZE_AT, RETENTION_MIN, RETENTION_MAX } from '../lib/scheduler'
import { optimizerSequences, optimizeFsrs } from '../lib/scheduler/optimizer'
import Modal from '../components/Modal'
import { Button, Card, PageHeader, Chip, cn, Switch, Input, Bar } from '../ui'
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
  const toast = useOptionalToast()
  const [msg, setMsg] = useState(''), [quickOn, setQuickOn] = useState(null)
  const [checking, setChecking] = useState(false), [upMsg, setUpMsg] = useState('')
  const [pendingMethod, setPendingMethod] = useState(null), [methodMsg, setMethodMsg] = useState('')
  const [optBusy, setOptBusy] = useState(false), [optMsg, setOptMsg] = useState('')
  const [bad, setBad] = useState('')
  // Clear old success and error lines when a new action starts.
  const clearMsgs = () => { setMsg(''); setMethodMsg(''); setOptMsg('') }
  const checkUpdates = async () => {
    clearMsgs(); setChecking(true); setUpMsg('')
    const r = await onCheckUpdate?.({ manual: true })
    setChecking(false)
    if (r == 'latest') setUpMsg(tr('updLatest'))
    else if (r == 'error') setUpMsg(tr('updOffline'))
    else if (r == 'off') setUpMsg(tr('updDesktop'))
  }
  const refreshQuick = () => window.api?.quickCaptureInfo?.().then(r => setQuickOn(!!r?.on)).catch(() => {})
  useEffect(() => { refreshQuick(); const id = setInterval(refreshQuick, 30000); return () => clearInterval(id) }, [])
  const toggleQuick = async next => {
    clearMsgs(); cfg('quick', next)
    const r = await window.api?.setQuickCapture?.(next)
    setQuickOn(r?.ok ? next : !!S.cfg.quick)
    if (!r?.ok) setMsg(tr('qcFail')) }
  const cfg = (k, v) => up(s => { s.cfg[k] = v })
  const rc = normCfg(S.cfg), logCount = reviewLogCount(S), canOpt = canOptimize(S)
  const setFsrs = patch => up(s => { s.cfg.fsrs = { ...normCfg(s.cfg).fsrs, ...patch } })
  // Train FSRS-6 weights on the stored review log, then keep them in the settings.
  // A failure leaves the current parameters alone and only reports it.
  const optimizeNow = async () => {
    if (optBusy || !canOpt) return
    clearMsgs()
    const { sequences, cards, reviews } = optimizerSequences(S.reviewLog)
    if (!cards) return setOptMsg(tr('optimizerNeed').replace('{n}', nf(1)).replace('{c}', nf(logCount)))
    const running = p => tr('optRunning').replace('{c}', nf(reviews)).replace('{p}', nf(p))
    setOptBusy(true); setOptMsg(running(0))
    try {
      const weights = await optimizeFsrs(sequences, {
        onProgress: (done, total) => setOptMsg(running(total ? Math.min(100, Math.round(done / total * 100)) : 0)) })
      setFsrs({ weights, optimizedAt: new Date().toISOString() })
      setOptMsg(tr('optDone').replace('{c}', nf(reviews)).replace('{k}', nf(cards)))
    } catch { setOptMsg(tr('optFail')) }
    setOptBusy(false)
  }
  const chooseMethod = m => { if (m == rc.reviewMethod) return; clearMsgs(); setPendingMethod(m) }
  const applyMethod = () => { const m = pendingMethod; if (!m) return
    clearMsgs()
    up(s => {
      const c = normCfg(s.cfg)
      s.items = switchMethodItems(s.items || [], s.reviewLog || [], m, { ...s.cfg, reviewMethod: m })
      s.cfg.reviewMethod = m; s.cfg.fsrs = c.fsrs; s.cfg.ladder = c.ladder
      s.cfg.firstReviewDelayDays = c.firstReviewDelayDays; s.cfg.catchCap = c.catchCap
    })
    syncNow(); setPendingMethod(null); setMethodMsg(tr('methodSwitched')) }
  const dark = S.cfg.theme == 'dark', sound = !!S.cfg.sound
  const importAnki = async () => {
    clearMsgs()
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
    up(s => { const when = today(), fields = newItemFields(when, s.cfg)
      for (const c of cards) s.items.push({ id: uid(), title: c.front, note: c.back || undefined, date: when, src: 'anki', ...fields }) })
    syncNow(); setMsg(`${tr('ankiDone')}: ${nf(cards.length)}`)
    toast?.toast?.({ title: tr('ankiDone'), description: nf(cards.length) })
  }
  const doRestore = async () => { clearMsgs(); if (await restoreBackup()) setMsg(tr('bakDone')) }
  // Review settings are checked before they are saved: a bad value is ignored and the field shows the old one.
  const toEnDigits = s => String(s).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/٫/g, '.').replace(/٬/g, '')
  const saveLadder = (e) => { const nums = e.target.value.split(/[،,\s]+/).map(x => parseInt(toEnDigits(x), 10)).filter(n => Number.isFinite(n) && n > 0)
    const clean = [...new Set(nums)].sort((a, b) => a - b)
    if (clean.length && clean.length <= 12 && clean.every(n => n >= 1 && n <= 3650)) {
      if (clean.join(',') != rc.ladder.join(',')) {
        const items = reconcileWithLadder(S.items, rc.ladder, clean, today())
        // One save for both: the new ladder and the items that depend on it.
        up(s => { s.cfg.ladder = clean; s.items = items })
        syncNow()
      }
      e.target.value = clean.join(', ')
      if (bad == 'ladder') setBad('')
    } else { e.target.value = rc.ladder.join(', '); setBad('ladder') } }
  const saveRetention = (e) => { const n = parseFloat(toEnDigits(e.target.value).replace(',', '.'))
    if (Number.isFinite(n) && n >= RETENTION_MIN && n <= RETENTION_MAX) {
      const v = Math.round(n * 100) / 100
      setFsrs({ requestRetention: v }); e.target.value = nf(v)
      if (bad == 'retention') setBad('')
    } else { e.target.value = nf(rc.fsrs.requestRetention); setBad('retention') } }
  const saveMaxInterval = (e) => { const n = parseInt(toEnDigits(e.target.value), 10)
    if (Number.isFinite(n) && n >= 1 && n <= 3650) { setFsrs({ maximumInterval: n }); e.target.value = nf(n); if (bad == 'maxInterval') setBad('') }
    else { e.target.value = nf(rc.fsrs.maximumInterval); setBad('maxInterval') } }
  const saveFirstDelay = (e) => { const n = parseInt(toEnDigits(e.target.value), 10)
    if (Number.isFinite(n) && n >= 1 && n <= 365) { cfg('firstReviewDelayDays', n); e.target.value = nf(n); if (bad == 'firstDelay') setBad('') }
    else { e.target.value = nf(rc.firstReviewDelayDays); setBad('firstDelay') } }
  const saveCap = (e) => { const n = parseInt(toEnDigits(e.target.value), 10)
    if (Number.isFinite(n) && n >= 1 && n <= 200) { cfg('catchCap', n); syncNow(); e.target.value = nf(n); if (bad == 'catchCap') setBad('') }
    else { e.target.value = nf(rc.catchCap); setBad('catchCap') } }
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
          <p className={group}>{tr('grpReview')}</p>
          <Card className="divide-y divide-border/60">
            <Row>
              <Title sub={tr('reviewMethodHint')}>{tr('reviewMethod')}</Title>
              <span className="flex shrink-0 gap-1.5" role="group" aria-label={tr('reviewMethod')}>
                <Chip active={rc.reviewMethod == 'fsrs'} onClick={() => chooseMethod('fsrs')} title={tr('methodFsrsSub')}>{tr('methodFsrs')}</Chip>
                <Chip active={rc.reviewMethod == 'ladder'} onClick={() => chooseMethod('ladder')} title={tr('methodLadderSub')}>{tr('methodLadder')}</Chip>
              </span>
            </Row>
            <p className="px-4 pb-3 text-[0.75rem] leading-relaxed text-muted-foreground">{tr(rc.reviewMethod == 'fsrs' ? 'methodFsrsSub' : 'methodLadderSub')}</p>
            {rc.reviewMethod == 'fsrs' ? (<>
              <Row>
                <Title sub={tr('intensityHint')}>{tr('intensity')}</Title>
              </Row>
              <div className="grid grid-cols-1 gap-2 px-4 pb-4 sm:grid-cols-3" role="group" aria-label={tr('intensity')}>
                {FSRS_PRESETS.map(p => <button key={p.key} type="button" onClick={() => setFsrs({ requestRetention: p.retention })}
                  aria-pressed={rc.fsrs.requestRetention == p.retention} title={tr(p.sub)}
                  className={cn('rounded-[12px] border px-3 py-2.5 text-start transition-colors', rc.fsrs.requestRetention == p.retention ? 'border-primary bg-primary/10' : 'border-border/70 hover:bg-accent/50')}>
                  <span className="block text-[0.8125rem] font-medium">{tr(p.label)}</span>
                  <span className="mt-0.5 block text-[0.6875rem] leading-relaxed text-muted-foreground">{tr(p.sub)}</span>
                </button>)}
              </div>
              <Row>
                <Title sub={tr('retentionHint')}>{tr('retention')}</Title>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Input key={'ret:' + rc.fsrs.requestRetention} inputMode="decimal" defaultValue={nf(rc.fsrs.requestRetention)} aria-label={tr('retention')}
                    onBlur={saveRetention}
                    className="h-9 w-20 text-center text-[0.8125rem] tabular-nums" />
                  {bad == 'retention' && <span role="status" className="max-w-40 text-end text-[0.6875rem] leading-snug text-destructive">{tr('badField')}</span>}
                </div>
              </Row>
              <Row>
                <Title sub={tr('maxIntervalHint')}>{tr('maxInterval')}</Title>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Input key={'mx:' + rc.fsrs.maximumInterval} inputMode="numeric" defaultValue={nf(rc.fsrs.maximumInterval)} aria-label={tr('maxInterval')}
                    onBlur={saveMaxInterval}
                    className="h-9 w-20 text-center text-[0.8125rem] tabular-nums" />
                  {bad == 'maxInterval' && <span role="status" className="max-w-40 text-end text-[0.6875rem] leading-snug text-destructive">{tr('badField')}</span>}
                </div>
              </Row>
            </>) : (
              <Row>
                <Title sub={tr('ladderHint')}>{tr('ladderLabel')}</Title>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Input key={'ladder:' + rc.ladder.join(',')} defaultValue={rc.ladder.join(', ')} aria-label={tr('ladderLabel')}
                    onBlur={saveLadder}
                    className="h-9 w-44 text-[0.8125rem] tabular-nums" />
                  {bad == 'ladder' && <span role="status" className="max-w-44 text-end text-[0.6875rem] leading-snug text-destructive">{tr('badField')}</span>}
                </div>
              </Row>
            )}
            <Row>
              <Title sub={tr('firstDelayHint')}>{tr('firstDelay')}</Title>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <Input key={'fdelay:' + rc.firstReviewDelayDays} inputMode="numeric" defaultValue={nf(rc.firstReviewDelayDays)} aria-label={tr('firstDelay')}
                  onBlur={saveFirstDelay}
                  className="h-9 w-20 text-center text-[0.8125rem] tabular-nums" />
                {bad == 'firstDelay' && <span role="status" className="max-w-40 text-end text-[0.6875rem] leading-snug text-destructive">{tr('badField')}</span>}
              </div>
            </Row>
            <Row>
              <Title>{tr('catchCap')}</Title>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <Input key={'cap:' + rc.catchCap} inputMode="numeric" defaultValue={nf(rc.catchCap)} aria-label={tr('catchCap')}
                  onBlur={saveCap}
                  className="h-9 w-20 text-center text-[0.8125rem] tabular-nums" />
                {bad == 'catchCap' && <span role="status" className="max-w-40 text-end text-[0.6875rem] leading-snug text-destructive">{tr('badField')}</span>}
              </div>
            </Row>
            {rc.reviewMethod == 'fsrs' && (<>
              <Row>
                <Title sub={tr('optimizerHint')}>{tr('optimizer')}</Title>
                <span className="shrink-0 text-[0.75rem] tabular-nums text-muted-foreground">{nf(Math.min(logCount, OPTIMIZE_AT))}/{nf(OPTIMIZE_AT)}</span>
              </Row>
              <div className="px-4 pb-4">
                <Bar value={Math.min(100, logCount / OPTIMIZE_AT * 100)} className="h-1.5" />
                <p className="mt-2 text-[0.75rem] leading-relaxed text-muted-foreground">{canOpt ? tr('optReadySub') : tr('optimizerNeed').replace('{n}', nf(OPTIMIZE_AT - logCount)).replace('{c}', nf(logCount))}</p>
                {rc.fsrs.weights && (
                  <p className="mt-2 text-[0.75rem] leading-relaxed text-success">{tr('optSaved')}
                    {rc.fsrs.optimizedAt ? ' · ' + tr('optSavedAt').replace('{d}', fd(rc.fsrs.optimizedAt.slice(0, 10))) : ''}</p>)}
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" disabled={!canOpt || optBusy} onClick={optimizeNow}>{optBusy ? tr('optBtnBusy') : tr('optimizerBtn')}</Button>
                  {!!rc.fsrs.weights && !optBusy && (
                    <Button size="sm" variant="ghost" onClick={() => { clearMsgs(); setFsrs({ weights: null, optimizedAt: '' }); setOptMsg(tr('optResetDone')) }}>{tr('optReset')}</Button>)}
                </div>
                {!!optMsg && <p className="mt-2 text-[0.75rem] leading-relaxed text-muted-foreground" aria-live="polite">{optMsg}</p>}
              </div>
            </>)}
          </Card>
          {!!methodMsg && <p className="mt-2 px-1 text-[0.75rem] text-success">{methodMsg}</p>}
        </section>
        <section>
          <p className={group}>{tr('grpData')}</p>
          <Card className="divide-y divide-border/60">
            <Row>
              <Title>{tr('exportJson')}</Title>
              <Button size="sm" variant="outline" className="shrink-0" onClick={() => { clearMsgs(); exportData() }}><DownloadIcon className="size-4" />{tr('exportJson')}</Button>
            </Row>
            <Row>
              <Title>{tr('importJson')}</Title>
              <Button size="sm" variant="outline" className="shrink-0" onClick={() => { clearMsgs(); importData() }}><UploadIcon className="size-4" />{tr('importJson')}</Button>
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
      <Modal open={!!pendingMethod} onOpenChange={o => { if (!o) setPendingMethod(null) }}
        title={tr('methodConfirmTitle')} description={tr('methodConfirmBody')}>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => setPendingMethod(null)}>{tr('cancel')}</Button>
          <Button size="sm" onClick={applyMethod}>{tr('switchOk')}</Button>
        </div>
      </Modal>
    </div>
  )
}
