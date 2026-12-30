import { Menu, Crown, ChevronDown, Bell, Sun, Moon, X } from 'lucide-react'
import CountryFlag, { LANGUAGE_FLAG_CODES } from './CountryFlag'
import { useState, useRef, useEffect, useCallback } from 'react'
import { useTheme } from '../context/ThemeContext'
import { useAuth } from '../context/AuthContext'
import { t, LANGUAGES } from '../locales/translations'

function Header({
  currentView,
  onNavigate,
  user,
  onUserAction,
  notifications,
  onDismissNotification,
  sidebarOpen,
  sidebarCollapsed,
  onToggleSidebar
}) {
  const [langMenuOpen, setLangMenuOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const { theme, toggleTheme, isDark } = useTheme()
  const { language, changeLanguage, setUser } = useAuth()
  const lang = language || 'ru'

  const langMenuRef = useRef(null)
  const notificationsRef = useRef(null)

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (notificationsRef.current && !notificationsRef.current.contains(event.target)) {
        setNotificationsOpen(false)
      }
      if (langMenuRef.current && !langMenuRef.current.contains(event.target)) {
        setLangMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const unreadCount = notifications.filter(n => !n.read).length

  return (
    <header className="bg-[var(--komaru-card)] border-b border-[var(--komaru-border)] px-3 md:px-4 py-3 sticky top-0 z-30">
      <div className="w-full flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            onClick={onToggleSidebar}
            className="p-2 rounded-lg hover:bg-[var(--kom-hover-bg)] transition-colors text-[var(--komaru-text)] lg:hidden"
            aria-label={t('menu', lang)}
            title={!sidebarOpen ? t('menu', lang) : undefined}
          >
            <Menu className="h-6 w-6" />
          </button>
          <button
            type="button"
            data-testid="header-logo"
            onClick={() => onNavigate?.('play')}
            className="flex items-center gap-2 hover:opacity-95 transition-opacity text-left group cursor-pointer focus:outline-none"
            aria-label="KomaruChess Home"
          >
            <img src="/logo.png" alt="" className="h-8 w-8 rounded-md object-contain" />
            <span className="komaru-logo-gradient text-xl md:text-2xl font-bold">
              KomaruChess
            </span>
            <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
              <defs>
                <linearGradient id="komaru-crown-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" style={{ stopColor: 'var(--komaru-primary, var(--komaru-accent, #e11d48))' }} />
                  <stop offset="100%" style={{ stopColor: '#ffffff' }} />
                </linearGradient>
              </defs>
              <path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.735H5.81a1 1 0 0 1-.957-.735L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z" stroke="url(#komaru-crown-gradient)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              <path d="M5 21h14" stroke="url(#komaru-crown-gradient)" strokeWidth="2" strokeLinecap="round" fill="none" />
            </svg>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {/* Language Switcher */}
          <div className="relative" ref={langMenuRef}>
            <button
              type="button"
              data-testid="header-language"
              onClick={() => setLangMenuOpen(!langMenuOpen)}
              className="flex items-center gap-1.5 rounded-lg px-2 py-2 text-[var(--komaru-text)] transition-colors hover:bg-[var(--komaru-hover-bg)]"
              aria-label="Language / Язык"
              aria-expanded={langMenuOpen}
              title={LANGUAGES.find(l => l.code === lang)?.label || 'Language'}
            >
              <CountryFlag code={LANGUAGE_FLAG_CODES[lang]} className="h-4 w-6" />
              <span className="hidden text-xs font-medium text-[var(--komaru-text-muted)] sm:inline">
                {lang === 'ru' ? 'Язык:' : lang === 'vi' ? 'Ngôn ngữ:' : 'Language:'}{' '}
                <span className="text-[var(--komaru-text)]">{LANGUAGES.find(l => l.code === lang)?.label || lang}</span>
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--komaru-text-muted)]" />
            </button>
            {langMenuOpen && (
              <div className="absolute right-0 mt-2 w-64 max-h-80 overflow-y-auto bg-[var(--komaru-card)] border border-[var(--komaru-border)] rounded-xl shadow-xl py-2 z-20 animate-in fade-in-0 zoom-in-95 duration-150">
                {LANGUAGES.map(l => (
                  <button
                    key={l.code}
                    onClick={() => { changeLanguage(l.code); setLangMenuOpen(false); }}
                    className={`flex items-center justify-between w-full px-4 py-2 text-left transition-colors ${
                      lang === l.code
                        ? 'text-[var(--komaru-text)] bg-[var(--komaru-accent)]/10'
                        : 'text-[var(--komaru-text-muted)] hover:text-[var(--komaru-text)] hover:bg-[var(--komaru-hover-bg)]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-3"><CountryFlag code={LANGUAGE_FLAG_CODES[l.code]} className="h-4 w-6" /><span className="truncate">{l.label}</span></span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Theme Switcher - compact, always visible */}
          <button
            onClick={toggleTheme}
            className="relative p-2 rounded-lg hover:bg-[var(--komaru-hover-bg)] transition-colors text-[var(--komaru-text)]"
            aria-label={isDark ? "Светлая тема" : "Тёмная тема"}
            title={isDark ? "Светлая тема" : "Тёмная тема"}
          >
            {isDark ? (
              <Sun className="w-5 h-5 text-yellow-400" />
            ) : (
              <Moon className="w-5 h-5 text-[var(--komaru-text)]" />
            )}
          </button>

          {/* User Profile in Top-Right Corner - compact, always visible on desktop */}
          {user && (
            <button
              type="button"
              data-testid="header-profile"
              onClick={() => onNavigate?.('profile')}
              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 transition-colors hover:bg-[var(--komaru-hover-bg)]"
              title={lang === 'ru' ? 'Открыть профиль' : 'Open profile'}
            >
              {user.avatar ? <img src={user.avatar} alt={user.username || 'Профиль'} className="h-8 w-8 rounded-full object-cover" /> : <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--komaru-accent)]/15 font-bold text-[var(--komaru-text)]">{user.username?.[0]?.toUpperCase() || '?'}</span>}
              <span className="hidden text-sm font-medium text-[var(--komaru-text)] sm:inline">{user.username}</span>
              {user.country && user.country !== 'ANON' && <CountryFlag code={user.country} className="h-3.5 w-5" />}
              {(user.isCrownAdmin || user.isCreator || (user.role && user.role !== 'user')) && <Crown className="w-4 h-4 text-[var(--komaru-text)]" aria-label="Роль администратора" />}
            </button>
          )}

          {/* Notifications Bell */}
          <div className="relative" ref={notificationsRef}>
            <button
              onClick={() => setNotificationsOpen(!notificationsOpen)}
              className="relative p-2 rounded-lg hover:bg-[var(--komaru-hover-bg)] transition-colors text-[var(--komaru-text)]"
              aria-label={`Уведомления${unreadCount > 0 ? ` (${unreadCount} непрочитанных)` : ''}`}
              aria-expanded={notificationsOpen}
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 bg-[var(--komaru-accent)] text-white text-xs font-bold rounded-full flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {notificationsOpen && (
              <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-[var(--komaru-card)] border border-[var(--komaru-border)] rounded-xl shadow-xl z-20 animate-in fade-in-0 zoom-in-95 duration-150 max-h-96 flex flex-col">
                <div className="flex items-center justify-between p-4 border-b border-[var(--komaru-border)]">
                  <h3 className="font-semibold text-[var(--komaru-text)]">{t('notifications', lang)}</h3>
                  {notifications.length > 0 && (
                    <button
                      onClick={() => notifications.forEach(n => onDismissNotification(n.id))}
                      className="text-xs text-[var(--komaru-text-muted)] hover:text-[var(--komaru-text)]"
                    >
                      {t('clearAll', lang)}
                    </button>
                  )}
                </div>
                <div className="flex-1 overflow-y-auto scrollbar-thin">
                  {notifications.length === 0 ? (
                    <div className="p-8 text-center text-[var(--komaru-text-muted)]">{t('noNotifications', lang)}</div>
                  ) : (
                    notifications.map(notif => (
                      <div
                        key={notif.id}
                        className={`p-4 border-b border-[var(--komaru-border)] flex items-start gap-3 ${!notif.read ? 'bg-[var(--komaru-accent)]/5' : ''}`}
                      >
                        {notif.title && (
                          <p className="font-medium text-[var(--komaru-text)]">{notif.title}</p>
                        )}
                        <p className="text-sm text-[var(--komaru-text-muted)]">{notif.message}</p>
                        <button
                          onClick={() => onDismissNotification(notif.id)}
                          className="btn-ghost p-1.5 text-[var(--komaru-text-muted)] hover:text-[var(--komaru-text)]"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}

export default Header