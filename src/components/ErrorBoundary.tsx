/**
 * Catches a crash in the screens inside it and shows a message, instead of a blank page.
 * API errors never reach it: screens show those themselves. This is for bugs.
 */

import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  crashed: boolean
}

export default class ErrorBoundary extends Component<Props, State> {
  override state: State = { crashed: false }

  static getDerivedStateFromError(): State {
    return { crashed: true }
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('A screen crashed:', error, info.componentStack)
  }

  override render() {
    if (!this.state.crashed) return this.props.children
    return (
      <div className="notice notice-error" role="alert">
        <h2>Something went wrong on this page.</h2>
        <p>Your changes that were already saved are safe. Reload the page to continue.</p>
        <button className="button" type="button" onClick={() => window.location.reload()}>
          Reload the page
        </button>
      </div>
    )
  }
}
