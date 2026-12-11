import { useState, useCallback, useRef, useEffect } from 'react'
import { Github, Mail, User, Lock, Eye, EyeOff, CheckCircle, Loader2, X, Globe, AlertCircle, ExternalLink, Copy } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { api } from '../../services/api'

// Google logo SVG
const GoogleLogo = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
  </svg>
)

// Guest user icon
const GuestLogo = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="8" r="5"/>
    <path d="M20 21a8 8 0 0 0-16 0"/>
  </svg>
)

export default function LoginView({ onGuestPlay }) {
  const { login, register, loading: authLoading } = useAuth()
  const [mode, setMode] = useState('login') // login, register, oauth_setup
  const [oauthProvider, setOauthProvider] = useState(null)
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    confirmPassword: ''
  })
  const [errors, setErrors] = useState({})
  const [isLoading, setIsLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [toast, setToast] = useState(null)
  const [googleClientId, setGoogleClientId] = useState('')
  const [showClientIdHint, setShowClientIdHint] = useState(false)
  const googleButtonRef = useRef(null)

  // Toast notification function - must be defined early for use in callbacks
  const showToast = useCallback((msg, type = 'info') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3000)
  }, [])

  // Check if Google Client ID is configured
  const hasGoogleClientId = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID)

  const handleGoogleCredentialResponse = useCallback(async (response) => {
    if (!response.credential) return

    setIsLoading(true)
    try {
      // Use api.googleAuth which has local fallback if server unavailable
      const data = await api.googleAuth(response.credential)

      // Login successful - the backend returns a token and user
      if (data.token) {
        // Store token and user in auth context
        localStorage.setItem('komaru_token', data.token)
        localStorage.setItem('komaru_user', JSON.stringify(data.user))
        // Trigger auth context update
        window.dispatchEvent(new CustomEvent('komaru:auth', { detail: { token: data.token, user: data.user } }))
        showToast('Вход через Google выполнен!', 'success')
      }
    } catch (err) {
      showToast(err.message || 'Ошибка входа через Google', 'error')
    } finally {
      setIsLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    if (hasGoogleClientId && googleButtonRef.current && window.google) {
      // Initialize Google Identity Services
      window.google.accounts.id.initialize({
        client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,
        callback: handleGoogleCredentialResponse,
        auto_select: false,
        cancel_on_tap_outside: true,
      })

      // Render the official Google Sign-In button
      window.google.accounts.id.renderButton(
        googleButtonRef.current,
        {
          theme: 'outline',
          size: 'large',
          width: '100%',
          text: 'continue_with',
          shape: 'rectangular',
          logo_alignment: 'center',
        }
      )

      // Also trigger the One Tap prompt (optional, can be removed if not wanted)
      // window.google.accounts.id.prompt()
    }
  }, [hasGoogleClientId, handleGoogleCredentialResponse])

  const validateForm = useCallback(() => {
    const newErrors = {}
    if (mode === 'login') {
      if (!formData.email.trim()) newErrors.email = 'Введите email или никнейм'
      if (!formData.password) newErrors.password = 'Введите пароль'
    } else if (mode === 'register') {
      if (!formData.username.trim()) newErrors.username = 'Введите никнейм'
      if (!formData.email.trim()) newErrors.email = 'Введите email'
      if (!formData.password) newErrors.password = 'Введите пароль'
      if (formData.password.length < 6) newErrors.password = 'Пароль минимум 6 символов'
      if (formData.password !== formData.confirmPassword) newErrors.confirmPassword = 'Пароли не совпадают'
    } else if (mode === 'oauth_setup') {
      if (!formData.username.trim()) newErrors.username = 'Введите никнейм'
    }
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }, [formData, mode])

  const handleInputChange = useCallback((e) => {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))
    if (errors[name]) setErrors(prev => ({ ...prev, [name]: '' }))
  }, [errors])

  const handleSubmit = useCallback(async (e) => {
    e.preventDefault()
    if (!validateForm()) return

    setIsLoading(true)
    try {
      if (mode === 'login') {
        await login(formData.email, formData.password)
        showToast('Успешный вход!', 'success')
      } else if (mode === 'register') {
        await register(formData.username, formData.email, formData.password)
        showToast('Регистрация успешна!', 'success')
      } else if (mode === 'oauth_setup') {
        // Simulate OAuth login with chosen username
        showToast(`Вход через ${oauthProvider} как ${formData.username}!`, 'success')
        // In real app: call OAuth completion endpoint with username
      }
    } catch (err) {
      showToast(err.message || 'Ошибка авторизации', 'error')
    } finally {
      setIsLoading(false)
    }
  }, [mode, formData, oauthProvider, login, register, validateForm, showToast])

  const switchMode = useCallback((newMode) => {
    setMode(newMode)
    setErrors({})
    setFormData({ username: '', email: '', password: '', confirmPassword: '' })
  }, [])

  const handleStartOAuth = useCallback((provider) => {
    if (provider === 'Google') {
      if (!hasGoogleClientId) {
        setShowClientIdHint(true)
        return
      }
      // The Google button is rendered automatically, user clicks it
      // We can also trigger the One Tap prompt programmatically
      if (window.google) {
        window.google.accounts.id.prompt()
      }
    } else if (provider === 'GitHub') {
      // GitHub - directly go to username setup for now
      setMode('oauth_setup')
      setOauthProvider('GitHub')
      setFormData({ username: '', email: '', password: '', confirmPassword: '' })
    }
  }, [hasGoogleClientId])

  const handleCopyClientId = useCallback(() => {
    navigator.clipboard.writeText(googleClientId)
    showToast('Client ID скопирован!', 'success')
  }, [googleClientId, showToast])

  const handleClientIdSave = useCallback(() => {
    if (googleClientId.trim()) {
      // In a real app, this would be saved to .env or backend config
      // For now, just show hint that it needs to be added to .env file
      showToast('Добавьте VITE_GOOGLE_CLIENT_ID в client/.env и перезапустите dev server', 'info')
      setShowClientIdHint(false)
    }
  }, [googleClientId, showToast])

  const renderOAuthSetup = () => (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="text-center mb-6">
        <h2 className="text-xl font-bold text-komaru-text mb-1">Настройка вашего профиля</h2>
        <p className="text-sm text-komaru-textMuted">Вход через {oauthProvider}</p>
      </div>

      <div>
        <label className="block text-sm font-medium text-komaru-text mb-1">Желаемый никнейм</label>
        <div className="relative">
          <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-komaru-textMuted" />
          <input
            type="text"
            value={formData.username}
            onChange={(e) => handleInputChange('username', e.target.value)}
            placeholder="Введите ваш никнейм"
            className="w-full pl-10 pr-4 py-2.5 bg-komaru-bg border border-komaru-border rounded-lg text-komaru-text placeholder-komaru-textMuted focus:outline-none focus:border-komaru-accent focus:ring-1 focus:ring-komaru-accent transition-all"
            autoComplete="username"
            disabled={isLoading}
            autoFocus
          />
        </div>
        {errors.username && <p className="text-sm text-red-400 mt-1">{errors.username}</p>}
      </div>

      <button
        type="submit"
        disabled={isLoading}
        className="btn-primary w-full py-3 text-lg font-semibold flex items-center justify-center gap-2 mt-4"
      >
        {isLoading ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Создание профиля...</span>
          </>
        ) : (
          <span>Продолжить</span>
        )}
      </button>
    </form>
  )

  const renderAuthForm = () => (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Username field - only for register */}
      {mode === 'register' && (
        <div>
          <label className="block text-sm font-medium text-komaru-text mb-1">Никнейм</label>
          <div className="relative">
            <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-komaru-textMuted" />
            <input
              type="text"
              value={formData.username}
              onChange={(e) => handleInputChange('username', e.target.value)}
              placeholder="Ваш никнейм"
              className="w-full pl-10 pr-4 py-2.5 bg-komaru-bg border border-komaru-border rounded-lg text-komaru-text placeholder-komaru-textMuted focus:outline-none focus:border-komaru-accent focus:ring-1 focus:ring-komaru-accent transition-all"
              autoComplete="username"
              disabled={isLoading}
            />
          </div>
          {errors.username && <p className="text-sm text-red-400 mt-1">{errors.username}</p>}
        </div>
      )}

      {/* Email/Username field */}
      <div>
        <label className="block text-sm font-medium text-komaru-text mb-1">{mode === 'login' ? 'Email или Никнейм' : 'Email'}</label>
        <div className="relative">
          <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-komaru-textMuted" />
          <input
            type={mode === 'login' ? 'text' : 'email'}
            value={formData.email}
            onChange={(e) => handleInputChange('email', e.target.value)}
            placeholder={mode === 'login' ? 'Введите email или никнейм' : 'Ваш email'}
            className="w-full pl-10 pr-4 py-2.5 bg-komaru-bg border border-komaru-border rounded-lg text-komaru-text placeholder-komaru-textMuted focus:outline-none focus:border-komaru-accent focus:ring-1 focus:ring-komaru-accent transition-all"
            autoComplete={mode === 'login' ? 'username' : 'email'}
            disabled={isLoading}
            autoFocus
          />
        </div>
        {errors.email && <p className="text-sm text-red-400 mt-1">{errors.email}</p>}
      </div>

      {/* Password field */}
      <div>
        <label className="block text-sm font-medium text-komaru-text mb-1">Пароль</label>
        <div className="relative">
          <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-komaru-textMuted" />
          <input
            type={showPassword ? 'text' : 'password'}
            value={formData.password}
            onChange={(e) => handleInputChange('password', e.target.value)}
            placeholder="Ваш пароль"
            className="w-full pl-10 pr-12 py-2.5 bg-komaru-bg border border-komaru-border rounded-lg text-komaru-text placeholder-komaru-textMuted focus:outline-none focus:border-komaru-accent focus:ring-1 focus:ring-komaru-accent transition-all"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            disabled={isLoading}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-komaru-textMuted hover:text-komaru-text transition-colors"
            aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
          >
            {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
          </button>
        </div>
        {errors.password && <p className="text-sm text-red-400 mt-1">{errors.password}</p>}
      </div>

      {/* Confirm password - only for register */}
      {mode === 'register' && (
        <div>
          <label className="block text-sm font-medium text-komaru-text mb-1">Подтвердите пароль</label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-komaru-textMuted" />
            <input
              type={showConfirmPassword ? 'text' : 'password'}
              value={formData.confirmPassword}
              onChange={(e) => handleInputChange('confirmPassword', e.target.value)}
              placeholder="Повторите пароль"
              className="w-full pl-10 pr-12 py-2.5 bg-komaru-bg border border-komaru-border rounded-lg text-komaru-text placeholder-komaru-textMuted focus:outline-none focus:border-komaru-accent focus:ring-1 focus:ring-komaru-accent transition-all"
              autoComplete="new-password"
              disabled={isLoading}
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-komaru-textMuted hover:text-komaru-text transition-colors"
              aria-label={showConfirmPassword ? 'Скрыть пароль' : 'Показать пароль'}
            >
              {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>
          {errors.confirmPassword && <p className="text-sm text-red-400 mt-1">{errors.confirmPassword}</p>}
        </div>
      )}

      {/* Main submit button */}
      <button
        type="submit"
        disabled={isLoading}
        className="btn-primary w-full py-3 text-lg font-semibold flex items-center justify-center gap-2 mt-2"
      >
        {isLoading ? (
          <>
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>{mode === 'login' ? 'Вход...' : 'Регистрация...'}</span>
          </>
        ) : (
          mode === 'login' ? 'Войти' : 'Зарегистрироваться'
        )}
      </button>

      {/* Switch mode link */}
      <p className="text-center text-sm text-komaru-textMuted">
        {mode === 'login' ? 'Нет аккаунта? ' : 'Уже есть аккаунт? '}
        <button
          type="button"
          onClick={() => {
            setMode(mode === 'login' ? 'register' : 'login')
            setErrors({})
            setFormData({ username: '', email: '', password: '', confirmPassword: '' })
          }}
          className="text-komaru-accent hover:underline font-medium"
        >
          {mode === 'login' ? 'Зарегистрироваться' : 'Войти'}
        </button>
      </p>

      {/* OAuth buttons - only show in login mode */}
      {mode === 'login' && (
        <>
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-komaru-border" />
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="px-4 bg-komaru-card text-komaru-textMuted">или</span>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            {/* Google OAuth Button */}
            <div ref={googleButtonRef} className="w-full">
              {!hasGoogleClientId ? (
                <button
                  type="button"
                  onClick={() => handleStartOAuth('Google')}
                  disabled={isLoading || authLoading}
                  className="btn-secondary w-full py-3 text-base font-medium flex items-center justify-center gap-3 opacity-70 cursor-not-allowed"
                >
                  <span>Продолжить с Google</span>
                  <GoogleLogo />
                </button>
              ) : (
                // Google Identity Services will render the button here
                <div id="google-button-container" className="w-full" />
              )}
            </div>

            {/* Client ID hint when not configured */}
            {showClientIdHint && (
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 animate-in slide-in-from-top-2">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" />
                  <div className="flex-1 space-y-3">
                    <p className="text-sm text-amber-300">
                      <strong>Google OAuth не настроен.</strong> Чтобы включить вход через Google:
                    </p>
                    <ol className="text-sm text-komaru-textMuted space-y-2 list-decimal list-inside">
                      <li>Откройте <a href="https://console.cloud.google.com/" target="_blank" rel="noopener noreferrer" className="text-komaru-accent hover:underline flex items-center gap-1">Google Cloud Console<ExternalLink className="w-3 h-3" /></a> и создайте/выберите проект</li>
                      <li>Включите <strong>Google Identity Services</strong> (APIs &amp; Services → Library → Google Identity Services)</li>
                      <li>Создайте <strong>OAuth 2.0 Client ID</strong> (Credentials → Create Credentials → OAuth client ID → Web application)</li>
                      <li>Добавьте <code className="bg-komaru-bg px-1 rounded">http://localhost:5173</code> и <code className="bg-komaru-bg px-1 rounded">https://your-domain.com</code> в Authorized JavaScript origins</li>
                      <li>Скопируйте Client ID и добавьте в <code className="bg-komaru-bg px-1 rounded">client/.env</code> как <code className="bg-komaru-bg px-1 rounded">VITE_GOOGLE_CLIENT_ID=ваш_client_id</code></li>
                      <li>Перезапустите dev server: <code className="bg-komaru-bg px-1 rounded">npm run dev</code></li>
                    </ol>
                    <div className="flex gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setShowClientIdHint(false)}
                        className="px-3 py-1.5 text-sm rounded-lg border border-komaru-border text-komaru-text hover:bg-komaru-bg transition-colors"
                      >
                        Позже
                      </button>
                      <div className="flex gap-2 flex-1 min-w-[200px]">
                        <input
                          type="text"
                          value={googleClientId}
                          onChange={(e) => setGoogleClientId(e.target.value)}
                          placeholder="Вставьте Client ID сюда..."
                          className="flex-1 px-3 py-1.5 text-sm bg-komaru-bg border border-komaru-border rounded-lg text-komaru-text placeholder-komaru-textMuted focus:outline-none focus:border-komaru-accent focus:ring-1 focus:ring-komaru-accent"
                        />
                        <button
                          type="button"
                          onClick={handleCopyClientId}
                          className="px-3 py-1.5 text-sm rounded-lg bg-komaru-accent text-komaru-bg font-medium hover:opacity-90 transition-opacity flex items-center gap-1"
                        >
                          <Copy className="w-4 h-4" />
                          <span>Копировать</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => handleStartOAuth('GitHub')}
              disabled={isLoading || authLoading}
              className="btn-secondary w-full py-3 text-base font-medium flex items-center justify-center gap-3"
            >
              <span>Продолжить с GitHub</span>
              <Github className="w-5 h-5" />
            </button>
          </div>

          {/* Guest play button */}
          <button
            type="button"
            onClick={onGuestPlay}
            disabled={isLoading || authLoading}
            className="mt-6 w-full py-3 text-komaru-textMuted hover:text-komaru-accent font-medium flex items-center justify-center gap-2 transition-colors"
          >
            <GuestLogo />
            <span>Играть как гость</span>
          </button>
        </>
      )}
    </form>
  )

  return (
    <div className="min-h-screen bg-komaru-bg flex items-center justify-center p-4">
      <div className="card w-full max-w-md relative">
        {mode !== 'login' && (
          <button
            onClick={() => {
              setMode('login')
              setErrors({})
              setFormData({ username: '', email: '', password: '', confirmPassword: '' })
              setOauthProvider(null)
            }}
            className="absolute top-4 right-4 p-1.5 rounded-lg hover:bg-komaru-border transition-colors text-komaru-textMuted"
            aria-label="Назад"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        <div className="p-8">
          {/* Logo and heading */}
          <div className="text-center mb-8">
            <img
              src="/logo.png"
              alt="KomaruChess"
              className="w-20 h-20 mx-auto mb-4 rounded-2xl border border-komaru-accent/50 shadow-[0_0_20px_#00B4D855] bg-komaru-card"
            />
            <h1 className="text-2xl font-bold text-komaru-text">Добро пожаловать в KomaruChess</h1>
          </div>

          {toast && (
            <div className={`mb-6 p-3 rounded-lg text-sm flex items-center gap-2 animate-in slide-in-from-top-2 ${
              toast.type === 'success' ? 'bg-green-500/20 text-green-400' :
              toast.type === 'error' ? 'bg-red-500/20 text-red-400' :
              'bg-komaru-accent/20 text-komaru-accent'
            }`}>
              {toast.type === 'success' && <CheckCircle className="w-4 h-4 flex-shrink-0" />}
              <span>{toast.msg}</span>
            </div>
          )}

          {mode === 'oauth_setup' ? renderOAuthSetup() : renderAuthForm()}
        </div>
      </div>
    </div>
  )
}