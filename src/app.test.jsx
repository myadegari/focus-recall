import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { AppProvider, addDays, today } from './store'
import { ToastProvider } from './components/ui/toast'
import { toJalali } from './lib/jalali'
import { fa } from './lib/utils'
import App from './App'
const mount = () => render(<ToastProvider><AppProvider><App /></AppProvider></ToastProvider>)
beforeEach(() => localStorage.clear()); afterEach(cleanup)
const nav = name => fireEvent.click(screen.getAllByRole('button').find(b => b.textContent.includes(name)))
// open the Jalali picker and click the day that is `daysAgo` days before today
const pickDay = daysAgo => {
  const a = toJalali(new Date(addDays(today(), -daysAgo) + 'T00:00')), now = toJalali(new Date(today() + 'T00:00'))
  fireEvent.click(document.querySelector('[aria-haspopup="dialog"]'))
  for (let i = 0; i < (now.jy - a.jy) * 12 + now.jm - a.jm; i++) fireEvent.click(screen.getByLabelText('ماه قبل'))
  fireEvent.click(screen.getByRole('gridcell', { name: new RegExp('^' + fa(a.jd) + ' ') }))
}
describe('Focus Recall', () => {
  it('renders Persian RTL matrix with 4 quadrants', async () => {
    mount(); expect(await screen.findByRole('heading', { name: 'میزکار' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /کار تازه/ }))
    expect(await screen.findByRole('dialog')).toBeTruthy()
    // priority levels, after Box: urgent, medium, low, none
    for (const q of ['فوری', 'متوسط', 'کم', 'بدون اولویت']) expect(screen.getAllByText(q).length).toBeGreaterThan(0)
    expect(document.documentElement.dir).toBe('rtl')
  })
  it('adds a task', async () => {
    mount(); fireEvent.click(await screen.findByRole('button', { name: /کار تازه/ }))
    fireEvent.change(await screen.findByPlaceholderText('وظیفه جدید…'), { target: { value: 'Write report' } })
    fireEvent.click(screen.getByRole('button', { name: /افزودن کار/ })); expect((await screen.findAllByText('Write report')).length).toBeGreaterThan(0)
  })
  it('reading item auto-imports due reviews into tasks', async () => {
    mount(); await screen.findByRole('heading', { name: 'میزکار' }); nav('مطالعه و مرور')
    fireEvent.change(await screen.findByPlaceholderText('کتاب / مقاله / فصلی که خواندید…'), { target: { value: 'Book' } })
    pickDay(8)
    fireEvent.click(screen.getByText('ثبت')); expect((await screen.findAllByText('Book')).length).toBeGreaterThan(0)
    // one item has one next review, not one task per old stage
    expect(JSON.parse(localStorage.getItem('focus-recall')).tasks.filter(t => t.src).length).toBe(1)
    nav('میزکار'); expect(await screen.findByText(/مرور: Book \(روز ۱\)/)).toBeTruthy()
  })
  it('book table shows every leaf with FSRS info and logs an unread leaf from its study dot', async () => {
    const bk = { id: 'bk1', title: 'کتاب تست', author: 'نویسنده', created: today(), label: 'lesson', units: [
      { id: 'u1', no: 1, title: 'واحد یک', pages: 20, parts: [
        { id: 'p1', no: 1, title: 'درس یک', pages: 10 },
        { id: 'p2', no: 2, title: 'درس دو', pages: 12 }] },
      { id: 'u2', no: 2, title: '', pages: 30, parts: [] }] }
    const it1 = { id: 'i1', book: 'bk1', unit: 'p1', title: 'واحد یک · درس یک', page: 10, date: addDays(today(), -8), min: 25, done: [false, false, false, false, false, false] }
    localStorage.setItem('focus-recall', JSON.stringify({ books: [bk], items: [it1] }))
    mount(); await screen.findByRole('heading', { name: 'میزکار' }); nav('مطالعه و مرور')
    fireEvent.click(screen.getAllByRole('button').find(b => b.textContent.includes('کتاب تست')))
    expect(await screen.findByText(/درس دو/)).toBeTruthy()          // unread leaf is a row too
    expect(screen.getAllByText(/واحد یک/).length).toBeGreaterThan(1) // unit group header + leaf name
    // FSRS mode has no ladder dots; the read leaf opens its details with review info.
    fireEvent.click(screen.getByRole('button', { name: /درس یک — خوانده‌شده/ }))
    expect(await screen.findByText('یادآوری تخمینی اکنون')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /درس دو — هنوز خوانده نشده/ })) // study dot of unread leaf
    await waitFor(() => { const s = JSON.parse(localStorage.getItem('focus-recall'))
      expect(s.items.find(i => i.id == 'i1').done).toEqual([false, false, false, false, false, false])
      expect(s.items.find(i => i.id == 'i1').fsrsState).toBeTruthy()
      const added = s.items.find(i => i.book == 'bk1' && i.unit == 'p2')
      expect(added).toBeTruthy()
      expect(added.date).toBe(today())
      expect(added.due).toBe(addDays(today(), 1)) })
    // The due review task names its book too, so a lesson title is clear on its own.
    nav('میزکار')
    expect(await screen.findByText(/مرور: کتاب تست — واحد یک · درس یک/)).toBeTruthy()
  })
  it('toggles theme and language from Settings', async () => {
    mount(); await screen.findByRole('heading', { name: 'میزکار' })
    // the six former footer icons now live on the Settings page, labeled
    nav('تنظیمات'); await screen.findByRole('heading', { name: 'تنظیمات' })
    fireEvent.click(screen.getByRole('button', { name: 'تیره' })); expect(document.documentElement.classList.contains('dark')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'انگلیسی' })); expect(document.documentElement.dir).toBe('ltr')
    // after the language change the Settings page stays open, now in English
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeTruthy()
    // then All tasks shows the English title, matrix open by default
    fireEvent.click(screen.getByRole('button', { name: 'Desk' }))
    expect(await screen.findByRole('heading', { name: 'Desk' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /New task/ }))
    expect(await screen.findByText('Urgent')).toBeTruthy()  // priority levels in the dialog
  })
  it('pomodoro starts, pauses and shows duration', async () => {
    mount(); await screen.findByRole('heading', { name: 'میزکار' }); nav('تمرکز')
    expect((await screen.findByText('۲۵:۰۰')).id).toBe('tm')
    fireEvent.click(screen.getByText('شروع')); expect(await screen.findByText('توقف')).toBeTruthy()
    fireEvent.click(screen.getByText('توقف')); expect(await screen.findByText('شروع')).toBeTruthy()
  })
  it('habits page ticks routines and activities; today keeps the not-doing list', async () => {
    localStorage.setItem('focus-recall', JSON.stringify({ tasks: [{ id: 't1', title: 'Report', q: 'do', due: '', src: '', done: false }] }))
    mount(); await screen.findByRole('heading', { name: 'میزکار' }); fireEvent.click(screen.getByRole('button', { name: 'عادت‌های روزانه' }))
    // morning routine: add, then tick it off
    const rIn = screen.getAllByPlaceholderText('روتین جدید…')[0]
    fireEvent.change(rIn, { target: { value: 'قدم زدن' } })
    fireEvent.keyDown(rIn, { key: 'Enter' })
    fireEvent.click(await screen.findByLabelText('قدم زدن'))
    // daily activities & challenges
    const aIn = screen.getByPlaceholderText('فعالیت یا چالش جدید…')
    fireEvent.change(aIn, { target: { value: 'بیست دقیقه پیاده‌روی' } })
    fireEvent.keyDown(aIn, { key: 'Enter' })
    fireEvent.click(await screen.findByLabelText('بیست دقیقه پیاده‌روی'))
    nav('برنامه‌ی امروز')
    // decided not to do today — this list stays on Today
    const sIn = screen.getByPlaceholderText('کاری که امروز «نه» می‌گویی…')
    fireEvent.change(sIn, { target: { value: 'چک کردن مداوم شبکه‌های اجتماعی' } })
    fireEvent.keyDown(sIn, { key: 'Enter' })
    await screen.findByText('چک کردن مداوم شبکه‌های اجتماعی')
    // writes are coalesced into one payload at the end of a burst, so wait for that write
    let stored = null
    await waitFor(() => { stored = JSON.parse(localStorage.getItem('focus-recall') || 'null'); expect(stored?.plan?.[today()]).toBeTruthy() })
    const plan = stored.plan[today()]
    expect(plan.ticks.am.length).toBe(1)
    expect(plan.acts[0]).toMatchObject({ text: 'بیست دقیقه پیاده‌روی', done: true })
    expect(plan.skip[0].text).toBe('چک کردن مداوم شبکه‌های اجتماعی')
    // the day plan survives a reload; the last page is restored too, so Today opens at once
    cleanup(); mount(); await screen.findByRole('heading', { name: 'برنامه‌ی امروز' })
    expect(await screen.findByText('چک کردن مداوم شبکه‌های اجتماعی')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'عادت‌های روزانه' }))
    expect(await screen.findByText('قدم زدن')).toBeTruthy()
    expect(await screen.findByText('بیست دقیقه پیاده‌روی')).toBeTruthy()
  })
})
