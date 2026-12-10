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
import { CalendarIcon } from './components/icons/calendar'
import { RefreshCcwIcon } from './components/icons/refresh-ccw'
import { TargetIcon } from './components/icons/target'
import { useApp } from './store'
import TitleBar from './components/TitleBar'
import { Button, cn } from './ui'
import { DirectionProvider } from './components/ui/direction'
import { ScrollArea } from './components/ui/scroll-area'
import { Kbd, KbdGroup } from './components/ui/kbd'
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarProvider } from './components/ui/sidebar'
import Modal from './components/Modal'
import Streak from './components/Streak'
import Dashboard from './views/Dashboard'
import History from './views/History'
import Today from './views/Today'
import Goals from './views/Goals'
import Tasks from './views/Tasks'
import Board from './views/Board'
import Reading from './views/Reading'
import Focus from './views/Focus'
import Settings from './views/Settings'
import StartDay from './components/StartDay'
import { searchAll } from './lib/features'
import { Input } from './ui'
const VIEWS = { dashboard: [CalendarIcon, Dashboard], tasks: [ListChecksIcon, Tasks], today: [SunriseIcon, Today], goals: [TargetIcon, Goals], board: [KanbanIcon, Board], read: [BookOpenIcon, Reading], focus: [TimerIcon, Focus], history: [RefreshCcwIcon, History], settings: [SettingsIcon, Settings] }
// Sidebar groups: Plan first (what to do today), then Work (do it), then History (what happened).
const GROUPS = [
  ['grpPlan', ['dashboard', 'today', 'goals', 'tasks', 'board']],
  ['grpWork', ['read', 'focus']],
  ['grpHistory', ['history']],
]
// the rail collapses below this width instead of sliding over the page
const useNarrow = () => {
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' ? !!window.matchMedia?.('(max-width: 767px)')?.matches : false)
  useEffect(() => {
    const mq = window.matchMedia?.('(max-width: 767px)')
    if (!mq) return
    const on = e => setNarrow(e.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return narrow
}
export default function App() {
  const { S, up, tr, nf, P, fmt, toggle, exportData, importData, setPageName, ttl, quickAdd } = useApp(), [view, setView] = useState(() => (S.ui?.page && VIEWS[S.ui.page]) ? S.ui.page : 'tasks'), [help, setHelp] = useState(false)
  const [startDay, setStartDay] = useState(false), [q, setQ] = useState(''), [capture, setCapture] = useState(false), [capText, setCapText] = useState('')
  // Goals, History and Reading each keep a tab that other views can jump straight to.
  const [goalTab, setGoalTab] = useState('week'), [histTab, setHistTab] = useState('tasks'), [readTab, setReadTab] = useState('log')
  const tabs = { goals: [goalTab, setGoalTab], history: [histTab, setHistTab], read: [readTab, setReadTab] }
  const goto = (v, tab) => swapContent(() => { if (tab && tabs[v]) tabs[v][1](tab); setView(v) }, 'page', v)
  useEffect(() => { shown('page', view) }, [view])
  // Remember the last page: relaunching opens where the user left off. Stored in the same
  // payload as the data, so it syncs with export/import and needs no second store.
  // Restore once, when the desktop store has loaded; save only after that restore, keyed on
  // the view alone (never on the saved value, which would fight the restore).
  const { ready } = useApp()
  const [booted, setBooted] = useState(false)
  useEffect(() => { if (!ready || booted) return
    const p = S.ui?.page
    if (p && VIEWS[p]) setView(p)
    setBooted(true) }, [ready, booted])
  const savedPage = useRef(null)
  useEffect(() => { if (!booted || savedPage.current == view) return
    savedPage.current = view
    up(s => { s.ui = { ...s.ui, page: view } }) }, [view, booted])
  const tab = tabs[view]?.[0], onTab = v => tabs[view]?.[1](v)
  // The desktop shell is undecorated, so the app draws its own 38px title bar above everything.
  const chrome = typeof window !== 'undefined' && !!window.api?.customChrome
  const narrow = useNarrow()
  const pending = S.tasks.filter(t => t.src && !t.done).length, View = VIEWS[view][1], cfg = (k, v) => up(s => { s.cfg[k] = v })
  const label = { dashboard: tr('dashboard'), tasks: tr('tasks'), today: tr('todayTitle'), goals: tr('goals'), board: tr('board'), read: tr('reading'), focus: tr('focus'), history: tr('history'), settings: tr('settings') }, dir = S.cfg.lang == 'fa' ? 'rtl' : 'ltr'
  // Windows names the window after the content: "Tasks - Focus Recall" (the store keeps the
  // Pomodoro countdown in the title while a session runs, so this only names the idle title).
  useEffect(() => { setPageName?.(label[view] || '') }, [view, S.cfg.lang])
  const KEYS = [[['1', '2', '3', '4', '5', '6', '7', '8'].map(nf), tr('kNav')], [['N'], tr('kNew')], [['T'], tr('kTheme')], [['L'], tr('kLang')], [['P'], tr('kTimer')], [['?'], tr('kHelp')]]
  const navKeys = Object.keys(VIEWS).filter(k => k != 'settings')
  useEffect(() => {
    const onKey = e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (document.querySelector('[data-slot="dialog-content"]')) return
      const typing = e.target?.closest?.('input,textarea,select,[contenteditable="true"]')
      if ((e.key == '?' || e.key == '؟') && !typing) { e.preventDefault(); return setHelp(true) }
      if (typing) return
      const keys = navKeys, views = Object.fromEntries(keys.map((k, i) => ['Digit' + (i + 1), k]))
      if (views[e.code]) { e.preventDefault(); return swapContent(() => setView(views[e.code]), 'page', views[e.code]) }
      if (e.code == 'KeyN') { e.preventDefault(); return document.querySelector('[data-new-input]')?.focus() }
      if (e.code == 'KeyT') return cfg('theme', S.cfg.theme == 'dark' ? 'light' : 'dark')
      if (e.code == 'KeyL') return cfg('lang', S.cfg.lang == 'fa' ? 'en' : 'fa')
      if (e.code == 'KeyP' && view == 'focus') { e.preventDefault(); return toggle() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [view, S.cfg.theme, S.cfg.lang])
  // Quick capture: the shell shortcut opens this box. Off means no box, from any app or this one.
  useEffect(() => {
    const onCap = () => { setCapture(true); setTimeout(() => document.querySelector('[data-capture-input]')?.focus(), 60) }
    const off = window.api?.onQuickCapture?.(onCap)
    const onKey = e => { if (S.cfg.quick === false) return
      if (e.ctrlKey && e.shiftKey && e.code == 'Space') { e.preventDefault(); onCap() } }
    window.addEventListener('keydown', onKey)
    return () => { off?.(); window.removeEventListener('keydown', onKey) }
  }, [S.cfg.quick])
  const doCapture = () => { const t = capText.trim(); if (t && quickAdd(t)) { setCapText(''); setCapture(false) } }
  const hits = searchAll(S, q, ttl).slice(0, 12)
  const openHit = h => { goto(h.view, h.tab || undefined); setQ('') }
  const row = 'h-11 gap-3 rounded-[10px] px-3 text-[0.9375rem] font-medium text-foreground/85 group-data-[collapsible=icon]:h-11! group-data-[collapsible=icon]:px-0!'
  return (
    <MotionConfig reducedMotion="user" transition={{ duration: .22, ease: [.22, 1, .36, 1] }}>
      <DirectionProvider dir={dir}>
        {chrome && <TitleBar />}
        <SidebarProvider open={!narrow} className="h-screen overflow-hidden">
          <Sidebar side={dir == 'rtl' ? 'right' : 'left'} collapsible="icon" className="drag border-sidebar-border bg-[var(--surface)] backdrop-blur-2xl backdrop-saturate-150">
            <SidebarHeader className={cn('gap-0 px-2.5 py-4', chrome && 'pt-[52px]')}>
              <div className="flex items-center gap-2.5 md:px-1.5">
                <div className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-primary text-primary-foreground"><BrainIcon className="size-[19px]" /></div>
                <div className="hidden min-w-0 group-data-[collapsible=icon]:hidden md:block"><span className="block truncate text-[0.9375rem] font-semibold tracking-[-.01em]">Focus Recall</span><span className="block truncate text-[0.75rem] text-muted-foreground">{tr('appTag')}</span></div>
              </div>
            </SidebarHeader>
            <SidebarContent className="nodrag">
              <div className="px-2.5 pt-2.5 group-data-[collapsible=icon]:hidden">
                <div className="relative">
                  <Input value={q} onChange={e => setQ(e.target.value)} placeholder={tr('searchPh')} aria-label={tr('searchPh')} className="h-9 rounded-xl text-[0.8125rem]" />
                  {!!q && <div className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-72 overflow-auto rounded-2xl bg-card p-1.5 shadow-[0_16px_40px_-16px_rgb(0_0_0/.28)] ring-1 ring-border/70">
                    {!hits.length && <p className="px-3 py-2 text-[0.8125rem] text-muted-foreground">{tr('noHit')}</p>}
                    {hits.map(h => (<Button key={h.kind + h.id} type="button" variant="ghost" onClick={() => openHit(h)} className="flex h-auto w-full items-start justify-start gap-2 rounded-xl px-2.5 py-2 text-start font-normal hover:bg-accent/60">
                      <span className="min-w-0 flex-1"><span className="block truncate text-[0.8125rem]">{h.label}</span>{!!h.sub && <span className="block truncate text-[0.75rem] text-muted-foreground">{h.sub}</span>}</span>
                      <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[0.75rem] text-muted-foreground">{tr('knd' + h.kind[0].toUpperCase() + h.kind.slice(1))}</span>
                    </Button>))}
                  </div>}
                </div>
              </div>
              <ScrollArea type="scroll" className="min-h-0 flex-1">
                {GROUPS.map(([glabel, keys]) => (
                  <SidebarGroup key={glabel} className="p-2.5">
                    <SidebarGroupLabel>{tr(glabel)}</SidebarGroupLabel>
                    <SidebarGroupContent>
                      <SidebarMenu className="gap-1">
                        {keys.map(k => { const [Icon] = VIEWS[k]; return (
                          <SidebarMenuItem key={k}>
                            <SidebarMenuButton isActive={view == k} tooltip={label[k]} onClick={() => goto(k)} className={row}>
                              <Icon className={cn('shrink-0', view == k ? 'text-primary' : 'text-muted-foreground')} />
                              <span className="hidden truncate group-data-[collapsible=icon]:hidden md:inline">{label[k]}</span>
                              {k == 'focus' && P.run && <span className="ms-auto hidden text-[0.8125rem] font-medium tabular-nums text-primary group-data-[collapsible=icon]:hidden md:inline">{fmt(P.left)}</span>}
                            </SidebarMenuButton>
                            {k == 'read' && pending > 0 && <SidebarMenuBadge className="rounded-full bg-destructive px-1.5 text-[0.75rem] leading-5 text-white">{nf(pending)}</SidebarMenuBadge>}
                          </SidebarMenuItem>) })}
                      </SidebarMenu>
                    </SidebarGroupContent>
                  </SidebarGroup>))}
              </ScrollArea>
            </SidebarContent>
            <SidebarFooter className="nodrag px-2.5 py-3 pb-4">
              <div className="group-data-[collapsible=icon]:hidden [@media(max-height:640px)]:hidden"><Streak /></div>
              {/* Settings holds the six former footer utilities: theme, language, sound, export, import, shortcuts. */}
              <SidebarMenu className="gap-1">
                <SidebarMenuItem>
                  <SidebarMenuButton isActive={view == 'settings'} tooltip={label.settings} onClick={() => goto('settings')} className={row}>
                    <SettingsIcon className={cn('shrink-0', view == 'settings' ? 'text-primary' : 'text-muted-foreground')} />
                    <span className="hidden truncate group-data-[collapsible=icon]:hidden md:inline">{label.settings}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarFooter>
          </Sidebar>
          <SidebarInset className="min-w-0">
            <ScrollArea type="scroll" className="min-h-0 flex-1">
              <div className={cn('px-5 pb-16 pt-8 md:px-12 md:pt-11', chrome && 'pt-11 md:pt-12')}>
                <div className="relative mx-auto w-full max-w-[920px]" data-page-root>
                  <Swap key={view} className="w-full" still={vt()}><View goto={goto} tab={tab} onTab={onTab} onShortcuts={() => setHelp(true)} onStartDay={() => setStartDay(true)} /></Swap>
                </div>
              </div>
            </ScrollArea>
          </SidebarInset>
        </SidebarProvider>
        <StartDay open={startDay} onClose={() => setStartDay(false)} goto={goto} />
        <Modal open={capture} onOpenChange={setCapture} title={tr('quickCapture')} description={tr('qcKey')}>
          <div className="mt-4 flex gap-2">
            <Input data-capture-input="" value={capText} onChange={e => setCapText(e.target.value)} onKeyDown={e => { if (e.key == 'Enter') doCapture() }} placeholder={tr('addTask')} className="h-11 flex-1 rounded-xl text-sm" />
            <Button onClick={doCapture} className="h-11 shrink-0 px-4">{tr('add')}</Button>
          </div>
          <p className="mt-3 text-[0.75rem] text-muted-foreground">{tr('kndTask')}</p>
        </Modal>
        <Modal open={help} onOpenChange={setHelp} title={tr('shortcuts')} description={tr('shortcutsSub')}>
          <div className="mt-5 space-y-2.5">
            {KEYS.map(([keys, label]) => (<div key={label} className="flex items-center justify-between gap-3 text-sm">
              <span className="text-muted-foreground">{label}</span>
              <KbdGroup>{keys.map(k => <Kbd key={k}>{k}</Kbd>)}</KbdGroup></div>))}
          </div>
        </Modal>
      </DirectionProvider>
    </MotionConfig>)
}
