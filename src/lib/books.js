// A book is a list of units. A unit may hold the parts it covers ("one section = several lessons",
// "one lesson = several sections"), so one shape describes both the flat and the combined mode.
export const BOOK_LABELS = ['lesson', 'section', 'chapter']
const uid = () => Math.random().toString(36).slice(2, 9)
export const labelOf = b => (BOOK_LABELS.includes(b?.label) ? b.label : 'section')
// i18n key of what this book calls one item: lbLesson / lbSection / lbChapter
export const labelKey = b => 'lb' + labelOf(b)[0].toUpperCase() + labelOf(b).slice(1)
// The things you actually read: the unit itself, or one of its parts when it has any.
export const leaves = b => (b?.units || []).flatMap(u => u.parts && u.parts.length
  ? u.parts.map(p => ({ key: p.id, no: p.no, title: p.title || '', pages: +p.pages || 0, unit: u, part: p }))
  : [{ key: u.id, no: u.no, title: u.title || '', pages: +u.pages || 0, unit: u, part: null }])
export const leafOf = (b, key) => leaves(b).find(l => l.key == key)
export const leafTotal = b => leaves(b).length
// "درس ۶" / "واحد ۳ · درس ۲" — the number is the fallback when no title was typed.
export const leafName = (b, l, tr, nf) => { if (!l) return ''
  const own = l.title || `${tr(labelKey(b))} ${nf(l.no)}`
  if (!l.part) return own
  const box = l.unit.title || `${tr('unitWord')} ${nf(l.unit.no)}`
  return `${box} · ${own}` }
// What a task scheduled on a unit is called, so the task reads like the thing it plans.
export const pickedTitle = (b, unit, tr, nf) => { const l = b && leafOf(b, unit); return l ? leafName(b, l, tr, nf) : (b?.title || '') }
// Build the structure the book form asks for: count units, pages each, optional parts under each.
export const genUnits = (count, pages = 0, parts = 0, start = 1) =>
  Array.from({ length: Math.max(0, Math.min(1000, count | 0)) }, (_, i) => ({
    id: uid(), no: start + i, title: '', pages: Math.max(0, pages | 0),
    parts: Math.max(0, parts | 0) ? Array.from({ length: parts | 0 }, (_, j) => ({ id: uid(), no: j + 1, title: '', pages: 0 })) : [] }))