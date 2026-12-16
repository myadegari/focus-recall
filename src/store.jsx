import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { L } from './i18n'
import { useOptionalToast } from './components/ui/toast'
import { dbMode, dbLoad, dbSave, dbSaveSync } from './db'
import { leafOf, leafName, pickedTitle } from './lib/books'
export const INT = [1, 3, 7, 14, 30, 60]
// Priority after Box (pixeler/Box): urgent, medium, low and none. The keys are
// the old quadrant codes, so tasks made before this change keep their meaning.
export const QC = { do: 'var(--destructive)', plan: 'var(--warning)', delegate: 'var(--primary)', drop: 'var(--muted-foreground)' }
export const QUADS = ['do', 'plan', 'delegate', 'drop']
// The label key of a priority, in the app's own words.
export const PRIO_KEY = { do: 'prioUrgent', plan: 'prioMedium', delegate: 'prioLow', drop: 'prioNone' }
export const prioKey = q => PRIO_KEY[q] || 'prioNone'
const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
export const today = () => iso(new Date())
export const addDays = (s, n) => { const d = new Date(s + 'T00:00'); d.setDate(d.getDate() + n); return iso(d) }
export const diff = (a, b) => Math.round((new Date(a + 'T00:00') - new Date(b + 'T00:00')) / 864e5)
// 'YYYY-MM-DD' <-> Date (local midnight), for the Jalali date picker
export const toDate = s => (s ? new Date(s + 'T00:00') : null)
export const toISO = d => (d ? iso(d) : '')
export const uid = () => Math.random().toString(36).slice(2, 9)
// Kanban state of a task: 'todo' | 'doing' | 'done' (old tasks only have `done`)
export const statusOf = x => x.status || (x.done ? 'done' : 'todo')
export const R = (revs, t) => { let l = 0, s = 2; for (const r of revs) if (r <= t) { l = r; s *= 2.3 } return Math.exp(-(t - l) / s) }
// a task with one of these tags logs itself in Reading & Recall when it is completed
export const TAGS = ['study', 'practice']
export const tagKey = t => 'tag' + t[0].toUpperCase() + t.slice(1)
// weekday is 0=Saturday … 6=Friday; a routine without days is a daily one (backwards compatible)
export const DOW = ['sa', 'su', 'mo', 'tu', 'we', 'th', 'fr']
export const jsDay = d => (new Date(d + 'T00:00').getDay() + 1) % 7
export const runsOn = (r, day) => !r.days || !r.days.length || r.days.includes(day)
const KEY = 'focus-recall'
export const BAK = KEY + ':bak'
// One write per burst: the first change schedules it, the next ones ride the same timer (drag, quick ticks).
const WRITE_DELAY = 400
// Stored shape version: bump it when the data changes shape, so an older or newer file is recognisable.
export const VERSION = 2
const parse = raw => { if (!raw || typeof raw != 'string') return null
  try { const s = JSON.parse(raw); return s && typeof s == 'object' && !Array.isArray(s) ? s : null } catch { return null } }
const rawGet = k => { try { return localStorage.getItem(k) } catch { return null } }
// New users follow Windows: light or dark comes from the system until they pick in the app.
const systemTheme = () => { try { return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light' } catch { return 'dark' } }
const shape = s => ({ tasks: [], books: [], items: [], log: [], plan: {}, routines: { am: [], pm: [] }, goals: {}, boxes: [], notes: [], ...s,
  // How many missed reviews were caught up on a day: `day` is the day, `n` the count. The cap
  // itself is a setting, so a user can raise it for a heavy backlog.
  catchup: { day: '', n: 0, ...s.catchup },
  cfg: { theme: systemTheme(), lang: 'fa', sound: true, autostart: false, quick: true, backupAt: '', catchCap: 3, ...s.cfg }, pomo: { f: 25, s: 5, l: 15, ...s.pomo }, ui: { page: '', ...s.ui }, v: VERSION })
// The main payload first; a missing or unreadable one falls back to the last good backup.
const readData = () => { const raw = rawGet(KEY), s = parse(raw)
  if (s) return { s: shape(s), raw, newer: (s.v || 0) > VERSION }
  const bak = rawGet(BAK), b = parse(bak)
  return b ? { s: shape(b), raw: bak, recovered: true, newer: (b.v || 0) > VERSION } : { s: shape({}), raw: null } }
// Import fallback for when there is no desktop shell underneath (browser preview).
const pickFile = () => new Promise(res => { const i = document.createElement('input')
  i.type = 'file'; i.accept = '.json,application/json'
  i.onchange = () => { const f = i.files?.[0]; if (!f) return res(''); f.text().then(t => res(t), () => res('')) }
  i.oncancel = () => res('')
  i.click() })
const Ctx = createContext()
export const useApp = () => useContext(Ctx)

export function AppProvider({ children }) {
  const boot = useRef(null), good = useRef(null), timer = useRef(0), dirty = useRef(false)
  const [S, setS] = useState(() => { const b = boot.current = readData(); good.current = b.raw; return b.s })
  const sref = useRef(S); sref.current = S
  // Without the desktop shell the read is synchronous, so the browser preview and the tests see data at once.
  const readyRef = useRef(!dbMode), [ready, setReady] = useState(!dbMode)
  const toast = useOptionalToast()
  const dup = useRef(false)
  const warn = (title, sub) => toast?.toast({ title, description: sub, variant: 'error', duration: 9000 })
  const save = (k, t) => { try { localStorage.setItem(k, t); return true } catch { return false } }
  // Desktop shell: the payload comes from the SQLite file, read once before the screens render.
  useEffect(() => { if (!dbMode) return
    let dead = false
    dbLoad().then(r => {
      if (dead) return
      if (r?.error) { warn(tr('saveFailed'), tr('saveFailedSub')); readyRef.current = true; return setReady(true) }
      const legacy = r?.data ? null : readData()
      const s = shape(r?.data || legacy?.s || {})
      const t = JSON.stringify({ ...s, v: VERSION })
      boot.current = r?.data ? { recovered: !!r.recovered, newer: (r.version || 0) > VERSION } : { recovered: !!legacy?.recovered, newer: (legacy?.s?.v || 0) > VERSION }
      sref.current = s; setS(s); good.current = r?.raw || null
      readyRef.current = true; setReady(true)
      // First run on the new store: seed the file (this is also the one-time move out of localStorage).
      if (!r?.raw) dbSave(t).then(x => { if (x?.ok) good.current = t }, () => {})
    }, () => { if (!dead) { readyRef.current = true; setReady(true) } })
    return () => { dead = true } }, [])
  // The write itself: the version field rides along, the previous good payload rolls into the backup,
  // and a refused write warns instead of pretending it saves.
  const write = (now = false) => { timer.current = 0
    if (!dirty.current || !readyRef.current) return
    const t = JSON.stringify({ ...sref.current, v: VERSION })
    if (t == good.current) { dirty.current = false; return }   // the payload did not actually change
    const fail = () => { dirty.current = true
      if (!dup.current) { dup.current = true; warn(tr('saveFailed'), tr('saveFailedSub')) } }
    if (dbMode) { const done = r => { if (r?.ok) { good.current = t; dup.current = false; dirty.current = false } else fail() }
      // A synchronous bridge answers at once; Tauri has no sync IPC, so "save now" hands back
      // the write's promise and the close handshake waits for it.
      if (now) { const r = dbSaveSync(t); return r && typeof r.then == 'function' ? r.then(done, fail) : (done(r), Promise.resolve()) }
      return dbSave(t).then(done, fail) }
    if (good.current) save(BAK, good.current)                  // the previous good payload rolls into the backup
    if (save(KEY, t)) { good.current = t; dup.current = false; dirty.current = false } else fail() }
  // Changes land in memory first and the payload goes to disk once the burst is over, so dragging cards on
  // the board (or a run of quick ticks) no longer rewrites everything on every step.
  const commit = (n, now = false) => { sref.current = n; setS(n); dirty.current = true
    if (now) return flush()
    if (!timer.current) timer.current = setTimeout(write, WRITE_DELAY) }
  // Nothing may sit only in memory: write right now (import, boot reviews, hiding or closing the window).
  const flush = () => { clearTimeout(timer.current); return write(true) }
  // One dated backup a day: the previous good payload before today's first change is kept whole,
  // so a bad import can be undone with one click in Settings.
  const DAILYBK = KEY + ':daily'
  const dailyBackup = () => { try { const t = today()
      if (sref.current.cfg.backupAt != t && good.current) { save(DAILYBK, good.current)
        const n = structuredClone(sref.current); n.cfg.backupAt = t; sref.current = n; setS(n) } } catch {} }
  useEffect(() => { if (ready) dailyBackup() }, [ready])
  const restoreBackup = async () => { const raw = (() => { try { return dbMode && window.api?.db?.backup ? null : localStorage.getItem(DAILYBK) } catch { return null } })()
    const text = raw || (dbMode && window.api?.db?.backup ? await window.api.db.backup() : '')
    if (!text) { warn(tr('bakFail'), ''); return false }
    const s = parse(text); if (!s) { warn(tr('bakFail'), ''); return false }
    if (!window.confirm(tr('bakWillReplace'))) return false
    commit(shape(s), true); syncNow(); notify(tr('bakDone'), ''); return true }
  // Quick capture from the global shortcut: an unclassified task, no questions asked.
  const quickAdd = title => { const text = String(title || '').trim(); if (!text) return false
    up(s => { s.tasks.push({ id: uid(), title: text, q: 'drop', due: '', src: '', done: false }) }); flush(); return true }
  // The quick-capture switch: register or unregister Ctrl+Shift+Space in Rust at once.
  // Runs on load and on every change, so the saved choice is what Windows has.
  useEffect(() => { if (!ready) return
    window.api?.setQuickCapture?.(S.cfg.quick !== false) }, [ready, S.cfg.quick])
  // The login-start switch: keep the Windows setting in step with the saved choice.
  useEffect(() => {
    if (!ready) return
    window.api?.setAutostart?.(!!S.cfg.autostart)
  }, [ready, S.cfg.autostart])
  // ---- JSON backup: export writes a file, import replaces everything ----
  const exportData = async () => { const text = JSON.stringify({ ...sref.current, v: VERSION }, null, 2)
    try { if (window.api?.saveJson) { if (!await window.api.saveJson('focus-recall-' + today() + '.json', text)) return false }
      else { const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })), a = document.createElement('a')
        a.href = url; a.download = 'focus-recall-' + today() + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000) }
      notify(tr('exportDone'), tr('exportSub')); return true
    } catch { warn(tr('exportFail'), tr('exportFailSub')); return false } }
  const importData = async () => { let raw = ''
    try { raw = window.api?.openJson ? await window.api.openJson() : await pickFile() } catch { raw = '' }
    if (!raw) return false
    const s = parse(raw)
    if (!s || !['tasks', 'items', 'plan', 'log', 'goals', 'routines', 'boxes', 'notes'].some(k => k in s)) { warn(tr('importFail'), tr('importFailSub')); return false }
    if (!window.confirm(tr('importConfirm'))) return false
    try { if (good.current) save(DAILYBK, good.current) } catch {}
    const n = shape(s); n.cfg.backupAt = today(); commit(n, true); syncNow(); notify(tr('importDone'), tr('importDoneSub')); return true }
  const up = fn => { const n = structuredClone(sref.current); fn(n); commit(n) }
  // A finished study/practice task becomes a reading, so its reviews get scheduled on their own.
  // When the task named a book unit, the reading lands on that unit, so the book's structure advances.
  const logReading = (n, x) => { if (x.src || !TAGS.includes(x.tag)) return false
    const b = x.book ? (n.books || []).find(y => y.id == x.book) : null, l = b ? leafOf(b, x.unit) : null
    if (l) { if (n.items.some(i => i.book == b.id && i.unit == l.key)) return false
      n.items.push({ id: uid(), book: b.id, unit: l.key, title: leafName(b, l, tr, nf), page: l.pages || '', date: today(), min: 0, done: INT.map(() => false), tag: x.tag }); return true }
    const title = x.title || pickedTitle(b, x.unit, tr, nf)
    if (!title || n.items.some(i => i.title == title)) return false
    n.items.push({ id: uid(), title, date: today(), done: INT.map(() => false), tag: x.tag }); return true }
  const setStatus = (id, s) => { let logged = false
    up(n => { const x = n.tasks.find(t => t.id == id); if (!x) return
      x.status = s; x.done = s == 'done'; x.doneAt = x.done ? (x.doneAt || today()) : ''
      if (x.src) { const it = n.items.find(i => i.id == x.item); if (it) it.done[x.stage] = x.done }
      if (x.done) logged = logReading(n, x) })
    if (logged) { notify(tr('readAdded'), tr('readAddedSub')); syncNow() } }
  const setTag = (id, tag) => { let logged = false
    up(n => { const x = n.tasks.find(t => t.id == id); if (!x) return; x.tag = tag
      if (x.done) logged = logReading(n, x) })
    if (logged) { notify(tr('readAdded'), tr('readAddedSub')); syncNow() } }
  const setQuad = (id, v) => up(s => { const x = s.tasks.find(t => t.id == id); if (x && !x.src && QUADS.includes(v)) x.q = v })
  // A review you did before you started using the app, or one you are correcting: the marks are the
  // truth, so the review task for that stage is dropped and syncNow recreates it only if it is due.
  const toggleStage = (itemId, i) => { up(n => { const it = n.items.find(x => x.id == itemId); if (!it) return
      const v = !(it.done || [])[i]
      it.done = INT.map((_, j) => j == i ? v : !!(it.done || [])[j])
      n.tasks = n.tasks.filter(t => t.id != `rev-${it.id}-${i}`) })
    syncNow() }
  const fa = () => sref.current.cfg.lang == 'fa'
  const tr = k => (L[sref.current.cfg.lang] || L.en)[k] || k
  const nf = x => fa() ? String(x).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]) : String(x)
  const fd = s => new Date(s + 'T00:00').toLocaleDateString(fa() ? 'fa-IR-u-ca-persian' : 'en-US', { month: 'short', day: 'numeric' })
  const fmt = s => nf(String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'))
  const ttl = x => { if (!x.src) return x.title; const i = sref.current.items.find(i => i.id == x.item); return `${tr('review')}: ${i ? i.title : ''} (${tr('day')} ${nf(INT[x.stage])})` }
  const beep = () => { if (!sref.current.cfg.sound) return; try { const c = new (window.AudioContext || window.webkitAudioContext)(), n = c.currentTime
    ;[880, 1100, 1320].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(), a = n + i * .25; o.frequency.value = f; o.connect(g); g.connect(c.destination)
      g.gain.setValueAtTime(.001, a); g.gain.exponentialRampToValueAtTime(.3, a + .02); g.gain.exponentialRampToValueAtTime(.001, a + .3); o.start(a); o.stop(a + .32) }) } catch {} }
  const notify = (title, body) => { beep(); toast?.toast({ title, description: body }) }
  // Auto-import: a review task appears in "Do first" once its Ebbinghaus review date arrives
  const syncNow = () => { const n = structuredClone(sref.current); let c = 0
    n.items.forEach(it => INT.forEach((d, i) => { const id = `rev-${it.id}-${i}`, due = addDays(it.date, d)
      if (!it.done[i] && due <= today() && !n.tasks.some(t => t.id == id)) { n.tasks.push({ id, title: '', q: 'do', due, src: 'review', item: it.id, stage: i, done: false }); c++ } }))
    if (c) commit(n, true); return c }
  // ---- Pomodoro ----
  const dur = m => sref.current.pomo[m] * 60
  const [P, setP] = useState({ m: 'f', run: false, left: S.pomo.f * 60, task: '', n: 0 }), pref = useRef(P); pref.current = P
  const endRef = useRef(0)
  const setMode = m => setP({ ...pref.current, m, run: false, left: dur(m) })
  // Starting a session on a task moves it to "in progress" — no manual board step
  const toggle = () => { const p = pref.current
    if (p.run) setP({ ...p, run: false, left: Math.max(0, Math.ceil((endRef.current - Date.now()) / 1e3)) })
    else { if (p.task) up(x => { const t = x.tasks.find(y => y.id == p.task); if (t && statusOf(t) == 'todo') { t.status = 'doing'; t.done = false; t.doneAt = '' } })
      endRef.current = Date.now() + p.left * 1e3; setP({ ...p, run: true }) } }
  const next = () => { const p = pref.current
    if (p.m == 'f') { const n = p.n + 1, m = n % 4 ? 's' : 'l'; setP({ ...p, n, m, run: false, left: dur(m) }) } else setP({ ...p, m: 'f', run: false, left: dur('f') }) }
  const finish = () => { const p = pref.current
    if (p.m == 'f') { up(x => x.log.push({ d: today(), min: x.pomo.f, task: p.task })); notify(tr('fDone'), tr('brk')) } else notify(tr('bDone'), tr('back')); next() }
  // Persian digits are what the user sees and types, so parse them back to numbers
  const parseNum = v => parseInt(String(v).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)), 10) || 0
  const setDur = (k, v) => { up(x => { x.pomo[k] = Math.min(120, Math.max(1, parseNum(v) || x.pomo[k])) }); const p = pref.current; if (!p.run && p.m == k) setP({ ...p, left: dur(k) }) }
  const setTask = id => setP({ ...pref.current, task: id })
  useEffect(() => { const id = setInterval(() => { const p = pref.current; if (!p.run) return
    const left = Math.max(0, Math.ceil((endRef.current - Date.now()) / 1e3)); if (left <= 0) finish(); else if (left != p.left) setP({ ...p, left }) }, 250); return () => clearInterval(id) }, [])
  useEffect(() => { if (!ready) return
    const run = () => { const c = syncNow(); if (c) notify(tr('revDue'), nf(c) + ' ' + tr('revBody')) }
    run(); const id = setInterval(run, 60000); return () => clearInterval(id) }, [ready])
  // Tell the user at once when the load came from the backup, or when the file is newer than this app.
  useEffect(() => { const b = boot.current; if (!b || !ready) return
    if (b.recovered) warn(tr('restored'), tr('restoredSub'))
    if (b.newer) warn(tr('newer'), tr('newerSub')) }, [ready])
  useEffect(() => { const h = document.documentElement, dark = S.cfg.theme == 'dark'; h.classList.toggle('dark', dark); h.lang = S.cfg.lang; h.dir = S.cfg.lang == 'fa' ? 'rtl' : 'ltr'
    window.api?.theme(dark) }, [S.cfg.theme, S.cfg.lang])
  // Never leave a change only in memory: flush on hide/close and when the window loses focus.
  // The desktop shell asks before closing: the last change reaches the file, then the window goes.
  useEffect(() => { const off = window.api?.onCloseRequest?.(() => flush())
    return () => { off?.then?.(un => un?.()) } }, [])
  useEffect(() => { const onHide = () => { if (document.visibilityState == 'hidden') flush() }
    window.addEventListener('beforeunload', flush); window.addEventListener('pagehide', flush)
    window.addEventListener('blur', flush); document.addEventListener('visibilitychange', onHide)
    return () => { flush()
      window.removeEventListener('beforeunload', flush); window.removeEventListener('pagehide', flush)
      window.removeEventListener('blur', flush); document.removeEventListener('visibilitychange', onHide) } }, [])
  const [pageName, setPageName] = useState('')
  useEffect(() => { document.title = P.run ? fmt(P.left) + ' · Focus Recall' : (pageName ? pageName + ' - Focus Recall' : 'Focus Recall') }, [P.run, P.left, pageName])
  // The OS window title follows: in Tauri the native title bar shows this text, in the browser the tab does.
  useEffect(() => { window.api?.win?.setTitle?.(document.title) }, [P.run, P.left, pageName])
  // The countdown shows on the taskbar too: a line that fills on the button. A paused or
  // finished timer sends "stop", so the line goes away.
  useEffect(() => { window.api?.focusBar?.({ secs: P.left, total: dur(P.m), run: P.run }) }, [P.run, P.left, P.m])
  return <Ctx.Provider value={{ S, up, P, tr, nf, fd, fmt, ttl, num: parseNum, fa: S.cfg.lang == 'fa', ready, syncNow, notify, setMode, toggle, next, setDur, setTask, dur, setStatus, setTag, setQuad, toggleStage, exportData, importData, setPageName, restoreBackup, quickAdd, dailyBackup }}>{children}</Ctx.Provider>
}
