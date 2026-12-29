import { Component } from 'react'

// Catches a render error so one broken screen does not take the whole app down.
// `resetKey` clears the error when the user moves to another page.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    this.props.onError?.(error, info)
  }

  componentDidUpdate(previous) {
    if (this.state.error && previous.resetKey !== this.props.resetKey) {
      this.setState({ error: null })
    }
  }

  render() {
    if (this.state.error) {
      const reset = () => this.setState({ error: null })
      if (this.props.fallback) return this.props.fallback(this.state.error, reset)
      return (
        <div role="alert" className="rounded-[14px] border border-border bg-card p-5 text-[0.875rem]">
          Something went wrong.
          <button type="button" onClick={reset} className="ms-2 underline">Try again</button>
        </div>
      )
    }
    return this.props.children
  }
}
