// The editor's last resort: an error while drawing any part of it shows this, what went wrong and a way back
// (重新加载), instead of a blank window.
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { tr } from './i18n'

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }
  static getDerivedStateFromError(error: unknown) { return { error: error instanceof Error ? error : new Error(String(error)) } }
  componentDidCatch(error: unknown, info: ErrorInfo) { console.error('The editor stopped on an error', error, info.componentStack) }
  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return <div className="tab-gate crashed" role="alert">
      <div className="card">
        <p className="big">{tr('出了点问题，页面停了下来')}</p>
        <p className="hint">{tr('重新加载就能继续。')}</p>
        <pre className="crash-detail">{error.message || error.name}</pre>
        <button className="primary" onClick={() => location.reload()}>{tr('重新加载')}</button>
      </div>
    </div>
  }
}
