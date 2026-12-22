import { Menu, Crown, ChevronDown, Bell, Globe, Sun, Moon, X } from 'lucide-react'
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

  const getCountryFlag = (countryCode) => {
    if (!countryCode || countryCode === 'UN') return null
    return `https://flagcdn.com/w40/${countryCode.toLowerCase()}.png`
  }

  const unreadCount = notifications.filter(n => !n.read).length

  return (
    <header className="bg-[var(--komaru-card)] border-b border-[var(--komaru-border)] px-4 md:px-8 py-3 sticky top-0 z-30">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            onClick={onToggleSidebar}
            className="p-2 rounded-lg hover:bg-[var(--komaru-hover-bg)] transition-colors text-[var(--komaru-text)]"
            aria-label={t('menu', lang)}
            title={!sidebarOpen ? t('menu', lang) : undefined}
          >
            <Menu className="h-6 w-6" />
            <span className="hidden text-sm font-semibold sm:inline">{t('menu', lang)}</span>
          </button>
          <button
            onClick={() => {
              onNavigate && onNavigate('/')
            }}
            className="flex items-center gap-2 hover:opacity-95 transition-opacity text-left group cursor-pointer focus:outline-none"
            aria-label="KomaruChess Home"
          >
            <img src="/logo.png" alt="" className="h-8 w-8 rounded-md object-contain" />
            <span className="text-xl md:text-2xl font-bold bg-gradient-to-r from-[var(--komaru-text)] to-[var(--komaru-accent)] bg-clip-text text-transparent">
              KomaruChess
            </span>
            <Crown className="h-5 w-5 text-[var(--komaru-accent)]" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          {/* Language Switcher */}
          <div className="relative" ref={langMenuRef}>
            <button
              onClick={() => setLangMenuOpen(!langMenuOpen)}
              className="flex items-center gap-1.5 px-2 py-2 rounded-lg hover:bg-[var(--komaru-hover-bg)] transition-colors text-[var(--komaru-text)]"
              aria-label="Language / Язык"
              aria-expanded={langMenuOpen}
              title={LANGUAGES.find(l => l.code === lang)?.label || 'Language'}
            >
              <Globe className="w-5 h-5" />
              <span className="text-xs font-bold uppercase">{lang}</span>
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
                        ? 'text-[var(--komaru-accent)] bg-[var(--komaru-accent)]/10'
                        : 'text-[var(--komaru-text-muted)] hover:text-[var(--komaru-text)] hover:bg-[var(--komaru-hover-bg)]'
                    }`}
                  >
                    <span>{l.label}</span>
                    <span className="text-xs font-bold uppercase opacity-70">{l.short}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Theme Switcher */}
          <button
            onClick={toggleTheme}
            className="relative p-2 rounded-lg hover:bg-[var(--komaru-hover-bg)] transition-colors text-[var(--komaru-text)]"
            aria-label={isDark ? "Светлая тема" : "Тёмная тема"}
            title={isDark ? "Светлая тема" : "Тёмная тема"}
          >
            {isDark ? (
              <Sun className="w-5 h-5 text-yellow-400" />
            ) : (
              <Moon className="w-5 h-5 text-[var(--komaru-accent)]" />
            )}
          </button>

          {/* User Profile in Top-Right Corner */}
          {user && (
            <div className="flex items-center gap-2 px-3 py-1 rounded-lg hover:bg-[var(--komaru-hover-bg)] transition-colors">
              {user.avatar ? <img src={user.avatar} alt={user.username || 'Профиль'} className="w-8 h-8 rounded-full object-cover" /> : <span className="w-8 h-8 rounded-full bg-[var(--komaru-accent)]/15 text-[var(--komaru-accent)] flex items-center justify-center font-bold">{user.username?.[0]?.toUpperCase() || '?'}</span>}
              <span className="text-sm font-medium text-[var(--komaru-text)]">{user.username}</span>
              {(user.isCrownAdmin || user.isCreator || (user.role && user.role !== 'user')) && <Crown className="w-4 h-4 text-[var(--komaru-accent)]" aria-label="Роль администратора" />}
            </div>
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
                <span className="absolute -top-1 -right-1 w-5 h-5 bg-[var(--komaru-accent)] text-[var(--komaru-text-on-accent)] text-xs font-bold rounded-full flex items-center justify-center">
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
                      className="text-xs text-[var(--komaru-text-muted)] hover:text-[var(--komaru-accent)]"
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