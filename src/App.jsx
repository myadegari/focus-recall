import { useEffect, useRef, useState } from 'react'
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
import CommandPalette from './components/shell/CommandPalette'
import Modal from './components/Modal'
import UpdateDialog from './components/UpdateDialog'
import { findUpdate } from './lib/updater'
import Settings from './views/Settings'
import Today from './ielts/ui/Today'
import Practice from './ielts/ui/Practice'
import Review from './ielts/ui/Review'
import Plan from './ielts/ui/Plan'
import Progress from './ielts/ui/Progress'
import Library from './ielts/ui/Library'
import { searchAll, normText } from './lib/features'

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
  const { S, up, tr, nf, setPageName, ttl, ready, confirmAsk, answerConfirm } = useApp()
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
        <div className={cn('flex h-screen flex-col overflow-hidden bg-background', chrome && 'pt-[38px]')}>
          <div className="flex min-h-0 flex-1">
            <Sidebar compact={narrow} pages={PAGES} label={label} view={view} goto={goto}
              nf={nf} />
            <main className="min-w-0 flex-1 overflow-y-auto">
                <div className="mx-auto w-full max-w-[1080px] px-5 pb-24 pt-9 md:px-9 md:pt-11">
                  <div className="relative w-full" data-page-root>
                    <Swap key={view} className="w-full" still={vt()}>
                      <View goto={goto} focus={focus} clearFocus={clearFocus} onShortcuts={() => setHelp(true)} onCheckUpdate={checkUpdate} />
                    </Swap>
                  </div>
                </div>
            </main>
          </div>
        </div>
        <CommandPalette open={palette} onClose={() => setPalette(false)} groups={groups} query={q} setQuery={setQ}
          tr={tr} onRun={it => it.run()} />
        <UpdateDialog update={update} open={updateOpen} onOpenChange={setUpdateOpen}
          onLater={u => up(s => { s.cfg.skipUpd = u.version })} />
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
