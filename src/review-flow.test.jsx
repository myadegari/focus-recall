import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { AppProvider, addDays, today } from './store'
import { ToastProvider } from './components/ui/toast'
import { toJalali } from './lib/jalali'
import { fa } from './lib/utils'
import App from './App'

const mount = () => render(<ToastProvider><AppProvider><App /></AppProvider></ToastProvider>)
const stored = () => JSON.parse(localStorage.getItem('focus-recall') || 'null')
const nav = name => fireEvent.click(screen.getAllByRole('button').find(b => b.textContent.includes(name)))
// open the Jalali picker and click the day that is `daysAgo` days before today
const pickDay = daysAgo => {
  const a = toJalali(new Date(addDays(today(), -daysAgo) + 'T00:00')), now = toJalali(new Date(today() + 'T00:00'))
  fireEvent.click(document.querySelector('[aria-haspopup="dialog"]'))
  for (let i = 0; i < (now.jy - a.jy) * 12 + now.jm - a.jm; i++) fireEvent.click(screen.getByLabelText('ماه قبل'))
  fireEvent.click(screen.getByRole('gridcell', { name: new RegExp('^' + fa(a.jd) + ' ') }))
}
beforeEach(() => localStorage.clear())
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('review flow', () => {
  it('creates a reading, waits for its due task, grades with all four buttons and gets the next task on the next due date', async () => {
    // Freeze only the clock (timers stay real) so we can move to the next due date.
    vi.useFakeTimers({ toFake: ['Date'] })
    const base = new Date(2026, 11, 18, 10, 0, 0) // 2026-12-18 local
    const label = { 1: 'فراموش کردم', 2: 'سخت بود', 3: 'خوب بود', 4: 'آسان بود' }

    for (const grade of [1, 2, 3, 4]) {
      vi.setSystemTime(base)
      cleanup()          // unmount first: the provider flushes its state on leave
      localStorage.clear()

      // 1. Create a reading dated yesterday through the real Reading form, so its first review is due today.
      mount()
      await screen.findByRole('heading', { name: 'میزکار' })
      nav('مطالعه و مرور')
      fireEvent.change(await screen.findByPlaceholderText('کتاب / مقاله / فصلی که خواندید…'), { target: { value: 'Book ' + grade } })
      pickDay(1)
      fireEvent.click(screen.getByText('ثبت'))

      // 2. The reading is saved with the new schedule and its due review task lands in the task list for today.
      let itemId = ''
      await waitFor(() => {
        const s = stored()
        const it = s?.items?.find(i => i.title == 'Book ' + grade)
        expect(it?.due).toBe(today())
        expect(it?.date).toBe('2026-12-17')
        expect(it?.reps).toBe(0)
        expect(it?.fsrsState?.state).toBe(0)
        expect(it?.ladderState).toEqual({ step: 0, lastInterval: 0 })
        itemId = it.id
        expect(s.tasks.some(t => t.id == 'rev-' + itemId && t.src == 'review' && !t.done && t.due == today())).toBe(true)
      })

      // 3. Open the task list and grade with one of the four buttons (the button also shows its predicted interval).
      nav('میزکار')
      const btn = await screen.findByRole('button', { name: new RegExp('^' + label[grade]) })
      for (const g of [1, 2, 3, 4]) expect(screen.getAllByRole('button', { name: new RegExp('^' + label[g]) }).length).toBeGreaterThan(0)
      fireEvent.click(btn)
      await waitFor(() => {
        const s = stored()
        const it = s.items.find(i => i.id == itemId)
        expect(it?.reps).toBe(1)
        // the open review task is gone until the next due date
        expect(s.tasks.some(t => t.src == 'review' && !t.done && t.item == itemId)).toBe(false)
      })
      const s = stored(), it = s.items.find(i => i.id == itemId)
      expect(it.lastReviewedAt).toBe(today())
      expect(it.lapses).toBe(grade === 1 ? 1 : 0)
      expect(it.intervalDays).toBeGreaterThanOrEqual(1)
      expect(it.due).toBe(addDays(today(), it.intervalDays))
      expect(it.due > today()).toBe(true)
      expect(it.fsrsState.reps).toBe(1)
      expect(it.fsrsState.state).toBeGreaterThan(0)
      expect(it.ladderState).toEqual({ step: 0, lastInterval: 0 })
      expect(s.reviewLog).toHaveLength(1)
      expect(s.reviewLog[0]).toMatchObject({ itemId: it.id, rating: grade, method: 'fsrs' })
      const nextDue = it.due

      // 4. Reload on the next due date: the next review task is created for that date, item untouched.
      const [y, m, d] = nextDue.split('-').map(Number)
      vi.setSystemTime(new Date(y, m - 1, d, 9, 0, 0))
      cleanup()
      mount()
      await screen.findByRole('heading', { name: 'میزکار' })
      await waitFor(() => {
        const task = stored()?.tasks?.find(t => t.id == 'rev-' + itemId && t.src == 'review' && !t.done)
        expect(task).toBeTruthy()
        expect(task.due).toBe(nextDue)
      })
      const s2 = stored(), it2 = s2.items.find(i => i.id == itemId)
      expect(it2).toMatchObject({ reps: 1, due: nextDue, lastReviewedAt: '2026-12-18', intervalDays: it.intervalDays })
      expect(s2.reviewLog).toHaveLength(1)
    }
  })
})
