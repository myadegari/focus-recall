import { render, screen } from '@testing-library/react'
import { describe, it, expect, afterEach } from 'vitest'
import ErrorBoundary from '../components/ErrorBoundary'

const originalError = console.error
afterEach(() => { console.error = originalError })

function Child({ broken }) {
  if (broken) throw new Error('boom')
  return <p>content</p>
}

describe('ErrorBoundary', () => {
  it('shows the fallback and clears the error when resetKey changes', () => {
    console.error = () => {}
    const { rerender } = render(
      <ErrorBoundary resetKey="a" fallback={() => <p>fallback</p>}>
        <Child broken />
      </ErrorBoundary>
    )
    expect(screen.getByText('fallback')).toBeTruthy()

    rerender(
      <ErrorBoundary resetKey="b" fallback={() => <p>fallback</p>}>
        <Child broken={false} />
      </ErrorBoundary>
    )
    expect(screen.getByText('content')).toBeTruthy()
  })
})
