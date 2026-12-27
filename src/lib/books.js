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
const norm = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim()
const plain = s => norm(s).replace(/[۰-۹٠-٩]/g, d => String(d.charCodeAt(0) - (d >= '۰' ? 0x06f0 : 0x0660)))
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// Does `text` already say `label`? Word boundaries matter: "بخش ۱" must not match
// inside "بخش ۱۲", or a section would lose its unit by accident. Persian and
// Latin digits count as the same, since a typed title may use either.
export const says = (text, label) => { const t = plain(text), l = plain(label)
  if (!t || !l) return false
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escRe(l)}(?![\\p{L}\\p{N}])`, 'u').test(t) }
// "درس ۶" / "واحد ۳ · درس ۲" — the number is the fallback when no title was typed.
// The unit only shows when the part title does not name it already, so a hand-typed
// "واحد ۳ · درس ۲" does not become "واحد ۳ · واحد ۳ · درس ۲".
export const leafName = (b, l, tr, nf) => { if (!l) return ''
  const own = norm(l.title) || `${tr(labelKey(b))} ${nf(l.no)}`
  if (!l.part) return own
  const box = norm(l.unit.title) || `${tr('unitWord')} ${nf(l.unit.no)}`
  return says(own, box) ? own : `${box} · ${own}` }
// A reading task's title: the book, then the leaf. The em dash marks the book break
// and the middle dot stays inside a leaf, so one title never shows two equal dots.
// Order is coarse to fine in both languages: the line is right to left in Persian.
export const titleWithBook = (bookTitle, leafTitle) => { const b = norm(bookTitle), l = norm(leafTitle)
  if (!b) return l
  if (!l) return b
  return says(l, b) ? l : `${b} — ${l}` }
// What a task scheduled on a unit is called, so the task reads like the thing it plans.
export const pickedTitle = (b, unit, tr, nf) => { const l = b && leafOf(b, unit); return l ? leafName(b, l, tr, nf) : (b?.title || '') }
// Build the structure the book form asks for: count units, pages each, optional parts under each.
export const genUnits = (count, pages = 0, parts = 0, start = 1) =>
  Array.from({ length: Math.max(0, Math.min(1000, count | 0)) }, (_, i) => ({
    id: uid(), no: start + i, title: '', pages: Math.max(0, pages | 0),
    parts: Math.max(0, parts | 0) ? Array.from({ length: Math.max(0, Math.min(100, parts | 0)) }, (_, j) => ({ id: uid(), no: j + 1, title: '', pages: 0 })) : [] }))
