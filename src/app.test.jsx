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
    mount(); expect(await screen.findByText('ماتریس اولویت')).toBeTruthy()
    for (const q of ['انجام فوری', 'برنامه‌ریزی', 'واگذاری', 'حذف']) expect(screen.getAllByText(q).length).toBeGreaterThan(0)
    expect(document.documentElement.dir).toBe('rtl')
  })
  it('adds a task', async () => {
    mount(); fireEvent.change(await screen.findByPlaceholderText('وظیفه جدید…'), { target: { value: 'Write report' } })
    fireEvent.click(screen.getByText('افزودن')); expect((await screen.findAllByText('Write report')).length).toBeGreaterThan(0)
  })
  it('reading item auto-imports due reviews into tasks', async () => {
    mount(); await screen.findByText('ماتریس اولویت'); nav('مطالعه و مرور')
    fireEvent.change(await screen.findByPlaceholderText('کتاب / مقاله / فصلی که خواندید…'), { target: { value: 'Book' } })
    pickDay(8)
    fireEvent.click(screen.getByText('ثبت')); expect((await screen.findAllByText('Book')).length).toBeGreaterThan(0)
    expect(JSON.parse(localStorage.getItem('focus-recall')).tasks.filter(t => t.src).length).toBe(3)
    nav('وظایف'); expect(await screen.findByText('مرور: Book (روز ۷)')).toBeTruthy()
  })
  it('toggles theme and language from Settings', async () => {
    mount(); await screen.findByText('ماتریس اولویت')
    // the six former footer icons now live on the Settings page, labeled
    nav('تنظیمات'); await screen.findByRole('heading', { name: 'تنظیمات' })
    fireEvent.click(screen.getByRole('button', { name: 'تیره' })); expect(document.documentElement.classList.contains('dark')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'انگلیسی' })); expect(document.documentElement.dir).toBe('ltr')
    // after the language change the Settings page stays open, now in English
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeTruthy()
    // then Tasks shows the English matrix title
    fireEvent.click(screen.getAllByRole('button').find(b => b.textContent.includes('Tasks')))
    expect(await screen.findByText('Priority Matrix')).toBeTruthy()
  })
  it('pomodoro starts, pauses and shows duration', async () => {
    mount(); await screen.findByText('ماتریس اولویت'); nav('تمرکز')
    expect((await screen.findByText('۲۵:۰۰')).id).toBe('tm')
    fireEvent.click(screen.getByText('شروع')); expect(await screen.findByText('توقف')).toBeTruthy()
    fireEvent.click(screen.getByText('توقف')); expect(await screen.findByText('شروع')).toBeTruthy()
  })
  it('today plan keeps mood, routine tick, activities and not-doing list', async () => {
    localStorage.setItem('focus-recall', JSON.stringify({ tasks: [{ id: 't1', title: 'Report', q: 'do', due: '', src: '', done: false }] }))
    mount(); await screen.findByText('ماتریس اولویت'); nav('برنامه‌ی امروز')
    // mood
    fireEvent.click(await screen.findByText('خوبم'))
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
    // decided not to do today
    const sIn = screen.getByPlaceholderText('کاری که امروز «نه» می‌گویی…')
    fireEvent.change(sIn, { target: { value: 'چک کردن مداوم شبکه‌های اجتماعی' } })
    fireEvent.keyDown(sIn, { key: 'Enter' })
    await screen.findByText('چک کردن مداوم شبکه‌های اجتماعی')
    // writes are coalesced into one payload at the end of a burst, so wait for that write
    let stored = null
    await waitFor(() => { stored = JSON.parse(localStorage.getItem('focus-recall') || 'null'); expect(stored?.plan?.[today()]).toBeTruthy() })
    const plan = stored.plan[today()]
    expect(plan.mood).toBe(3)
    expect(plan.ticks.am.length).toBe(1)
    expect(plan.acts[0]).toMatchObject({ text: 'بیست دقیقه پیاده‌روی', done: true })
    expect(plan.skip[0].text).toBe('چک کردن مداوم شبکه‌های اجتماعی')
    // the day plan survives a reload; the last page is restored too, so Today opens at once
    cleanup(); mount(); await screen.findByRole('heading', { name: 'برنامه‌ی امروز' })
    expect(await screen.findByText('قدم زدن')).toBeTruthy()
    expect(await screen.findByText('بیست دقیقه پیاده‌روی')).toBeTruthy()
    expect(await screen.findByText('چک کردن مداوم شبکه‌های اجتماعی')).toBeTruthy()
  })
})
