import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { AppProvider } from '../store'
import { ToastProvider } from '../components/ui/toast'
import App from '../App'

const mount = () => render(<ToastProvider><AppProvider><App /></AppProvider></ToastProvider>)
const nav = name => fireEvent.click(screen.getAllByRole('button').find(b => b.textContent.includes(name)))
const repo = () => JSON.parse(localStorage.getItem('focus-recall-ielts') || 'null')

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('Phase 3 study setup, Today and Plan', () => {
  it('asks for a goal, saves it, and renders a deterministic Today plan', async () => {
    mount()
    expect(await screen.findByRole('heading', { name: 'Study today' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Set up your study goal' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Set up your study goal' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Goal title'), { target: { value: 'My IELTS plan' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save goal' }))

    await waitFor(() => {
      expect(repo()?.entities?.studyGoals?.current?.data?.title).toBe('My IELTS plan')
    })
    expect(await screen.findByText('My IELTS plan')).toBeTruthy()
    expect(screen.getByText('Spaced review')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: '15 min' }))
    await waitFor(() => expect(screen.getByTestId('plan-total').textContent).toContain('15'))

    nav('Plan')
    expect(await screen.findByRole('heading', { name: 'Plan' })).toBeTruthy()
    expect(screen.getByText('Weekly plan')).toBeTruthy()
    expect(screen.getByText('Mock-test schedule')).toBeTruthy()
  })

  it('shows the setup card on Plan when no goal exists', async () => {
    mount()
    await screen.findByRole('heading', { name: 'Study today' })
    nav('Plan')
    expect(await screen.findByRole('heading', { name: 'Plan' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Set up your study goal' })).toBeTruthy()
  })
})
