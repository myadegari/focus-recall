// Quick-add text syntax and repeat rules after Box (pixeler/Box
// quickTaskParser + lib/recurrence), fitted to this app. Standalone on
// purpose (no store import) so the store can use it without a cycle:
// «گزارش امروز ! ~۳۰د #مطالعه» → title «گزارش», due today, quad «delegate»,
// est 30, labels «مطالعه». Keywords are Persian first, English second.
const FA_DIGITS = { '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9' }
const ascii = s => String(s).replace(/[۰-۹]/g, d => FA_DIGITS[d] ?? d)

const iso = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
export const addDaysISO = (s, n) => { const d = new Date(s + 'T00:00'); d.setDate(d.getDate() + n); return iso(d) }

// days: 0 = today, 1 = tomorrow, 2 = day after
const DATE_WORDS = [
  [/(امروز|today)/i, 0],
  [/(پس‌فردا|پس فردا|day after tomorrow)/i, 2],
  [/(فردا|tomorrow)/i, 1],
]

/**
 * Parse one composer line. Fields the user did not type stay undefined, so
 * the chips picked in the composer keep working as the fallback.
 */
export function parseQuickAdd(raw, todayStr) {
  let text = String(raw || '').trim()
  let due, quad, est, tod, time, loc
  const labels = []

  // #برچسب — Box tags. Here they become free labels; «مطالعه»/«تمرین» also map to the study/practice tag.
  text = text.replace(/#([\u0600-\u06FFa-zA-Z0-9_-]+)/g, (_, tag) => {
    if (tag && !labels.includes(tag)) labels.push(tag)
    return ' '
  })

  // mentioned time: ساعت ۱۰:۳۰ · 10:30 (به‌جز داخل ~۳۰د). ساعتِ تنها برای رویداد هم کار می‌کند.
  text = text.replace(/(?:ساعت\s*)?([0-9۰-۹]{1,2}):([0-9۰-۹]{2})(?![0-9۰-۹])/g, (_, h, m) => {
    const hh = parseInt(ascii(h), 10), mm = parseInt(ascii(m), 10)
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) time = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0')
    return ' '
  })

  // time of day (Box time_of_day): صبح · عصر · شب · @صبح · ظهر
  if (/(?:^|\s)@?(صبح|morning)(?=\s|$)/i.test(text)) tod = 'morning'
  else if (/(?:^|\s)@?(عصر|شب|evening)(?=\s|$)/i.test(text)) tod = 'evening'
  else if (/(?:^|\s)@?(ظهر|بعدازظهر|طول روز|day)(?=\s|$)/i.test(text)) tod = 'day'
  text = text.replace(/(?:^|\s)@?(صبح|عصر|شب|ظهر|بعدازظهر|طول روز|morning|evening|day)(?=\s|$)/gi, ' ')
  if (tod == 'morning' && !time) time = '09:00'
  if (tod == 'evening' && !time) time = '18:00'

  // ~30m · ~۳۰د · ~1h · ~۲س — duration in minutes. Longest units first so
  // "30min" does not match "m" and leave "in" in the title.
  text = text.replace(/~([0-9۰-۹]+)\s*(minutes?|mins?|min|hours?|hr|h|m|دقیقه|د|ساعت|س)?/gi, (_, num, unit) => {
    const n = parseInt(ascii(num), 10)
    if (Number.isFinite(n) && n > 0) est = /^(h|hr|hours?|ساعت|س)$/i.test(unit || '') ? n * 60 : n
    return ' '
  })

  // !!! / !فوری → do · !! / !مهم → plan · ! → delegate (Box priority 3/2/1, mapped to the quads)
  const bang = (re, q) => { if (re.test(text)) { quad = q; text = text.replace(re, ' ') } }
  bang(/(?:^|\s)(?:!!!|!فوری)(?=\s|$)/, 'do')
  if (!quad) bang(/(?:^|\s)(?:!!|!مهم)(?=\s|$)/, 'plan')
  if (!quad) bang(/(?:^|\s)!(?=\s|$)/, 'delegate')

  // @امروز · فردا · پس‌فردا (and the English words)
  for (const [re, days] of DATE_WORDS) {
    const hit = new RegExp(`(?:^|\\s)@?${re.source}(?=\\s|$)`, 'i')
    if (hit.test(text)) { due = addDaysISO(todayStr, days); text = text.replace(new RegExp(`(?:^|\\s)@?${re.source}(?=\\s|$)`, 'gi'), ' '); break }
  }

  // @مکان دفتر · @دفتر — location last, so @امروز and @صبح are not swallowed
  // as a location before the date and time-of-day parsers can see them.
  text = text.replace(/@([^\s@#]+)/g, (_, word) => { if (word && !loc) loc = word; return ' ' })

  return { title: text.replace(/\s+/g, ' ').trim(), due, quad, est, labels, tod, time, loc }
}

// ---- Repeats (Box recurrence_rule), the simple set this app can show honestly ----
export const REPEATS = ['daily', 'weekly', 'monthly', 'yearly']

const shiftMonth = (s, months) => {
  const d = new Date(s + 'T00:00'), day = d.getDate()
  d.setDate(1); d.setMonth(d.getMonth() + months)
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(day, last)); return iso(d)
}
const advance = (rep, s) => rep == 'daily' ? addDaysISO(s, 1)
  : rep == 'weekly' ? addDaysISO(s, 7)
  : rep == 'monthly' ? shiftMonth(s, 1)
  : rep == 'yearly' ? shiftMonth(s, 12) : s

// The next occurrence date: one step past the current due date. Once it lands
// on or before today (a long-overdue habit) it rolls one more step, so the
// new copy always has a future date and never piles up on today.
export function nextRepeatDue(rep, dueStr, todayStr) {
  if (!REPEATS.includes(rep)) return ''
  let d = advance(rep, dueStr || todayStr)
  while (d && d <= todayStr) d = advance(rep, d)
  return d
}

// A fresh copy for the next occurrence: same work, subtasks reopened, no link to reviews.
export function repeatClone(x, newId, todayStr) {
  const { src, item, stage, due, done, doneAt, status, id, ...rest } = x || {}
  return { ...rest, id: newId, due: nextRepeatDue(x.repeat, x.due, todayStr), src: '', done: false, status: 'todo', doneAt: '',
    subtasks: (x.subtasks || []).map(s => ({ ...s, id: newId + s.id, done: false })), created: todayStr }
}
