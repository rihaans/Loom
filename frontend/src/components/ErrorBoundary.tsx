import { Component, type ErrorInfo, type ReactNode } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button, EmptyState } from './ui'

interface State {
  error: Error | null
}

/**
 * Catch render errors so one broken view (say, an artifact shape the UI did
 * not expect) shows a recoverable message instead of a blank page.
 */
export default class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Loom dashboard error:', error, info.componentStack)
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null })
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="glass mx-auto max-w-lg">
        <EmptyState
          title="Something broke while rendering this view"
          action={
            <div className="flex gap-2">
              <Button icon={RefreshCw} onClick={() => this.setState({ error: null })}>
                try again
              </Button>
              <Button variant="ghost" onClick={() => window.location.reload()}>
                reload page
              </Button>
            </div>
          }
        >
          <code className="font-mono text-xs text-err">{this.state.error.message}</code>
        </EmptyState>
      </div>
    )
  }
}
