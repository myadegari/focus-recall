import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { AppProvider, addDays, today } from './store'
import { ToastProvider } from './components/ui/toast'
import { DEFAULT_LADDER, reconcileWithLadder } from './lib/scheduler'
import App from './App'

const mount = () => render(<ToastProvider><AppProvider><App /></AppProvider></ToastProvider>)
const seed = data => localStorage.setItem('focus-recall', JSON.stringify({ v: 3, ...data }))
const stored = () => JSON.parse(localStorage.getItem('focus-recall') || 'null')
const nav = name => fireEvent.click(screen.getAllByRole('button').find(b => b.textContent.includes(name)))
beforeEach(() => localStorage.clear()); afterEach(cleanup)

describe('real migration path', () => {
  it('an old item with six done marks keeps its history and schedules after reload and save', async () => {
    const date = addDays(today(), -130)
    const oldDone = [true, true, true, true, true, true]
    seed({ items: [{ id: 'old1', title: 'Old Book', date, done: oldDone, min: 10 }] })

    mount()
    await screen.findByRole('heading', { name: 'میزکار' })

    // Migration runs on load: old done marks become a reviewed FSRS card due 120 days after study.
    await waitFor(() => {
      const it = stored()?.items?.find(x => x.id == 'old1')
      expect(it?.due).toBe(addDays(date, DEFAULT_LADDER[6]))
    })
    let it = stored().items.find(x => x.id == 'old1')
    expect(it.done).toEqual(oldDone)                       // old marks untouched
    expect(it.reps).toBe(6)
    expect(it.intervalDays).toBe(DEFAULT_LADDER[6])        // 120 days
    expect(it.fsrsState).toMatchObject({ state: 2, stability: DEFAULT_LADDER[6] })
    expect(it.ladderState).toEqual({ step: 6, lastInterval: DEFAULT_LADDER[6] })
    expect(stored().reviewLog).toEqual([])
    expect(stored().tasks.find(t => t.src == 'review' && !t.done)).toMatchObject({ id: 'rev-old1', item: 'old1', due: today() })

    // Grade it once through the real UI (four grade buttons on the review card).
    fireEvent.click(await screen.findByRole('button', { name: /^خوب بود/ }))
    await waitFor(() => {
      const s = stored()
      expect(s?.reviewLog?.length).toBe(1)
      expect(s.items.find(i => i.id == 'old1')?.reps).toBe(7)
    })
    it = stored().items.find(i => i.id == 'old1')
    expect(it.done).toEqual(oldDone)
    expect(it.due > today()).toBe(true)
    expect(it.lastReviewedAt).toBe(today())
    expect(it.fsrsState.reps).toBe(7)
    expect(it.fsrsState.state).toBe(2)
    expect(stored().reviewLog[0]).toMatchObject({ itemId: 'old1', rating: 3, method: 'fsrs' })
    expect(stored().tasks.some(t => t.src == 'review' && !t.done && t.item == 'old1')).toBe(false)

    // Reload: migration must not run twice or lose history.
    const dueAfter = it.due
    const stateAfter = it.fsrsState
    cleanup()
    mount()
    await screen.findByRole('heading', { name: 'میزکار' })
    await waitFor(() => {
      const s = stored()
      expect(s?.items?.find(i => i.id == 'old1')?.due).toBe(dueAfter)
    })
    const again = stored().items.find(i => i.id == 'old1')
    expect(again.done).toEqual(oldDone)
    expect(again.reps).toBe(7)
    expect(again.fsrsState).toEqual(stateAfter)
    expect(stored().reviewLog).toHaveLength(1)
    expect(stored().tasks.some(t => t.src == 'review' && !t.done && t.item == 'old1')).toBe(false)
  })
})

describe('editing the ladder in Settings', () => {
  const seedItems = d => ([
    { id: 'future', title: 'Future', date: addDays(d, -10), stepIndex: 2, ef: 2.5, intervalDays: 7, dueDate: addDays(d, 7), lastReviewedAt: d, lapses: 0, reviewHistory: [], done: [] },
    { id: 'late', title: 'Late', date: addDays(d, -30), stepIndex: 3, ef: 2.5, intervalDays: 14, dueDate: addDays(d, -2), lastReviewedAt: addDays(d, -16), lapses: 0, reviewHistory: [], done: [] },
    { id: 'high', title: 'High', date: addDays(d, -20), stepIndex: 7, ef: 2.5, intervalDays: 240, dueDate: addDays(d, 220), lastReviewedAt: d, lapses: 0, reviewHistory: [], done: [] },
  ])

  it('updates future review dates to the new rungs and keeps due/late reviews in place', async () => {
    const d = today()
    seed({ cfg: { ladder: DEFAULT_LADDER, reviewMethod: 'ladder' }, items: seedItems(d) })
    mount()
    await screen.findByRole('heading', { name: 'میزکار' })
    nav('تنظیمات')
    await screen.findByRole('heading', { name: 'تنظیمات' })

    const input = document.querySelector('input[aria-label="نردبان فواصل (روز)"]')
    expect(input).toBeTruthy()
    fireEvent.change(input, { target: { value: '1, 2, 4, 8, 16' } })
    fireEvent.blur(input)

    await waitFor(() => {
      const s = stored()
      expect(s?.cfg?.ladder).toEqual([1, 2, 4, 8, 16])
    })
    const s = stored()
    const byId = id => s.items.find(i => i.id == id)
    // Future review follows the new rung 2 (4 days) from its last review date.
    expect(byId('future')).toMatchObject({ intervalDays: 4, due: addDays(d, 4), ladderState: { step: 2, lastInterval: 4 } })
    // The late review keeps its date and planned interval; only the step is clamped.
    expect(byId('late')).toMatchObject({ intervalDays: 14, due: addDays(d, -2), ladderState: { step: 3, lastInterval: 14 } })
    // Step 7 is clamped to the new last rung (index 4, 16 days) and its date follows it.
    expect(byId('high')).toMatchObject({ intervalDays: 16, due: addDays(d, 16), ladderState: { step: 4, lastInterval: 16 } })
    // The overdue item is still in the task list for today (not hidden by the change).
    expect(s.tasks.some(t => t.src == 'review' && !t.done && t.item == 'late' && t.due == d)).toBe(true)
    expect(s.tasks.some(t => t.src == 'review' && !t.done && t.item == 'future')).toBe(false)
  })

  it('ignores an invalid ladder and leaves the saved settings and items alone', async () => {
    const d = today()
    seed({ cfg: { ladder: DEFAULT_LADDER, reviewMethod: 'ladder' },
      items: [{ id: 'a', title: 'A', date: addDays(d, -10), stepIndex: 2, ef: 2.5, intervalDays: 7, dueDate: addDays(d, 7), lastReviewedAt: d, lapses: 0, reviewHistory: [], done: [] }] })
    mount()
    await screen.findByRole('heading', { name: 'میزکار' })
    nav('تنظیمات')
    await screen.findByRole('heading', { name: 'تنظیمات' })
    const input = document.querySelector('input[aria-label="نردبان فواصل (روز)"]')
    fireEvent.change(input, { target: { value: 'abc, -3, 0' } })
    fireEvent.blur(input)
    expect(input.value).toBe(DEFAULT_LADDER.join(', '))
    await waitFor(() => {
      const s = stored()
      expect(s.cfg.ladder).toEqual(DEFAULT_LADDER)
      expect(s.items.find(i => i.id == 'a')).toMatchObject({ intervalDays: 7, due: addDays(d, 7) })
    })
  })
})

describe('switching review method in Settings', () => {
  it('asks for confirmation, keeps due dates and shows the ladder rows in ladder mode', async () => {
    const d = today()
    seed({ items: [
      { id: 'm1', title: 'M', date: addDays(d, -5), stepIndex: 1, intervalDays: 3, dueDate: addDays(d, 2), lastReviewedAt: addDays(d, -1), lapses: 0, reviewHistory: [], done: [] },
    ] })
    mount()
    await screen.findByRole('heading', { name: 'میزکار' })
    nav('تنظیمات')
    await screen.findByRole('heading', { name: 'تنظیمات' })
    // FSRS is the default: its fields and the optimizer are visible, the ladder is not.
    expect(document.querySelector('input[aria-label="یادآوری هدف"]')).toBeTruthy()
    expect(document.querySelector('input[aria-label="نردبان فواصل (روز)"]')).toBeNull()
    expect(screen.getByRole('button', { name: 'بهینه‌سازی پارامترها' }).disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'نردبان ثابت' }))
    expect(await screen.findByText('تغییر روش مرور؟')).toBeTruthy()
    expect(screen.getByText(/برنامه‌های مرور فعلی حفظ می‌شوند/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'تغییر روش' }))

    await waitFor(() => expect(stored()?.cfg?.reviewMethod).toBe('ladder'))
    const s = stored()
    expect(s.items.find(i => i.id == 'm1').due).toBe(addDays(d, 2))
    expect(s.items.find(i => i.id == 'm1').ladderState).toBeTruthy()
    expect(await screen.findByText('روش مرور عوض شد')).toBeTruthy()
    expect(document.querySelector('input[aria-label="نردبان فواصل (روز)"]')).toBeTruthy()
    expect(document.querySelector('input[aria-label="یادآوری هدف"]')).toBeNull()
  })

  it('enables the optimizer button at 1000 stored reviews and offers the real optimizer', async () => {
    const logs = n => Array.from({ length: n }, (_, i) => ({ itemId: 'x', date: new Date(2026, 11, 1, 10, 0, i % 60).toISOString(), rating: 3, method: 'fsrs' }))
    seed({ reviewLog: logs(999) })
    mount()
    await screen.findByRole('heading', { name: 'میزکار' })
    nav('تنظیمات')
    await screen.findByRole('heading', { name: 'تنظیمات' })
    let btn = await screen.findByRole('button', { name: 'بهینه‌سازی پارامترها' })
    expect(btn.disabled).toBe(true)
    expect(screen.getByText(/۱ مرور دیگر لازم است/)).toBeTruthy()

    cleanup(); localStorage.clear()
    seed({ reviewLog: logs(1000) })
    mount()
    await screen.findByRole('heading', { name: 'میزکار' })
    nav('تنظیمات')
    await screen.findByRole('heading', { name: 'تنظیمات' })
    btn = await screen.findByRole('button', { name: 'بهینه‌سازی پارامترها' })
    expect(btn.disabled).toBe(false)
    expect(screen.getByText(/آماده بهینه‌سازی/)).toBeTruthy()
  })
})

describe('reconcileWithLadder (pure)', () => {
  it('shrinks steps, adjusts future dates and never moves a due date', () => {
    const items = [
      { id: 'f', stepIndex: 4, intervalDays: 30, due: '2026-12-28', ladderState: { step: 4, lastInterval: 30 }, lastReviewedAt: '2026-11-28' },
      { id: 'o', stepIndex: 4, intervalDays: 30, due: '2026-12-10', ladderState: { step: 4, lastInterval: 30 }, lastReviewedAt: '2026-11-10' },
    ]
    const out = reconcileWithLadder(items, DEFAULT_LADDER, [1, 2, 5], '2026-12-18')
    expect(out[0]).toMatchObject({ due: '2026-12-03', intervalDays: 5, ladderState: { step: 2, lastInterval: 5 } })
    expect(out[1]).toMatchObject({ due: '2026-12-10', intervalDays: 30, ladderState: { step: 2, lastInterval: 30 } })
  })
})
