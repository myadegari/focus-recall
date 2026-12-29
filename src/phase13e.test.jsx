import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { AppProvider } from './store'
import { ToastProvider } from './components/ui/toast'
import App from './App'
import { Bar } from './ui'

const mount = () => render(<ToastProvider><AppProvider><App /></AppProvider></ToastProvider>)
const nav = name => fireEvent.click(screen.getAllByRole('button').find(b => b.textContent.includes(name)))

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('Phase 13E accessibility', () => {
  it('offers a skip link and moves focus to the main landmark on page changes', async () => {
    const { container } = mount()
    await screen.findByRole('heading', { name: 'Study today' })
    const main = container.querySelector('#main-content')
    expect(main).toBeTruthy()
    expect(main.getAttribute('tabindex')).toBe('-1')
    expect(screen.getByRole('link', { name: 'Skip to main content' }).getAttribute('href')).toBe('#main-content')

    nav('Practice')
    await screen.findByRole('heading', { name: 'Practice' })
    await waitFor(() => expect(document.activeElement).toBe(main))
  })

  it('exposes labelled progress bars and hides decorative bars from screen readers', () => {
    const { container } = render(
      <div>
        <Bar value={40} label="Progress" />
        <span data-testid="decorative"><Bar value={70} /></span>
      </div>
    )
    expect(screen.getByRole('progressbar', { name: 'Progress' }).getAttribute('aria-valuenow')).toBe('40')
    expect(container.querySelector('[data-testid="decorative"] > div').getAttribute('aria-hidden')).toBe('true')
  })
})
