import { useState, useEffect, Component } from 'react'
import { RefreshCw, AlertTriangle, Bug } from 'lucide-react'

class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null, errorInfo: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ errorInfo })
    console.error('ErrorBoundary caught an error:', error, errorInfo)
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null, errorInfo: null })
  }

  handleResetCache = () => {
    if (window.confirm('Сбросить весь localStorage и перезагрузить страницу?')) {
      localStorage.clear()
      this.setState({ hasError: false, error: null, errorInfo: null })
      window.location.hash = ''
      window.location.reload()
    }
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback
      }

      const errorMsg = this.state.error
        ? `${this.state.error.message || this.state.error.toString()}`
        : 'Unknown error'

      // Also display the full error message in a debug line
      const debugErrorMsg = this.state.error?.message || this.state.error?.toString() || 'Unknown error'

      const errorStack = this.state.error
        ? this.state.error.stack?.split('\n')[0] || ''
        : ''

      // Component stack from errorInfo
      const componentStack = this.state.errorInfo?.componentStack || ''

      return (
        <div className="min-h-screen bg-komaru-bg flex items-center justify-center p-8">
          <div className="card w-full max-w-md text-center">
            <div className="w-16 h-16 mx-auto mb-4 bg-red-500/20 rounded-2xl flex items-center justify-center">
              <AlertTriangle className="w-8 h-8 text-red-400" />
            </div>
            <h2 className="text-xl font-bold text-komaru-text mb-2">Что-то пошло не так</h2>
            <p className="text-komaru-textMuted mb-4 max-w-xs mx-auto line-clamp-2">
              {errorMsg}
            </p>
            {errorStack && (
              <p className="text-komaru-textMuted text-sm mb-2 break-all">
                {errorStack}
              </p>
            )}
            {componentStack && (
              <p className="text-komaru-textMuted text-xs mb-6 break-all max-h-32 overflow-auto text-left p-2 bg-black/20 rounded">
                {componentStack}
              </p>
            )}
            <button
              onClick={this.handleRetry}
              className="btn-primary w-full flex items-center justify-center gap-2 mb-3"
            >
              <RefreshCw className="w-4 h-4" />
              Попробовать снова
            </button>
            {process.env.NODE_ENV === 'development' && (
              <div className="mt-4 flex flex-col gap-2">
                <p className="text-komaru-textMuted text-xs">Возникла ошибка при работе приложения.</p>
                <button
                  onClick={this.handleResetCache}
                  className="btn-ghost w-full flex items-center justify-center gap-2"
                >
                  <Bug className="w-4 h-4" />
                  Сбросить кэш и перезагрузить (localStorage)
                </button>
              </div>
            )}
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

export { ErrorBoundary }