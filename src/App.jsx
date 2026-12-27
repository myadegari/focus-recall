import { useEffect, useRef, useState } from 'react'
import { MotionConfig } from 'framer-motion'
import { Swap, swapContent, shown, vt } from './components/swap'
import { ListChecksIcon } from './components/icons/list-checks'
import { KanbanIcon } from './components/icons/kanban'
import { BookOpenIcon } from './components/icons/book-open'
import { TimerIcon } from './components/icons/timer'
import { BrainIcon } from './components/icons/brain'
import { SettingsIcon } from './components/icons/settings'
import { SunriseIcon } from './components/icons/sunrise'
import { RefreshCcwIcon } from './components/icons/refresh-ccw'
import { TargetIcon } from './components/icons/target'
import { useApp } from './store'
import TitleBar from './components/TitleBar'
import { Button, Input, cn } from './ui'
import { DirectionProvider } from './components/ui/direction'
import { Kbd, KbdGroup } from './components/ui/kbd'
import Sidebar from './components/shell/Sidebar'
import CommandPalette from './components/shell/CommandPalette'
import Modal from './components/Modal'
import NewTaskDialog from './components/NewTaskDialog'
import UpdateDialog from './components/UpdateDialog'
import ReturnDialog from './components/ReturnDialog'
import { findUpdate } from './lib/updater'
import History from './views/History'
import Today from './views/Today'
import Habits from './views/Habits'
import Goals from './views/Goals'
import AllTasks from './views/AllTasks'
import Reading from './views/Reading'
import Flashcards from './flashcards/ui'
import Focus from './views/Focus'
import Settings from './views/Settings'
import { searchAll, normText } from './lib/features'

const VIEWS = {
  today: [SunriseIcon, Today],
  habits: [ListChecksIcon, Habits],
  tasks: [KanbanIcon, AllTasks],
  goals: [TargetIcon, Goals],
  read: [BookOpenIcon, Reading],
  fc: [BrainIcon, Flashcards],
  focus: [TimerIcon, Focus],
  history: [RefreshCcwIcon, History],
  settings: [SettingsIcon, Settings],
}
// Sidebar pages in the order a day uses them: see the day, plan it, do the work, look back.
const PAGES = ['today', 'habits', 'tasks', 'goals', 'read', 'fc', 'focus', 'history']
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
  const { S, up, tr, nf, P, fmt, toggle, setPageName, ttl, quickAdd, ready, confirmAsk, answerConfirm } = useApp()
  const [view, setView] = useState(() => (S.ui?.page && VIEWS[S.ui.page]) ? S.ui.page : 'tasks')
  const [newTaskOpen, setNewTaskOpen] = useState(false)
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
  const [capture, setCapture] = useState(false), [capText, setCapText] = useState('')
  const [goalTab, setGoalTab] = useState(() => ['week', 'month', 'year', 'align'].includes(S.ui?.tabs?.goals) ? S.ui.tabs.goals : 'week')
  const [histTab, setHistTab] = useState(() => ['tasks', 'plan', 'focus', 'read', 'goals'].includes(S.ui?.tabs?.history) ? S.ui.tabs.history : 'tasks')
  const [readTab, setReadTab] = useState(() => ['log', 'lib'].includes(S.ui?.tabs?.read) ? S.ui.tabs.read : 'log')
  const saveTab = (k, v) => up(s => { s.ui = { ...s.ui, tabs: { ...(s.ui?.tabs || {}), [k]: v } } })
  const setTab = { goals: v => { setGoalTab(v); saveTab('goals', v) }, history: v => { setHistTab(v); saveTab('history', v) }, read: v => { setReadTab(v); saveTab('read', v) } }
  const tabs = { goals: [goalTab, setTab.goals], history: [histTab, setTab.history], read: [readTab, setTab.read] }
  const goto = (v, tab, intent = null) => {
    setFocus(intent)
    if (v === view) {
      if (tab && tabs[v]) tabs[v][1](tab)
      return
    }
    swapContent(() => { if (tab && tabs[v]) tabs[v][1](tab); setView(v) }, 'page', v)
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
  const tab = tabs[view]?.[0], onTab = v => tabs[view]?.[1](v)
  const chrome = typeof window !== 'undefined' && !!window.api?.customChrome
  const narrow = useNarrow()
  const pending = S.tasks.filter(t => t.src && !t.done).length
  const View = VIEWS[view][1]
  const label = {}
  const NAME = { tasks: 'agenda', today: 'todayTitle', habits: 'habitsTitle', read: 'reading', fc: 'flashcards' }
  for (const k of Object.keys(VIEWS)) label[k] = { icon: VIEWS[k][0], text: tr(NAME[k] || k) }
  const dir = S.cfg.lang == 'fa' ? 'rtl' : 'ltr'
  useEffect(() => { setPageName?.(label[view]?.text || '') }, [view, S.cfg.lang])
  const cfg = (k, v) => up(s => { s.cfg[k] = v })
  const captureOpen = () => { setCapture(true); setTimeout(() => document.querySelector('[data-capture-input]')?.focus(), 60) }
  const KEYS = [[['1', '2', '3', '4', '5', '6', '7', '8'].map(nf), tr('kNav')], [['N'], tr('kNew')], [['T'], tr('kTheme')], [['L'], tr('kLang')], [['P'], tr('kTimer')], [['?'], tr('kHelp')], [['Space'], tr('kFcSpace')], [['R'], tr('kFcR')], [['Enter'], tr('kFcEnter')], [['U'], tr('kFcU')], [['1', '2', '3', '4'], tr('kFcGrade')]]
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
      if (e.code == 'KeyN') { e.preventDefault(); return setNewTaskOpen(true) }
      if (e.code == 'KeyT') return cfg('theme', S.cfg.theme == 'dark' ? 'light' : 'dark')
      if (e.code == 'KeyL') return cfg('lang', S.cfg.lang == 'fa' ? 'en' : 'fa')
      if (e.code == 'KeyP' && view == 'focus') { e.preventDefault(); return toggle() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [view, S.cfg.theme, S.cfg.lang])
  // Quick capture from the shell shortcut: an unclassified task, no questions asked.
  useEffect(() => {
    const off = window.api?.onQuickCapture?.(captureOpen)
    const onKey = e => { if (S.cfg.quick === false) return
      if (e.ctrlKey && e.shiftKey && e.code == 'Space') { e.preventDefault(); captureOpen() } }
    window.addEventListener('keydown', onKey)
    return () => { off?.(); window.removeEventListener('keydown', onKey) }
  }, [S.cfg.quick])
  const doCapture = () => { const t = capText.trim(); if (t && quickAdd(t)) { setCapText(''); setCapture(false) } }
  const clearFocus = () => setFocus(null)
  // The palette: every page, then anything the search finds in the data.
  const needle = normText(q), hits = needle ? searchAll(S, q, ttl).slice(0, 9) : []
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
              tr={tr} nf={nf} pending={pending} focus={{ run: P.run, left: fmt(P.left) }} />
            <main className="min-w-0 flex-1 overflow-y-auto">
                <div className="mx-auto w-full max-w-[1080px] px-5 pb-24 pt-9 md:px-9 md:pt-11">
                  <div className="relative w-full" data-page-root>
                    <Swap key={view} className="w-full" still={vt()}>
                      <View goto={goto} tab={tab} onTab={onTab} focus={focus} clearFocus={clearFocus} newTask={() => setNewTaskOpen(true)} onShortcuts={() => setHelp(true)} onCheckUpdate={checkUpdate} />
                    </Swap>
                  </div>
                </div>
            </main>
          </div>
        </div>
        <CommandPalette open={palette} onClose={() => setPalette(false)} groups={groups} query={q} setQuery={setQ}
          tr={tr} onRun={it => it.run()} />
        <NewTaskDialog open={newTaskOpen} onOpenChange={setNewTaskOpen} />
        <Modal open={capture} onOpenChange={setCapture} title={tr('quickCapture')} description={tr('qcKey')}>
          <div className="mt-4 flex gap-2">
            <Input data-capture-input="" value={capText} onChange={e => setCapText(e.target.value)} onKeyDown={e => { if (e.key == 'Enter') doCapture() }} placeholder={tr('addTask')} className="h-11 flex-1" />
            <Button onClick={doCapture} className="h-11 shrink-0 px-4">{tr('add')}</Button>
          </div>
          <p className="mt-3 text-[0.75rem] text-muted-foreground">{tr('kndTask')}</p>
        </Modal>
        <UpdateDialog update={update} open={updateOpen} onOpenChange={setUpdateOpen}
          onLater={u => up(s => { s.cfg.skipUpd = u.version })} />
        <ReturnDialog />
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
