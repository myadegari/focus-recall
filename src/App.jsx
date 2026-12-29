import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { MotionConfig } from 'framer-motion'
import { Swap, swapContent, shown, vt } from './components/swap'
import { ListChecksIcon } from './components/icons/list-checks'
import { BookOpenIcon } from './components/icons/book-open'
import { BrainIcon } from './components/icons/brain'
import { SettingsIcon } from './components/icons/settings'
import { SunriseIcon } from './components/icons/sunrise'
import { RefreshCcwIcon } from './components/icons/refresh-ccw'
import { TargetIcon } from './components/icons/target'
import { useApp } from './store'
import TitleBar from './components/TitleBar'
import { Button, cn } from './ui'
import { DirectionProvider } from './components/ui/direction'
import { Kbd, KbdGroup } from './components/ui/kbd'
import Sidebar from './components/shell/Sidebar'
import MobileNav from './components/shell/MobileNav'
import ErrorBoundary from './components/ErrorBoundary'
import CommandPalette from './components/shell/CommandPalette'
import Modal from './components/Modal'
import UpdateDialog from './components/UpdateDialog'
import { findUpdate } from './lib/updater'
// Pages are split into their own chunks so the first window does not have to
// download every lab, the PDF reader or the settings screens.
const Settings = lazy(() => import('./views/Settings'))
const Today = lazy(() => import('./ielts/ui/Today'))
const Practice = lazy(() => import('./ielts/ui/Practice'))
const Review = lazy(() => import('./ielts/ui/Review'))
const Plan = lazy(() => import('./ielts/ui/Plan'))
const Progress = lazy(() => import('./ielts/ui/Progress'))
const Library = lazy(() => import('./ielts/ui/Library'))
import { searchAll, normText } from './lib/features'
import { useOnlineStatus } from './lib/pwa'
import { localDay, reminderConfig, reminderDue } from './lib/reminder'

const VIEWS = {
  today: [SunriseIcon, Today],
  practice: [ListChecksIcon, Practice],
  review: [BrainIcon, Review],
  plan: [TargetIcon, Plan],
  progress: [RefreshCcwIcon, Progress],
  library: [BookOpenIcon, Library],
  settings: [SettingsIcon, Settings],
}
// Sidebar pages in the order a study day uses them.
const PAGES = ['today', 'practice', 'review', 'plan', 'progress', 'library']
const useNarrow = () => {
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' ? !!window.matchMedia?.('(max-width: 860px)')?.matches : false)
  useEffect(() => {
    const mq = window.matchMedia?.('(max-width: 860px)')
    if (!mq) return
    const on = e => setNarrow(e.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return narrow
}

export default function App() {
  const { S, up, tr, nf, setPageName, ttl, ready, confirmAsk, answerConfirm, notify } = useApp()
  const online = useOnlineStatus()
  const [view, setView] = useState(() => (S.ui?.page && VIEWS[S.ui.page]) ? S.ui.page : 'today')
  const [focus, setFocus] = useState(null)
  const [help, setHelp] = useState(false)
  const [update, setUpdate] = useState(null), [updateOpen, setUpdateOpen] = useState(false)
  // A quiet check a few seconds after launch. The dialog asks before anything is downloaded.
  const checkUpdate = async ({ manual = false } = {}) => {
    const r = await findUpdate()
    if (r.error) return r.error == 'unsupported' ? 'off' : 'error'
    if (!r.update) return 'latest'
    if (!manual && S.cfg.skipUpd == r.update.version) return 'skipped'
    setUpdate(r.update); setUpdateOpen(true)
    return 'update'
  }
  useEffect(() => {
    if (!ready) return
    const t = setTimeout(checkUpdate, 4000)
    return () => clearTimeout(t)
  }, [ready])
  // Daily study reminder: once per day, at or after the chosen time, while the
  // app is open. A system notification is used when the user allowed it, with
  // an in-app toast as the fallback.
  useEffect(() => {
    if (!ready) return
    const check = () => {
      const reminder = reminderConfig(S.cfg.reminder)
      if (!reminderDue(reminder, new Date())) return
      const title = tr('reminderTitle')
      const body = tr('reminderBody')
      let shown = false
      if (typeof Notification != 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification(title, { body, icon: './icon-192.png', tag: 'focus-recall-daily' })
          shown = true
        } catch { shown = false }
      }
      if (!shown) notify(title, body)
      up(s => { s.cfg.reminder = { ...reminderConfig(s.cfg.reminder), lastNotified: localDay(new Date()) } })
    }
    check()
    const id = setInterval(check, 30000)
    return () => clearInterval(id)
  }, [ready, S.cfg.reminder])
  const [palette, setPalette] = useState(false), [q, setQ] = useState('')
  const goto = (v, _tab, intent = null) => {
    setFocus(intent)
    if (v === view) return
    swapContent(() => setView(v), 'page', v)
  }
  useEffect(() => { shown('page', view) }, [view])
  // The last page is part of the payload, so a relaunch opens where the work stopped.
  const [booted, setBooted] = useState(false)
  useEffect(() => { if (!ready || booted) return
    const p = S.ui?.page
    if (p && VIEWS[p]) setView(p)
    setBooted(true) }, [ready, booted])
  const savedPage = useRef(null)
  const mainRef = useRef(null)
  const firstView = useRef(true)
  // On a page change, move keyboard/screen-reader focus to the main landmark.
  useEffect(() => {
    if (!booted) return
    if (firstView.current) { firstView.current = false; return }
    mainRef.current?.focus({ preventScroll: true })
  }, [view, booted])
  useEffect(() => { if (!booted || savedPage.current == view) return
    savedPage.current = view
    if (S.ui?.page == view) return
    up(s => { s.ui = { ...s.ui, page: view } }) }, [view, booted])
  const chrome = typeof window !== 'undefined' && !!window.api?.customChrome
  const narrow = useNarrow()
  const View = VIEWS[view][1]
  const label = {}
  const NAME = { today: 'today', practice: 'practice', review: 'review', plan: 'studyPlan', progress: 'progress', library: 'library', settings: 'settings' }
  for (const k of Object.keys(VIEWS)) label[k] = { icon: VIEWS[k][0], text: tr(NAME[k] || k) }
  const dir = S.cfg.lang == 'fa' ? 'rtl' : 'ltr'
  useEffect(() => { setPageName?.(label[view]?.text || '') }, [view, S.cfg.lang])
  const cfg = (k, v) => up(s => { s.cfg[k] = v })
  const KEYS = [[['1', '2', '3', '4', '5', '6'].map(nf), tr('kNav')], [['T'], tr('kTheme')], [['L'], tr('kLang')], [['?'], tr('kHelp')], [['Space'], tr('kFcSpace')], [['R'], tr('kFcR')], [['Enter'], tr('kFcEnter')], [['U'], tr('kFcU')], [['1', '2', '3', '4'], tr('kFcGrade')]]
  const navKeys = Object.keys(VIEWS).filter(k => k != 'settings')
  useEffect(() => {
    const onKey = e => {
      if ((e.ctrlKey || e.metaKey) && e.code == 'KeyK') { e.preventDefault(); return setPalette(true) }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (document.querySelector('[data-slot="dialog-content"]')) return
      if (document.querySelector('[data-fc-review]')) return
      const typing = e.target?.closest?.('input,textarea,select,[contenteditable="true"]')
      if ((e.key == '?' || e.key == '؟') && !typing) { e.preventDefault(); return setHelp(true) }
      if (typing) return
      const views = Object.fromEntries(navKeys.map((k, i) => ['Digit' + (i + 1), k]))
      if (views[e.code]) { e.preventDefault(); return swapContent(() => setView(views[e.code]), 'page', views[e.code]) }
      if (e.code == 'KeyT') return cfg('theme', S.cfg.theme == 'dark' ? 'light' : 'dark')
      if (e.code == 'KeyL') return cfg('lang', S.cfg.lang == 'fa' ? 'en' : 'fa')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [view, S.cfg.theme, S.cfg.lang])
  const clearFocus = () => setFocus(null)
  // The palette: every page, then anything the search finds in the data.
  const needle = normText(q), hits = needle ? searchAll(S, q, ttl).filter(h => VIEWS[h.view]).slice(0, 9) : []
  const groups = [
    { title: tr('pages'), items: Object.keys(VIEWS).filter(k => !needle || normText(label[k].text).includes(needle))
      .map(k => ({ key: k, label: label[k].text, icon: label[k].icon, run: () => goto(k) })) },
    { title: tr('results'), items: hits.map(h => ({ key: h.kind + h.id, label: h.label, sub: h.sub || tr('knd' + h.kind[0].toUpperCase() + h.kind.slice(1)),
      run: () => goto(h.view, h.tab || undefined, h) })) },
  ]
  return (
    <MotionConfig reducedMotion="user" transition={{ duration: .2, ease: [.22, 1, .36, 1] }}>
      <DirectionProvider dir={dir}>
        {chrome && <TitleBar />}
        <div className={cn('flex h-dvh flex-col overflow-hidden bg-background', chrome && 'pt-[38px]')}>
          <a href="#main-content"
            className="sr-only rounded-[10px] bg-card px-3 py-2 text-[0.8125rem] shadow-field focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-[70]">
            {tr('skipToContent')}
          </a>
          <div className="flex min-h-0 flex-1">
            {!narrow && <Sidebar compact={false} pages={PAGES} label={label} view={view} goto={goto}
              nf={nf} />}
            <main id="main-content" ref={mainRef} tabIndex={-1} className="min-w-0 flex-1 overflow-y-auto outline-none">
                <div className="mx-auto w-full max-w-[1080px] px-5 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-[calc(2.25rem+env(safe-area-inset-top))] md:px-9 md:pt-[calc(2.75rem+env(safe-area-inset-top))]">
                  <div className="relative w-full" data-page-root>
                    <ErrorBoundary
                      resetKey={view}
                      fallback={(error, reset) => (
                        <div role="alert" className="rounded-[16px] border border-border bg-card p-6 shadow-field">
                          <h2 className="text-[1rem] font-semibold">{tr('pageErrorTitle')}</h2>
                          <p className="mt-2 text-[0.8125rem] leading-relaxed text-muted-foreground">{tr('pageErrorBody')}</p>
                          <div className="mt-4 flex flex-wrap gap-2">
                            <Button size="sm" onClick={reset}>{tr('tryAgain')}</Button>
                            <Button size="sm" variant="outline" onClick={() => window.location.reload()}>{tr('reload')}</Button>
                          </div>
                        </div>
                      )}
                    >
                      <Suspense fallback={<div className="flex min-h-[40vh] items-center justify-center text-[0.8125rem] text-muted-foreground">{tr('loading')}</div>}>
                        <Swap key={view} className="w-full" still={vt()}>
                          <View goto={goto} focus={focus} clearFocus={clearFocus} onShortcuts={() => setHelp(true)} onCheckUpdate={checkUpdate} />
                        </Swap>
                      </Suspense>
                    </ErrorBoundary>
                  </div>
                </div>
            </main>
          </div>
        </div>
        <CommandPalette open={palette} onClose={() => setPalette(false)} groups={groups} query={q} setQuery={setQ}
          tr={tr} onRun={it => it.run()} />
        <UpdateDialog update={update} open={updateOpen} onOpenChange={setUpdateOpen}
          onLater={u => up(s => { s.cfg.skipUpd = u.version })} />
        <MobileNav narrow={narrow} pages={PAGES} label={label} view={view} goto={goto} navLabel={tr('mainNav')} />
        {!online && (
          <div className={cn('pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4', narrow ? 'bottom-20' : 'bottom-4')} role="status">
            <span className="rounded-full border border-border/70 bg-[var(--surface)] px-4 py-2 text-[0.75rem] text-muted-foreground shadow-field backdrop-blur">
              {tr('offlineBanner')}
            </span>
          </div>
        )}
        <Modal open={!!confirmAsk} onOpenChange={o => !o && answerConfirm(false)} title={confirmAsk?.title || ''} description={confirmAsk?.body || ''}>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => answerConfirm(false)} className="px-4">{tr('cancel')}</Button>
            <Button size="sm" onClick={() => answerConfirm(true)} className="px-4">{confirmAsk?.ok || tr('done')}</Button>
          </div>
        </Modal>
        <Modal open={help} onOpenChange={setHelp} title={tr('shortcuts')} description={tr('shortcutsSub')} innerClassName="max-h-[85vh] overflow-y-auto">
          <div className="mt-5 space-y-2.5">
            {KEYS.map(([keys, text]) => (<div key={text} className="flex items-center justify-between gap-3 text-sm">
              <span className="text-muted-foreground">{text}</span>
              <KbdGroup>{keys.map(k => <Kbd key={k} className="ring-1 ring-border/70">{k}</Kbd>)}</KbdGroup></div>))}
          </div>
        </Modal>
      </DirectionProvider>
    </MotionConfig>)
}
