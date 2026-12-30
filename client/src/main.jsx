import './utils/polyfills'
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { AuthProvider } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import { ErrorBoundary } from './components/ErrorBoundary'
import './index.css'
import './utils/themeInit'
import { applyPageTransitions } from './utils/boardPrefs'
import { applyFont, getSavedFont } from './utils/fontSettings'
applyPageTransitions()
applyFont(getSavedFont())

const appRoot = document.getElementById('root')
if (!appRoot) {
  document.body.innerHTML = '<div class="min-h-screen bg-komaru-bg text-komaru-text flex flex-col items-center justify-center p-8"><h1 class="text-2xl text-red-500">Root element not found</h1></div>'
} else {
  ReactDOM.createRoot(appRoot).render(
    <React.StrictMode>
      <ThemeProvider>
        <AuthProvider>
          <ErrorBoundary>
            <App />
          </ErrorBoundary>
        </AuthProvider>
      </ThemeProvider>
    </React.StrictMode>
  )
}