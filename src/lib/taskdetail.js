// Helpers for the Box-shaped task (description, subtasks, labels, created_at,
// box, kind, time of day, reminder, location, linked notes).
// Pure and standalone so AllTasks, Today and the store can all use them.
const trim = s => String(s || '').trim()

// Box `tag_ids`; here pending study/practice tag stays T2, free labels live apart.
export const subsOf = x => (Array.isArray(x?.subtasks) ? x.subtasks : [])
export const subsDone = x => subsOf(x).filter(s => s.done).length
export const labelsOf = x => (Array.isArray(x?.labels) ? x.labels.filter(Boolean) : [])
export const KINDS_X = ['task', 'event']
export const kindOf = x => x?.kind == 'event' ? 'event' : 'task'
export const TODS = ['anytime', 'morning', 'day', 'evening']
export const todOf = x => TODS.includes(x?.tod) ? x.tod : ''
export const notesOf = x => (Array.isArray(x?.notes) ? x.notes.filter(n => n && n.id) : [])

// New tasks created after the detail work carry a creation day, so «newest»
// can sort by it — older tasks fall back to array order (their push time).
export const createdOf = x => x?.created || x?.c || ''

// The five fields a task detail editor can change at once.
export function setTaskFields(x, fields) {
  const t = { ...x }
  if (fields.title !== undefined) t.title = trim(fields.title) || t.title
  if (fields.due !== undefined) t.due = fields.due ? String(fields.due).slice(0, 10) : ''
  if (fields.est !== undefined) { const n = parseInt(fields.est, 10); t.est = Number.isFinite(n) && n > 0 ? n : '' }
  if (fields.desc !== undefined) t.desc = trim(fields.desc)
  if (fields.labels !== undefined) t.labels = [...new Set((fields.labels || []).map(trim).filter(Boolean))].slice(0, 8)
  if (fields.subtasks !== undefined) t.subtasks = (fields.subtasks || []).filter(s => trim(s.title))
  if (fields.box !== undefined) t.box = fields.box ? String(fields.box) : ''
  if (fields.kind !== undefined) t.kind = fields.kind == 'event' ? 'event' : 'task'
  if (fields.tod !== undefined) t.tod = TODS.includes(fields.tod) ? fields.tod : ''
  if (fields.time !== undefined) { const m = String(fields.time || '').trim().match(/^(\d{1,2}):(\d{2})$/) ; t.time = m ? String(+m[1]).padStart(2,'0') + ':' + m[2] : '' }
  if (fields.remind !== undefined) t.remind = fields.remind ? String(fields.remind).slice(0, 16) : ''
  if (fields.loc !== undefined) t.loc = trim(fields.loc)
  if (fields.notes !== undefined) t.notes = [...new Map((fields.notes || []).filter(n => n && n.id).map(n => [n.id, { id: n.id, title: trim(n.title || n.body || ''), body: trim(n.body || '') }])).values()].filter(n => n.title || n.body).slice(0, 5)
  return t
}

// A Box-shaped quick-add line → a task object (minus id/src/done defaults by caller).
// Free labels that name the study/practice tags also set the T2 tag.
export function buildTask(line, fallback, todayStr, newId) {
  const title = trim(line.title) || trim(fallback.title || '')
  const labels = [...new Set((line.labels || []).map(trim).filter(Boolean))]
  const tag = T2known(labels) || fallback.tag || ''
  const out = { id: newId, title, q: line.quad || fallback.q || 'drop',
    due: line.due !== undefined ? line.due : (fallback.due || ''),
    src: '', done: false, tag, created: todayStr }
  if (line.est !== undefined) out.est = line.est
  else if (fallback.est) out.est = fallback.est
  if (labels.length) out.labels = labels
  if (fallback.desc) out.desc = fallback.desc
  if (fallback.subtasks) out.subtasks = fallback.subtasks
  if (fallback.repeat) out.repeat = fallback.repeat
  if (fallback.pin) out.pin = true
  if (fallback.book) out.book = fallback.book
  if (fallback.unit) out.unit = fallback.unit
  if (line.kind || fallback.kind) out.kind = (line.kind || fallback.kind) == 'event' ? 'event' : 'task'
  if (line.tod) out.tod = line.tod
  else if (fallback.tod) out.tod = fallback.tod
  if (line.time) out.time = line.time
  else if (fallback.time) out.time = fallback.time
  if (line.remind) out.remind = line.remind
  else if (fallback.remind) out.remind = fallback.remind
  if (line.loc) out.loc = line.loc
  else if (fallback.loc) out.loc = fallback.loc
  if (fallback.box) out.box = fallback.box
  if (fallback.notes) out.notes = [...(fallback.notes || [])]
  return out
}

const TAGWORDS = { 'مطالعه': 'study', 'تمرین': 'practice', study: 'study', practice: 'practice' }
export const T2known = labels => { for (const l of labels || []) { const t = TAGWORDS[trim(l).toLowerCase()]; if (t) return t } return '' }
