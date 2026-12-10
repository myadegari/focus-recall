import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { AppProvider, addDays, today } from './store'
import { ToastProvider } from './components/ui/toast'
import App from './App'
const mount = () => render(<ToastProvider><AppProvider><App /></AppProvider></ToastProvider>)
beforeEach(() => localStorage.clear()); afterEach(cleanup)
const nav = name => fireEvent.click(screen.getAllByRole('button').find(b => b.textContent.includes(name)))
const seed = data => localStorage.setItem('focus-recall', JSON.stringify({ VERSION: 2, ...data }))
describe('plan', () => {
  it('done work stays in the all-tasks list and also lives in history', async () => {
    seed({ tasks: [{ id: 'a', title: 'گزارش نهایی', q: 'do', done: true, doneAt: today() }, { id: 'b', title: 'کار باز', q: 'do', done: false }] })
    mount(); await screen.findByRole('heading', { name: 'همهٔ کارها' })
    expect(screen.getByText('گزارش نهایی')).toBeTruthy()
    expect(screen.getByText('کار باز')).toBeTruthy()
    nav('تاریخچه'); expect(await screen.findByText('گزارش نهایی')).toBeTruthy()
  })
  it('reports a book by its sections, and history repeats the lagging ones', async () => {
    const rev = [true, false, false, false, false, false]
    const units = [1, 2, 3, 4].map(no => ({ id: 'u' + no, no, title: '', pages: 20 }))
    seed({
      books: [{ id: 'b1', title: 'کتاب نمونه', author: 'نویسنده', label: 'section', units }],
      items: [{ id: 'i1', title: 'بخش یک', book: 'b1', unit: 'u1', date: addDays(today(), -14), done: rev, min: 30 },
        { id: 'i2', title: 'بخش دو', book: 'b1', unit: 'u2', date: today(), done: [false, false, false, false, false, false], min: 10 }],
    })
    mount(); nav('مطالعه و مرور')
    expect(await screen.findByText('کتاب نمونه')).toBeTruthy()
    // logging a section is reading it, so two of the four sections read = 50%
    expect(screen.getByText('۵۰%')).toBeTruthy()
    nav('تاریخچه')
    // Radix tabs activate on focus, so click alone does not switch them in jsdom
    const readTab = screen.getByRole('tab', { name: 'مطالعه' })
    fireEvent.focus(readTab); fireEvent.click(readTab)
    expect(await screen.findByText('کتاب نمونه')).toBeTruthy()
    expect(await screen.findByText('عقب‌مانده')).toBeTruthy()
  })
  it('dashboard shows today and jumps into a view', async () => {
    mount(); nav('داشبورد')
    expect(await screen.findByText('برنامهٔ امروز')).toBeTruthy()
    expect(screen.getByText('این هفته')).toBeTruthy()
    fireEvent.click(screen.getByText('رفتن'))
    expect((await screen.findByText('سه کار مهم امروز')).textContent).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'عادت‌های روزانه' }))
    expect((await screen.findAllByPlaceholderText('روتین جدید…')).length).toBeGreaterThan(0)
  })
})
