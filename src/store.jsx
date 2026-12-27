import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { L } from './i18n'
import { useOptionalToast } from './components/ui/toast'
import { dbMode, dbLoad, dbSave } from './db'
import { leafOf, leafName, pickedTitle, titleWithBook } from './lib/books'
import { normalizeFc } from './flashcards/store/model'
import { REPEATS, repeatClone } from './lib/quickadd'
import { migrateGoalKeys } from './lib/periods'
import {
  DEFAULT_LADDER, DEFAULT_CATCH_CAP, DEFAULT_FSRS, RETURN_GAP,
  normCfg, newItemFields, stepOf,
  migrateItems, catchupQueue, planCatchup, reviewItem,
} from './lib/scheduler'
// The default ladder stays exported as INT so the older review marks keep one source.
export const INT = DEFAULT_LADDER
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
// Version 4 adds the selectable review method (FSRS or ladder), method states and the review log.
export const VERSION = 4
const parse = raw => { if (!raw || typeof raw != 'string') return null
  try { const s = JSON.parse(raw); return s && typeof s == 'object' && !Array.isArray(s) ? s : null } catch { return null } }
const rawGet = k => { try { return localStorage.getItem(k) } catch { return null } }
const isObj = x => !!x && typeof x == 'object' && !Array.isArray(x)
const asRows = x => (Array.isArray(x) ? x.filter(isObj) : [])
// The shell writes rows into SQLite by id, so every stored row needs one. Legacy
// data occasionally lost an id or repeated one; repair it here instead of letting
// the row quietly disappear during the next write.
const withIds = rows => { const seen = new Set()
  return rows.map(r => { let id = r.id
    const key = id == null ? '' : String(id)
    if (!key || seen.has(key)) id = uid()
    seen.add(String(id))
    return id === r.id ? r : { ...r, id } }) }
// A backup/import must be structurally safe before it replaces the live state.
// Arrays of rows, the maps and the small settings objects are the parts that
// would otherwise be spread into the UI unchecked and crash on first render.
const validImport = s => {
  if (!isObj(s) || !['tasks', 'items', 'plan', 'log', 'goals', 'routines', 'books', 'boxes', 'notes', 'reviewLog', 'fc'].some(k => k in s)) return false
  for (const k of ['tasks', 'items', 'log', 'books', 'boxes', 'notes', 'reviewLog']) if (k in s && !Array.isArray(s[k])) return false
  for (const k of ['plan', 'goals', 'cfg', 'pomo', 'ui', 'catchup']) if (k in s && !isObj(s[k])) return false
  if ('routines' in s) {
    if (!isObj(s.routines)) return false
    if ('am' in s.routines && !Array.isArray(s.routines.am)) return false
    if ('pm' in s.routines && !Array.isArray(s.routines.pm)) return false
  }
  for (const k of ['tasks', 'items', 'log', 'books', 'boxes', 'notes', 'reviewLog']) if (k in s && s[k].some(row => !isObj(row))) return false
  if ('fc' in s && s.fc != null && !isObj(s.fc)) return false
  if ('plan' in s && Object.values(s.plan).some(v => !isObj(v))) return false
  if ('goals' in s && Object.values(s.goals).some(v => !isObj(v))) return false
  if ('v' in s && !Number.isFinite(+s.v)) return false
  return true
}
// New users follow Windows: light or dark comes from the system until they pick in the app.
const systemTheme = () => { try { return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light' } catch { return 'dark' } }
const shape = s => {
  s = isObj(s) ? s : {}
  const sourceCfg = isObj(s.cfg) ? s.cfg : {}
  const cfg = { theme: systemTheme(), lang: 'fa', sound: true, autostart: false, quick: true, backupAt: '',
    catchCap: DEFAULT_CATCH_CAP, ladder: DEFAULT_LADDER.slice(), reviewMethod: 'fsrs',
    fsrs: { ...DEFAULT_FSRS, weights: null }, firstReviewDelayDays: 1,
    lastSeen: '', returnAt: '', returnDays: 0, ...sourceCfg }
  const rc = normCfg(cfg)
  cfg.reviewMethod = rc.reviewMethod; cfg.fsrs = rc.fsrs; cfg.ladder = rc.ladder
  cfg.firstReviewDelayDays = rc.firstReviewDelayDays; cfg.catchCap = rc.catchCap
  const base = { tasks: [], books: [], items: [], log: [], reviewLog: [], plan: {}, routines: { am: [], pm: [] }, goals: {}, boxes: [], notes: [], fc: null, ...s,
    // How many missed reviews were caught up on a day: `day` is the day, `n` the count. The cap
    // itself is a setting, so a user can raise it for a heavy backlog.
    catchup: { day: '', n: 0, ...(isObj(s.catchup) ? s.catchup : {}) },
    cfg, pomo: { f: 25, s: 5, l: 15, ...(isObj(s.pomo) ? s.pomo : {}) }, ui: { page: '', ...(isObj(s.ui) ? s.ui : {}) },
    v: Math.max(VERSION, Number.isFinite(+s.v) ? Math.floor(+s.v) : 0) }
  base.tasks = withIds(asRows(base.tasks))
  base.books = withIds(asRows(base.books))
  base.items = withIds(asRows(base.items))
  base.boxes = withIds(asRows(base.boxes))
  base.notes = withIds(asRows(base.notes))
  base.log = asRows(base.log)
  base.reviewLog = asRows(base.reviewLog)
  base.plan = Object.fromEntries(Object.entries(isObj(base.plan) ? base.plan : {}).filter(([, p]) => isObj(p)))
  base.goals = Object.fromEntries(Object.entries(migrateGoalKeys(base.goals)).map(([k, g]) => [k, { ...g, items: withIds(asRows(g.items)) }]))
  base.routines = { am: withIds(asRows(s.routines?.am)), pm: withIds(asRows(s.routines?.pm)) }
  base.fc = normalizeFc(base.fc)
  // Migration: old items get the new review fields, and their old marks stay in `done`.
  base.items = migrateItems(base.items, cfg)
  return base
}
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
  const [S, setS] = useState(() => {
    // Desktop starts from the SQLite file. Reading localStorage first would briefly
    // apply browser-preview settings/timers and could even lock the UI because a
    // stale localStorage copy looks newer than the real data.
    if (dbMode) { boot.current = null; good.current = null; return shape({}) }
    const b = boot.current = readData(); good.current = b.raw; return b.s
  })
  const sref = useRef(S); sref.current = S
  const [locked, setLocked] = useState(!!boot.current?.newer)
  const lockedRef = useRef(!!boot.current?.newer)
  const [loadFailed, setLoadFailed] = useState(false)
  const loadFailedRef = useRef(false)
  const [day, setDay] = useState(() => today())
  useEffect(() => { const id = setInterval(() => { const d = today(); setDay(prev => prev === d ? prev : d) }, 30000)
    return () => clearInterval(id) }, [])
  const saving = useRef(null)
  // Without the desktop shell the read is synchronous, so the browser preview and the tests see data at once.
  const readyRef = useRef(!dbMode), [ready, setReady] = useState(!dbMode)
  const toast = useOptionalToast()
  const dup = useRef(false)
  // In-app confirmation: the app asks with its own dialog, not the browser prompt.
  const [confirmAsk, setConfirmAsk] = useState(null)
  const ask = o => new Promise(resolve => setConfirmAsk({ ...o, resolve }))
  const answerConfirm = ok => { const c = confirmAsk; setConfirmAsk(null); c?.resolve?.(!!ok) }
  const warn = (title, sub) => toast?.toast({ title, description: sub, variant: 'error', duration: 9000 })
  const save = (k, t) => { try { localStorage.setItem(k, t); return true } catch { return false } }
  // Desktop shell: the payload comes from the SQLite file, read once before the screens render.
  useEffect(() => { if (!dbMode) return
    let dead = false
    dbLoad().then(r => {
      if (dead) return
      if (r?.error) { loadFailedRef.current = true; setLoadFailed(true); readyRef.current = true; return setReady(true) }
      const legacy = r?.data ? null : readData()
      const s = shape(r?.data || legacy?.s || {})
      const t = JSON.stringify(s)
      boot.current = r?.data ? { recovered: !!r.recovered, newer: (r.version || 0) > VERSION } : { recovered: !!legacy?.recovered, newer: (legacy?.s?.v || 0) > VERSION }
      lockedRef.current = !!boot.current?.newer
      setLocked(!!boot.current?.newer)
      sref.current = s; setS(s); good.current = r?.raw || null
      readyRef.current = true; setReady(true)
      // First run on the new store: seed the file (this is also the one-time move out of localStorage).
      if (!r?.raw && !boot.current?.newer) dbSave(t, today()).then(x => { if (x?.ok) good.current = t }, () => {})
    }, () => { if (!dead) { readyRef.current = true; setReady(true) } })
    return () => { dead = true } }, [])
  // The write itself: the version field rides along, the previous good payload rolls into the backup,
  // and a refused write warns instead of pretending it saves. One write is in flight at a
  // time, and it keeps re-reading the latest state until what is on disk matches it.
  const write = (_now = false) => { timer.current = 0
    if (!dirty.current) return Promise.resolve(true)
    if (!readyRef.current || lockedRef.current) return Promise.resolve(false)
    if (saving.current) return saving.current
    const fail = () => { dirty.current = true
      if (!dup.current) { dup.current = true; warn(tr('saveFailed'), tr('saveFailedSub')) } }
    const run = async () => {
      while (true) {
        if (!dirty.current) return true
        if (!readyRef.current || lockedRef.current) return false
        const t = JSON.stringify({ ...sref.current, v: Math.max(VERSION, +sref.current.v || 0) })
        if (t == good.current) { dirty.current = false; return true }
        let ok
        try {
          if (dbMode) { const r = await dbSave(t, today()); ok = !!r?.ok }
          else { if (good.current) save(BAK, good.current); ok = save(KEY, t) }
        } catch { ok = false }
        if (!ok) { fail(); return false }
        good.current = t; dup.current = false
        // A newer edit could have landed while this write was in flight. Keep the
        // payload dirty and write the latest state before ever reporting success.
        const latest = JSON.stringify({ ...sref.current, v: Math.max(VERSION, +sref.current.v || 0) })
        if (latest == t) { dirty.current = false; return true }
      }
    }
    let p
    p = run().finally(() => { if (saving.current === p) saving.current = null })
    saving.current = p
    return p }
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
  // Force a snapshot right now. In the desktop build that is the previous good payload in
  // SQLite; without the shell it is the browser's localStorage daily copy.
  const snapshotBackup = async () => { try {
    if (!good.current) return false
    if (dbMode && window.api?.db?.snapshot) {
      const r = await window.api.db.snapshot(today())
      return !!r?.ok
    }
    return save(DAILYBK, good.current)
  } catch { return false } }
  const dailyBackup = async () => { if (lockedRef.current) return false
    const t = today()
    if (sref.current.cfg.backupAt == t) return true
    if (!good.current) return false
    if (!await snapshotBackup()) return false
    const n = structuredClone(sref.current); n.cfg.backupAt = t
    commit(n)
    return true }
  useEffect(() => { if (ready && !locked && !loadFailed) dailyBackup() }, [ready, locked, loadFailed])
  const restoreBackup = async () => { const raw = (() => { try { return dbMode && window.api?.db?.backup ? null : localStorage.getItem(DAILYBK) } catch { return null } })()
    if (lockedRef.current) { warn(tr('newer'), tr('newerSub')); return false }
    const b = raw || (dbMode && window.api?.db?.backup ? await window.api.db.backup() : '')
    const text = typeof b == 'string' ? b : b?.json || ''
    if (!text) { warn(tr('bakFail'), ''); return false }
    const s = parse(text); if (!s || !validImport(s)) { warn(tr('bakFail'), ''); return false }
    if (+s.v > VERSION) { warn(tr('newer'), tr('newerSub')); return false }
    if (!await ask({ title: tr('restoreBackup'), body: tr('bakWillReplace'), ok: tr('restoreBackup') })) return false
    if (!await flush()) return false
    if (!await snapshotBackup()) return false
    const n = shape(s)
    if (!await commit(n, true)) return false
    syncNow()
    if (!await flush()) return false
    notify(tr('bakDone'), ''); return true }
  // Quick capture from the global shortcut: an unclassified task, no questions asked.
  const quickAdd = title => { const text = String(title || '').trim(); if (!text) return false
    up(s => { s.tasks.push({ id: uid(), title: text, q: 'drop', due: '', src: '', done: false }) }); flush(); return true }
  // The quick-capture switch: register or unregister Ctrl+Shift+Space in Rust at once.
  // Runs on load and on every change, so the saved choice is what Windows has.
  useEffect(() => { if (!ready || locked || loadFailed) return
    window.api?.setQuickCapture?.(S.cfg.quick !== false) }, [ready, S.cfg.quick, locked, loadFailed])
  // The login-start switch: keep the Windows setting in step with the saved choice.
  useEffect(() => {
    if (!ready || locked || loadFailed) return
    window.api?.setAutostart?.(!!S.cfg.autostart)
  }, [ready, S.cfg.autostart, locked, loadFailed])
  // ---- JSON backup: export writes a file, import replaces everything ----
  const exportData = async () => { const text = JSON.stringify({ ...sref.current, v: Math.max(VERSION, +sref.current.v || 0) }, null, 2)
    try { if (window.api?.saveJson) { if (!await window.api.saveJson('focus-recall-' + today() + '.json', text)) return false }
      else { const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })), a = document.createElement('a')
        a.href = url; a.download = 'focus-recall-' + today() + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000) }
      notify(tr('exportDone'), tr('exportSub')); return true
    } catch { warn(tr('exportFail'), tr('exportFailSub')); return false } }
  const importData = async () => { let raw
    try { raw = window.api?.openJson ? await window.api.openJson() : await pickFile() } catch { raw = '' }
    if (!raw) return false
    if (lockedRef.current) { warn(tr('newer'), tr('newerSub')); return false }
    const s = parse(raw)
    if (!s || !validImport(s)) { warn(tr('importFail'), tr('importFailSub')); return false }
    if (+s.v > VERSION) { warn(tr('newer'), tr('newerSub')); return false }
    if (!await ask({ title: tr('importJson'), body: tr('importConfirm'), ok: tr('importJson') })) return false
    if (!await flush()) { warn(tr('saveFailed'), tr('saveFailedSub')); return false }
    if (!await snapshotBackup()) { warn(tr('saveFailed'), tr('saveFailedSub')); return false }
    const n = shape(s); n.cfg.backupAt = today()
    if (!await commit(n, true)) return false
    syncNow()
    if (!await flush()) return false
    notify(tr('importDone'), tr('importDoneSub')); return true }
  const up = (fn, now = false) => { const n = structuredClone(sref.current); fn(n); return commit(n, now) }
  // Flashcards live in the same payload: replace the whole `fc` after an import, or
  // edit it in place. A flashed import commits once, so a failure writes nothing.
  const setFc = (fc, now = false) => { const n = structuredClone(sref.current)
    n.fc = normalizeFc(fc); return commit(n, !!now) }
  const upFc = (fn, now = false) => up(n => { const fc = n.fc || {}; fn(fc); n.fc = fc }, now)
  // A finished study/practice task becomes a reading, so its reviews get scheduled on their own.
  // When the task named a book unit, the reading lands on that unit, so the book's structure advances.
  const logReading = (n, x) => { if (x.src || !TAGS.includes(x.tag)) return false
    const b = x.book ? (n.books || []).find(y => y.id == x.book) : null, l = b ? leafOf(b, x.unit) : null
    const when = today(), fields = newItemFields(when, n.cfg)
    if (l) { if (n.items.some(i => i.book == b.id && i.unit == l.key)) return false
      n.items.push({ id: uid(), book: b.id, unit: l.key, title: leafName(b, l, tr, nf), page: l.pages || '', date: when, min: 0, tag: x.tag, ...fields }); return true }
    const title = x.title || pickedTitle(b, x.unit, tr, nf)
    if (!title || n.items.some(i => i.title == title)) return false
    n.items.push({ id: uid(), title, date: when, tag: x.tag, ...fields }); return true }
  const setStatus = (id, s) => { let logged = false
    if (s == 'done' && sref.current.tasks.some(t => t.id == id && t.src == 'review')) return
    up(n => { const x = n.tasks.find(t => t.id == id); if (!x) return
      const wasDone = statusOf(x) == 'done'
      x.status = s; x.done = s == 'done'; x.doneAt = x.done ? (x.doneAt || today()) : ''
      if (x.src && x.stage != null) { const it = n.items.find(i => i.id == x.item); if (it) it.done[x.stage] = x.done }
      if (x.done) logged = logReading(n, x)
      // Recurring tasks have one open occurrence at a time. Every occurrence shares a
      // series id, so checking the same task twice can never spawn a second copy.
      if (!wasDone && x.done && !x.src && REPEATS.includes(x.repeat)) {
        const series = x.repeatSeries || x.id
        x.repeatSeries = series
        if (!n.tasks.some(t => t.id != x.id && !t.done && (t.repeatSeries || t.id) == series)) {
          const next = repeatClone(x, uid(), today())
          next.repeatSeries = series
          n.tasks.push(next)
        }
      } })
    if (logged) { notify(tr('readAdded'), tr('readAddedSub')); syncNow() } }
  const setTag = (id, tag) => { let logged = false
    up(n => { const x = n.tasks.find(t => t.id == id); if (!x) return; x.tag = tag
      if (x.done) logged = logReading(n, x) })
    if (logged) { notify(tr('readAdded'), tr('readAddedSub')); syncNow() } }
  const setQuad = (id, v) => up(s => { const x = s.tasks.find(t => t.id == id); if (x && !x.src && QUADS.includes(v)) x.q = v })
  // ---------------- Spaced repetition ----------------
  // Record a grade (1 forgot, 2 hard, 3 good, 4 easy) for one study item. The pure
  // computeNextReview does the math; here we store the result, drop the current review
  // task, count it against today's catch-up cap and let syncNow create the next review.
  const gradeReview = (itemId, grade) => {
    up(n => { const it = n.items.find(x => x.id == itemId); if (!it) return
      const d = today(), late = it.due && it.due < d
      const res = reviewItem(it, grade, n.cfg, new Date())
      Object.assign(it, res.item)
      if (!Array.isArray(n.reviewLog)) n.reviewLog = []
      n.reviewLog.push(res.log)
      // Keep completed tasks as history; only the open review task of this item goes away.
      n.tasks = n.tasks.filter(t => t.done || !(t.src == 'review' && t.item == it.id))
      if (late) { const cu = n.catchup || {}
        n.catchup = { day: d, n: (cu.day == d ? +cu.n || 0 : 0) + 1 } } })
    syncNow() }
  // A mark clicked in the Reading view counts as a "good" review. A done rung is not
  // cleared by hand: the next grade is what changes the schedule and the history.
  const toggleStage = (itemId, i) => {
    const it = sref.current.items.find(x => x.id == itemId); if (!it) return
    if (stepOf(it, normCfg(sref.current.cfg).ladder) > i) return
    if ((it.done || [])[i]) return
    gradeReview(itemId, 3) }
  const fa = () => sref.current.cfg.lang == 'fa'
  const tr = k => (L[sref.current.cfg.lang] || L.en)[k] || k
  const nf = x => fa() ? String(x).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]) : String(x)
  const fd = s => new Date(s + 'T00:00').toLocaleDateString(fa() ? 'fa-IR-u-ca-persian' : 'en-US', { month: 'short', day: 'numeric' })
  const fmt = s => nf(String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'))
  const ttl = x => { if (!x.src) return x.title
    const it = sref.current.items.find(i => i.id == x.item)
    if (!it) return tr('review')
    // A book reading shows its book name too, so "درس ۷" is clear on its own.
    // titleWithBook keeps the book break (—) apart from the unit break (·).
    const book = it.book ? (sref.current.books || []).find(b => b.id == it.book) : null
    const name = titleWithBook(book?.title, it.title || '')
    // Old completed review tasks carry a stage index; new ones show the step (ladder) or interval (FSRS).
    if (x.stage != null) return `${tr('review')}: ${name} (${tr('day')} ${nf(INT[x.stage] || 0)})`
    const c = normCfg(sref.current.cfg)
    if (c.reviewMethod === 'ladder') return `${tr('review')}: ${name} (${tr('revStep')} ${nf(stepOf(it, c.ladder) + 1)} · ${tr('day')} ${nf(it.intervalDays || 0)})`
    return `${tr('review')}: ${name} (${tr('day')} ${nf(it.intervalDays || 1)})` }
  const beep = () => { if (!sref.current.cfg.sound) return; try { const c = new (window.AudioContext || window.webkitAudioContext)(), n = c.currentTime
    ;[880, 1100, 1320].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(), a = n + i * .25; o.frequency.value = f; o.connect(g); g.connect(c.destination)
      g.gain.setValueAtTime(.001, a); g.gain.exponentialRampToValueAtTime(.3, a + .02); g.gain.exponentialRampToValueAtTime(.001, a + .3); o.start(a); o.stop(a + .32) }) } catch {} }
  const notify = (title, body) => { beep(); toast?.toast({ title, description: body }) }
  // Auto-import: each study item has one due review task, created when its dueDate arrives.
  // Overdue reviews are capped per day and the rest is spread over the next days (nothing is dropped).
  const syncNow = () => {
    const n = structuredClone(sref.current), d = today()
    const cfg = normCfg(n.cfg), cap = cfg.catchCap
    const cu = n.catchup || { day: '', n: 0 }, doneToday = cu.day == d ? (+cu.n || 0) : 0
    const returnEnd = n.cfg.returnAt && +n.cfg.returnDays > 0 ? addDays(n.cfg.returnAt, +n.cfg.returnDays) : ''
    const spreadDays = returnEnd && n.cfg.returnAt <= d && d < returnEnd ? Math.max(1, diff(returnEnd, d)) : 0
    const queue = catchupQueue(n, d, cfg)
    const planned = planCatchup(queue, d, { cap, doneToday, spreadDays })
    const dayOf = new Map(planned.map(r => [r.item.id, r.day]))
    const want = new Map()
    for (const it of n.items || []) {
      if (!it || !it.due || it.due > d) continue
      const id = `rev-${it.id}`
      want.set(id, { id, title: '', q: 'do', due: dayOf.get(it.id) || d, src: 'review', item: it.id, done: false })
    }
    let changed = 0, dueNow = 0
    const beforeLen = n.tasks.length
    // Open review tasks exist only for the current cycle. A finished review task is kept
    // as history while the item is not due, but once the next cycle starts it is replaced
    // by a fresh open task. Its existence must never block the next review forever.
    n.tasks = n.tasks.filter(t => t.src != 'review' || (t.done ? !want.has(t.id) : want.has(t.id)))
    if (n.tasks.length != beforeLen) changed++
    for (const [id, task] of want) {
      const ex = n.tasks.find(t => t.id == id && !t.done)
      if (ex) { if (ex.due != task.due) { ex.due = task.due; changed++ } }
      else {
        n.tasks.push(task); changed++; if (task.due <= d) dueNow++
      }
    }
    // Freeze the task names/statuses of each finished day. History must not
    // change just because a task is renamed, reopened or deleted later.
    for (const [k, p] of Object.entries(n.plan || {})) {
      if (!p || !isObj(p) || p.snap || k >= d) continue
      const findTask = id => n.tasks.find(t => t.id == id)
      const doneOn = t => !!t?.done && (!t.doneAt || t.doneAt == k)
      p.snap = {
        frog: p.frog ? (() => { const t = findTask(p.frog); return { id: p.frog, title: t?.title || '', done: doneOn(t) } })() : null,
        mits: (p.mits || []).filter(Boolean).map(id => { const t = findTask(id); return { id, title: t?.title || '', done: doneOn(t) } }),
      }
      changed++
    }
    if (changed) commit(n, true)
    return dueNow }
  // ---- Pomodoro ----
  const dur = m => sref.current.pomo[m] * 60
  const [P, setP] = useState({ m: 'f', run: false, left: S.pomo.f * 60, task: '', n: 0 }), pref = useRef(P); pref.current = P
  const endRef = useRef(0)
  const saveTimer = p => up(s => { s.timer = { m: p.m, run: !!p.run, left: Math.max(0, Math.round(+p.left || 0)),
    endAt: p.run ? endRef.current : 0, task: p.task || '', n: +p.n || 0 } })
  // In the desktop build the initial S is only a placeholder; the saved durations arrive
  // after dbLoad. Rebuild the first timer once so a 50-minute focus session does not start
  // showing (and running) for 25 minutes.
  const pBoot = useRef(false)
  useEffect(() => {
    if (!ready || pBoot.current) return
    pBoot.current = true
    const saved = sref.current.timer
    if (!saved || !['f', 's', 'l'].includes(saved.m)) {
      setP({ m: 'f', run: false, left: sref.current.pomo.f * 60, task: '', n: 0 })
      return
    }
    const end = +saved.endAt || 0, now = Date.now()
    const running = !!saved.run && end > now
    const expired = !!saved.run && end <= now
    const task = saved.task && sref.current.tasks.some(t => t.id == saved.task) ? saved.task : ''
    if (running) endRef.current = end
    setP({ m: saved.m, run: running,
      left: running ? Math.max(0, Math.ceil((end - now) / 1000)) : expired ? Math.max(60, dur(saved.m)) : Math.max(0, Math.round(+saved.left || 0)),
      task, n: Math.max(0, +saved.n || 0) })
  }, [ready])
  const setMode = m => { const next = { ...pref.current, m, run: false, left: dur(m) }; setP(next); saveTimer(next) }
  // Starting a session on a task moves it to "in progress" — no manual board step
  const toggle = () => { const p = pref.current
    if (p.run) { const next = { ...p, run: false, left: Math.max(0, Math.ceil((endRef.current - Date.now()) / 1e3)) }
      setP(next); saveTimer(next) }
    else { if (p.task) up(x => { const t = x.tasks.find(y => y.id == p.task); if (t && statusOf(t) == 'todo') { t.status = 'doing'; t.done = false; t.doneAt = '' } })
      endRef.current = Date.now() + p.left * 1e3; const next = { ...p, run: true }; setP(next); saveTimer(next) } }
  const next = (advance = true) => { const p = pref.current
    let nextState
    if (p.m == 'f') { const n = p.n + (advance ? 1 : 0), m = n % 4 ? 's' : 'l'; nextState = { ...p, n, m, run: false, left: dur(m) } }
    else nextState = { ...p, m: 'f', run: false, left: dur('f') }
    setP(nextState); saveTimer(nextState) }
  const finish = () => { const p = pref.current
    if (p.m == 'f') { up(x => x.log.push({ d: today(), min: x.pomo.f, task: p.task })); notify(tr('fDone'), tr('brk')); next(true)
    } else { notify(tr('bDone'), tr('back')); next(false) } }
  // Persian digits are what the user sees and types, so parse them back to numbers
  const parseNum = v => parseInt(String(v).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)), 10) || 0
  const setDur = (k, v) => { if (pref.current.run) return
    up(x => { x.pomo[k] = Math.min(120, Math.max(1, parseNum(v) || x.pomo[k])) }); const p = pref.current; if (p.m == k) { const next = { ...p, left: dur(k) }; setP(next); saveTimer(next) } else saveTimer(p) }
  const setTask = id => { const next = { ...pref.current, task: id }; setP(next); saveTimer(next) }
  // Closing the app pauses a running session at its current second, so reopening
  // it later continues from the same point instead of losing the session.
  const closeFlush = () => { if (lockedRef.current || loadFailedRef.current) return true
    const p = pref.current
    if (p.run) { const left = Math.max(0, Math.ceil((endRef.current - Date.now()) / 1e3))
      const next = { ...p, run: false, left }; setP(next); saveTimer(next) }
    return flush() }
  useEffect(() => { const id = setInterval(() => { const p = pref.current; if (!p.run) return
    const left = Math.max(0, Math.ceil((endRef.current - Date.now()) / 1e3)); if (left <= 0) finish(); else if (left != p.left) setP({ ...p, left }) }, 250); return () => clearInterval(id) }, [])
  useEffect(() => { if (!ready || locked || loadFailed) return
    const run = () => { const c = syncNow(); if (c) notify(tr('revDue'), nf(c) + ' ' + tr('revBody')) }
    run(); const id = setInterval(run, 60000); return () => clearInterval(id) }, [ready, locked, loadFailed])
  // ---- Return mode: after a long break, offer to spread the overdue reviews ----
  const seenOnce = useRef(false), [returnInfo, setReturnInfo] = useState(null)
  useEffect(() => { if (!ready || locked || loadFailed || seenOnce.current) return; seenOnce.current = true
    const s = sref.current, d = today(), last = s.cfg.lastSeen
    const gap = last ? diff(d, last) : 0
    const q = catchupQueue(s, d, normCfg(s.cfg))
    if (gap >= RETURN_GAP && q.length) setReturnInfo({ count: q.length, gap })
    if (last != d) up(x => { x.cfg.lastSeen = d })
  }, [ready, locked, loadFailed])
  const setReturnSpread = days => { const D = Math.max(1, Math.min(60, Math.round(+days) || 1))
    up(s => { s.cfg.returnAt = today(); s.cfg.returnDays = D })
    setReturnInfo(null); syncNow() }
  const dismissReturn = () => setReturnInfo(null)
  // Tell the user at once when the load came from the backup, or when the file is newer than this app.
  useEffect(() => { const b = boot.current; if (!b || !ready) return
    if (b.recovered) warn(tr('restored'), tr('restoredSub'))
    if (b.newer) warn(tr('newer'), tr('newerSub'))
    if (loadFailed) warn(tr('saveFailed'), tr('saveFailedSub')) }, [ready, loadFailed])
  useEffect(() => { const h = document.documentElement, dark = S.cfg.theme == 'dark'; h.classList.toggle('dark', dark); h.lang = S.cfg.lang; h.dir = S.cfg.lang == 'fa' ? 'rtl' : 'ltr'
    window.api?.theme(dark) }, [S.cfg.theme, S.cfg.lang])
  // Never leave a change only in memory: flush on hide/close and when the window loses focus.
  // The desktop shell asks before closing: the last change reaches the file, then the window goes.
  useEffect(() => { const off = window.api?.onCloseRequest?.(() => closeFlush())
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
  if (dbMode && !ready) return (
    <div className="grid h-screen place-items-center bg-background p-6 text-center text-sm text-muted-foreground">
      <span>{tr('loading')}</span>
    </div>)
  if (loadFailed || locked) return (
    <div className="grid h-screen place-items-center bg-background p-6 text-center">
      <div className="max-w-md space-y-3">
        <h1 className="text-xl font-semibold">{tr(loadFailed ? 'saveFailed' : 'newer')}</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">{tr(loadFailed ? 'saveFailedSub' : 'newerSub')}</p>
        <button type="button" onClick={() => exportData()}
          className="rounded-[12px] bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
          {tr('exportJson')}
        </button>
      </div>
    </div>)
  return <Ctx.Provider value={{ S, up, P, tr, nf, fd, fmt, ttl, num: parseNum, fa: S.cfg.lang == 'fa', ready, day, syncNow, notify, setMode, toggle, next, setDur, setTask, dur, setStatus, setTag, setQuad, toggleStage, gradeReview, returnInfo, setReturnSpread, dismissReturn, exportData, importData, setPageName, restoreBackup, quickAdd, dailyBackup, setFc, upFc, ask, confirmAsk, answerConfirm }}>{children}</Ctx.Provider>
}
