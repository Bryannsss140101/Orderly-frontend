import { Component, type ReactNode } from 'react'

interface ErrorBoundaryState { hasError: boolean }

export default class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false }
  static getDerivedStateFromError(): ErrorBoundaryState { return { hasError: true } }
  render() {
    if (this.state.hasError) return <main className="app-error-fallback" role="alert"><div><h1>Error</h1><button className="module-primary" onClick={() => window.location.reload()}>Recargar</button></div></main>
    return this.props.children
  }
}
