import { describe, it, expect } from 'vitest'
import { tasksInWindow, groupByDay, shiftPeriod, filterTasks, searchTasks, sortTasks, taskCounts, overdueDays } from './tasks'
import { parseQuickAdd, nextRepeatDue, repeatClone, REPEATS } from './quickadd'
import { buildTask, setTaskFields, kindOf, todOf } from './taskdetail'

// Box-shaped controls on the existing window model: filter/search/sort and
// the inline quick-add syntax. Pure helpers, fresh task objects per test.
const T = (todayStr) => [
  { id: '1', title: 'گزارش امروز', q: 'do', due: todayStr, done: false, status: 'todo', pin: true },
  { id: '2', title: 'کار عقب‌افتاده', q: 'plan', due: '2024-01-01', done: false, status: 'todo' },
  { id: '3', title: 'کار انجام‌شده', q: 'do', due: todayStr, done: true, status: 'done', doneAt: todayStr },
  { id: '4', title: 'بدون تاریخ', q: 'drop', due: '', done: false, status: 'doing' },
]

describe('all-tasks controls (after Box)', () => {
  const todayStr = '2026-09-25'

  it('filters open / overdue / done inside the window', () => {
    const all = T(todayStr)
    expect(filterTasks(all, 'all', todayStr)).toHaveLength(4)
    expect(filterTasks(all, 'open', todayStr).map(x => x.id)).toEqual(['1', '2', '4'])
    expect(filterTasks(all, 'overdue', todayStr).map(x => x.id)).toEqual(['2'])
    expect(filterTasks(all, 'done', todayStr).map(x => x.id)).toEqual(['3'])
    expect(taskCounts(all, todayStr)).toEqual({ total: 4, open: 3, done: 1, overdue: 1 })
  })

  it('undated open tasks stay visible in every period, undated done tasks do not', () => {
    const all = T(todayStr)
    expect(tasksInWindow(all, 'today', todayStr).map(x => x.id)).toContain('4')
    expect(tasksInWindow(all, 'week', todayStr).map(x => x.id)).toContain('4')
    expect(groupByDay(all)[groupByDay(all).length - 1].day).toBe('')
  })

  it('searches with Persian/Arabic normalization and sorts without mutating', () => {
    const all = T(todayStr)
    expect(searchTasks(all, 'گزارش', x => x.title).map(x => x.id)).toEqual(['1'])
    expect(searchTasks(all, 'ي', x => x.title).length).toBeGreaterThanOrEqual(0) // no crash on Arabic ي
    const before = all.map(x => x.id)
    expect(sortTasks(all, 'priority').map(x => x.id)).toEqual(['1', '3', '2', '4'])
    expect(sortTasks(all, 'newest').map(x => x.id)).toEqual(['1', '4', '3', '2']) // pinned first, then newest-first
    expect(all.map(x => x.id)).toEqual(before) // input untouched
    expect(sortTasks(all, 'title', x => x.title)[0].id).toBeTruthy()
  })

  it('pinned tasks sort first, and overdue days are counted', () => {
    const all = T(todayStr)
    expect(sortTasks(all, 'due').map(x => x.id)[0]).toBe('1')
    const st = x => x.status || (x.done ? 'done' : 'todo')
    expect(overdueDays(all[1], todayStr, st)).toBeGreaterThan(0)
    expect(overdueDays(all[2], todayStr, st)).toBe(0)
    expect(overdueDays({ due: '', done: false }, todayStr, st)).toBe(0)
  })

  it('parses inline date, priority and duration, leaving the chips as fallback', () => {
    expect(parseQuickAdd('گزارش امروز ! ~۳۰د', todayStr)).toMatchObject({ title: 'گزارش', due: todayStr, quad: 'delegate', est: 30 })
    expect(parseQuickAdd('گزارش امروز ! ~۳۰د', todayStr).labels).toEqual([])
    expect(parseQuickAdd('مطالعه فردا !!! ~1h', todayStr)).toMatchObject({ title: 'مطالعه', due: '2026-09-26', quad: 'do', est: 60 })
    expect(parseQuickAdd('کار ساده', todayStr)).toMatchObject({ title: 'کار ساده', due: undefined, quad: undefined, est: undefined })
    expect(parseQuickAdd('task tomorrow !! ~15m', todayStr)).toMatchObject({ title: 'task', due: '2026-09-26', quad: 'plan', est: 15 })
    expect(shiftPeriod('week', todayStr, 1)).toBe('2026-10-02')
  })

  it('parses free labels, and known ones set the study/practice tag', () => {
    expect(parseQuickAdd('مرور #ریاضی ~۲۰د', todayStr).labels).toEqual(['ریاضی'])
    expect(parseQuickAdd('تمرین #خانه ~۳۰د', todayStr)).toMatchObject({ labels: ['خانه'] })
    const built = buildTask({ title: 'مرور #مطالعه', labels: ['مطالعه'] }, { q: 'plan', due: '' }, todayStr, 'id9')
    expect(built.tag).toBe('study')
    expect(built.labels).toEqual(['مطالعه'])
  })

  it('buildTask merges the parsed line with the chip fallbacks', () => {
    const line = parseQuickAdd('گزارش امروز ! ~۳۰د #خانه', todayStr)
    const built = buildTask(line, { q: 'plan', due: '', tag: '', desc: 'یادداشت', pin: false }, todayStr, 'id9')
    expect(built).toMatchObject({ title: 'گزارش', due: todayStr, q: 'delegate', est: 30, tag: '', created: todayStr })
    expect(built.labels).toEqual(['خانه'])
    expect(built.desc).toBe('یادداشت')
  })

  it('repeat dates advance and clone reopens subtasks', () => {
    expect(REPEATS).toEqual(['daily', 'weekly', 'monthly', 'yearly'])
    expect(nextRepeatDue('daily', '2026-09-25', todayStr)).toBe('2026-09-26')
    expect(nextRepeatDue('weekly', '2026-09-25', todayStr)).toBe('2026-10-02')
    expect(nextRepeatDue('daily', '2024-01-01', todayStr)).toBe('2026-09-26')
    const clone = repeatClone({ id: 'a', title: 'x', repeat: 'daily', due: '2026-09-25', subtasks: [{ id: 's1', title: 'sub', done: true }], src: 'review', item: 'i1', stage: 0 }, 'b', todayStr)
    expect(clone).toMatchObject({ id: 'b', due: '2026-09-26', src: '', done: false, status: 'todo' })
    expect(clone.subtasks[0].done).toBe(false)
    expect(clone.item).toBeUndefined()
  })

  it('parses time, time-of-day and location, and buildTask carries them', () => {
    expect(parseQuickAdd('جلسه فردا ساعت 10:30 @دفتر', todayStr)).toMatchObject({ title: 'جلسه', due: '2026-09-26', time: '10:30', loc: 'دفتر' })
    expect(parseQuickAdd('کار صبح امروز', todayStr)).toMatchObject({ title: 'کار', tod: 'morning', time: '09:00' })
    expect(parseQuickAdd('کار عصر', todayStr)).toMatchObject({ title: 'کار', tod: 'evening', time: '18:00' })
    const built = buildTask(parseQuickAdd('جلسه @دفتر ۱۸:۰۰', todayStr), { q: 'plan', due: '' }, todayStr, 'idE')
    expect(built).toMatchObject({ loc: 'دفتر', time: '18:00' })
    expect(kindOf(built)).toBe('task')
    const ev = buildTask({ title: 'رویداد' }, { q: 'plan', due: '', kind: 'event', box: 'bx1' }, todayStr, 'idF')
    expect(kindOf(ev)).toBe('event')
    expect(ev.box).toBe('bx1')
    expect(todOf({ tod: 'morning' })).toBe('morning')
    expect(todOf({})).toBe('')
  })

  it('setTaskFields writes box, kind, tod, time, reminder, location and linked notes', () => {
    const orig = { id: '1', title: 'old', due: '', q: 'plan' }
    const next = setTaskFields(orig, { box: 'bx1', kind: 'event', tod: 'evening', time: '18:00', remind: '18:00', loc: '  دفتر  ', notes: [{ id: 'n1', title: ' یادداشت ', body: ' متن ' }] })
    expect(next).toMatchObject({ box: 'bx1', kind: 'event', tod: 'evening', time: '18:00', remind: '18:00', loc: 'دفتر' })
    expect(next.notes).toEqual([{ id: 'n1', title: 'یادداشت', body: 'متن' }])
    expect(setTaskFields(orig, { box: '', kind: 'task', tod: '', time: 'bad', remind: '', loc: '', notes: [] })).toMatchObject({ box: '', kind: 'task', tod: '', time: '' })
    expect(orig.box).toBeUndefined()
  })

  it('setTaskFields updates description, labels and subtasks without touching other fields', () => {
    const orig = { id: '1', title: 'old', due: '', q: 'plan', desc: '', labels: [], subtasks: [] }
    const next = setTaskFields(orig, { title: 'new', desc: '  متن  ', labels: ['گزارش', 'گزارش', 'خانه'], subtasks: [{ id: 's', title: 'زیر', done: true }] })
    expect(next).toMatchObject({ title: 'new', desc: 'متن', labels: ['گزارش', 'خانه'] })
    expect(next.subtasks).toHaveLength(1)
    expect(orig.title).toBe('old')
  })
})
