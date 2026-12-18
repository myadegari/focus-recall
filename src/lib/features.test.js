import { describe, it, expect } from 'vitest'
import { dueReviews, weekStats, searchAll, normText, stripHtml } from './features'
import { addDays, today, INT } from '../store'

const day = today()
const S = {
  tasks: [
    { id: 'a', title: 'Old review', src: 'review', due: addDays(day, -2), done: false },
    { id: 'b', title: 'Future review', src: 'review', due: addDays(day, 3), done: false },
    { id: 'c', title: 'Plain', src: '', due: day, done: false },
    { id: 'd', title: 'Finished today', src: '', done: true, doneAt: day },
  ],
  items: [{ id: 'i1', title: 'Book One', date: addDays(day, -3), stepIndex: 0, ef: 2.5, intervalDays: 1, dueDate: addDays(day, -2), lapses: 0, reviewHistory: [], done: INT.map(() => false), min: 20 }],
  log: [{ d: day, min: 25 }, { d: addDays(day, -2), min: 25 }, { d: addDays(day, -9), min: 99 }],
  books: [{ id: 'bk1', title: 'کتاب تست', author: 'نویسنده' }],
  goals: {},
}
S.goals['w:' + addDays(day, -((new Date(day + 'T00:00').getDay() + 1) % 7))] = { items: [{ id: 'g1', text: 'هدف هفته', done: true }, { id: 'g2', text: 'Other', done: false }] }

describe('features', () => {
  it('dueReviews returns only open due reviews, oldest first', () => {
    expect(dueReviews(S, day).map(t => t.id)).toEqual(['a'])
  })
  it('weekStats counts the last seven days only', () => {
    const w = weekStats(S, day)
    expect(w.focusMin).toBe(50); expect(w.finished.length).toBe(1); expect(w.readings.length).toBe(1)
    expect(w.missed.length).toBe(1); expect(w.goalsDone).toBe(1); expect(w.goalsTotal).toBe(2)
  })
  it('search matches Persian word forms and finds every kind', () => {
    expect(normText('كتاب يادگیری')).toBe(normText('کتاب یادگیری'))
    const r = searchAll(S, 'كتاب', t => t.title || '')
    expect(r.some(x => x.kind == 'book')).toBe(true)
    expect(searchAll(S, 'هدف', t => t.title || '').some(x => x.kind == 'goal')).toBe(true)
    expect(searchAll(S, 'Finished', t => t.title || '')[0].kind).toBe('done')
  })
  it('stripHtml keeps the words of an Anki front', () => {
    expect(stripHtml('<div>سلام &amp; <b>دنیا</b></div>')).toBe('سلام & دنیا')
    expect(stripHtml('[[audio:a.mp3]] سؤال')).toBe('[[audio:a.mp3]] سؤال')
  })
})
