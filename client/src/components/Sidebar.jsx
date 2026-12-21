import React, { useState, useCallback } from 'react'
import { User as UserIcon, LogOut, Home, Bot, Puzzle, Book, Gift, Users, Target, Trophy, Microscope, Folder, Layout, Settings as SettingsIcon, Bell, MessageCircle, Calendar, Mic, LogIn, Shield, Inbox, Package, Minimize, Crown, Search, Eye } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { t } from '../locales/translations'

// Hash-based tab routing: all views use #play, #bots, #puzzles, etc.
const TAB_IDS = ['play', 'bots', 'puzzles', 'analysis', 'learn', 'profile', 'settings']

const TabItem = ({ label, icon, onClick, isActive }) => {
  const handleClick = (e) => {
    e.preventDefault()
    onClick(label)
  }
  return (
    <button
      onClick={handleClick}
      className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-left transition-all duration-200 ease-in-out ${
        isActive
          ? 'bg-komaru-accent/10 text-komaru-accent'
          : 'text-komaru-text hover:bg-komaru-accent/10 hover:text-komaru-accent'
      }`}
    >
      <icon className="w-4 h-4" />
      <span>{label}</span>
    </button>
  )
}

function Sidebar({ currentView, onNavigate, onQuickPlay, user, open, onClose }) {
  const { username, rating, role } = user || {}
  const { language } = useAuth()
  const lang = language || 'ru'

  const handleTabChange = useCallback((viewId) => {
    // Validate viewId
    const validId = TAB_IDS.includes(viewId) ? viewId : 'play'
    onNavigate(validId)
    // Desktop (>= lg): the sidebar stays pinned — do NOT close it on navigation.
    // Mobile: close the overlay sidebar after picking a section.
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      onClose()
    }
  }, [onNavigate, onClose])

  const isActive = (viewId) => currentView === viewId

  // Collapsed state for the "More" section
  const [isMoreExpanded, setIsMoreExpanded] = useState(false)

  return (
    <aside
      className={`fixed inset-y-0 left-0 w-64 bg-[var(--komaru-sbg)] border-r border-komaru-border flex flex-col z-30 transition-all duration-300 ease-in-out ${open ? 'translate-x-0' : 'transform -translate-x-full'}`}
      aria-label="Основное меню"
    >
      {/* Header / Logo Section */}
      <div className="p-4 border-b border-komaru-border flex items-center justify-center">
        <button
          onClick={() => onNavigate('play')}
          className="flex flex-col items-center gap-1 px-2 py-2 rounded-lg hover:bg-komaru-accent/10 transition-colors text-komaru-accent font-medium"
          aria-label="KomaruChess"
        >
          <Crown className="w-6 h-6 text-[var(--komaru-accent)] mb-1" />
          <span className="text-xs font-bold">KomaruChess</span>
        </button>
      </div>

      {/* Navigation Tabs */}
      <nav className="flex-1 flex flex-col gap-1 overflow-y-auto p-2">
        <TabItem
          label={t('play', lang)}
          icon={Home}
          isActive={isActive('play')}
          onClick={() => handleTabChange('play')}
        />
        <TabItem
          label={t('bots', lang)}
          icon={Bot}
          isActive={isActive('bots')}
          onClick={() => handleTabChange('bots')}
        />
        <TabItem
          label={t('puzzles', lang)}
          icon={Puzzle}
          isActive={isActive('puzzles')}
          onClick={() => handleTabChange('puzzles')}
        />
        <TabItem
          label={t('analysis', lang)}
          icon={Microscope}
          isActive={isActive('analysis')}
          onClick={() => handleTabChange('analysis')}
        />
        <TabItem
          label={t('learn', lang)}
          icon={Book}
          isActive={isActive('learn')}
          onClick={() => handleTabChange('learn')}
        />
      </nav>

      {/* More/Toggle Section */}
      <div className="p-2 border-t border-komaru-border">
        <button
          onClick={() => setIsMoreExpanded(!isMoreExpanded)}
          className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-left text-sm font-medium text-komaru-text transition-all duration-200 ease-in-out ${
            isMoreExpanded ? 'bg-komaru-accent/10 text-komaru-accent' : 'text-komaru-text-muted hover:bg-komaru-accent/10 hover:text-komaru-accent'
          }`}
          aria-expanded={isMoreExpanded}
          aria-label={isMoreExpanded ? 'Скрыть ещё' : 'Показать ещё'}
        >
          <span>Ещё</span>
          <svg className="w-4 h-4 transform ${
            isMoreExpanded ? 'rotate-180' : ''
          } transition-transform" viewBox="0 0 24 24" fill="currentColor">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>
        {isMoreExpanded && (
          <div className="mt-2 space-y-1 px-2">
            <button
              onClick={() => onNavigate('friends')}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-all duration-150 ${
                isActive('friends') ? 'bg-komaru-accent/10 text-komaru-accent' : 'text-komaru-text hover:bg-komaru-accent/10 hover:text-komaru-accent'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Играть с друзьями</span>
            </button>
            <button
              onClick={() => onNavigate('leaderboard')}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-all duration-150 ${
                isActive('leaderboard') ? 'bg-komaru-accent/10 text-komaru-accent' : 'text-komaru-text hover:bg-komaru-accent/10 hover:text-komaru-accent'
              }`}
            >
              <Trophy className="w-4 h-4" />
              <span>Турниры</span>
            </button>
            <button
              onClick={() => onNavigate('spectate')}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-all duration-150 ${
                isActive('spectate') ? 'bg-komaru-accent/10 text-komaru-accent' : 'text-komaru-text hover:bg-komaru-accent/10 hover:text-komaru-accent'
              }`}
            >
              <Eye className="w-4 h-4" />
              <span>Смотреть за матчами</span>
            </button>
            <button
              onClick={() => onNavigate('community')}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-all duration-150 ${
                isActive('community') ? 'bg-komaru-accent/10 text-komaru-accent' : 'text-komaru-text hover:bg-komaru-accent/10 hover:text-komaru-accent'
              }`}
            >
              <MessageCircle className="w-4 h-4" />
              <span>Сообщество</span>
            </button>
          </div>
        )}
      </div>

      {/* Profile and Quick Actions at the bottom */}
      <div className="p-2 border-t border-komaru-border mt-auto flex flex-col items-center gap-2">
        {user && (
          <div className="flex flex-col items-center gap-2">
            <UserIcon
              className="w-10 h-10 rounded-full bg-komaru-border border border-komaru-border text-komaru-accent"
            />
            <div className="text-center text-xs text-komaru-textMuted">
              {username || 'User'}
            </div>
            {role && (
              <div className="text-xxs text-komaru-textMuted">
                {role}
              </div>
            )}
          </div>
        )}
        {!user && (
          <button
            onClick={() => onNavigate('profile')}
            className="w-full py-2 px-3 text-left text-sm text-komaru-accent hover:text-komaru-accent/90 rounded transition-colors"
            aria-label="Profile"
          >
            Войти
          </button>
        )}

        {/* Quick action buttons row */}
        <div className="w-full flex flex-col sm:flex-row gap-2">
          <button
            onClick={() => onNavigate('profile')}
            className="flex-1 flex items-center gap-2 px-3 py-2 rounded text-sm font-medium text-komaru-accent hover:bg-komaru-accent/10 transition-all duration-200 ease-in-out"
            aria-label="Профиль"
          >
            <Search className="w-3.5 h-3.5" />
            <span>{t('search', lang)}</span>
          </button>
          <a
            href="/settings"
            onClick={(e) => { e.preventDefault(); onUserAction('settings'); }}
            className="flex-1 flex items-center gap-2 px-3 py-2 rounded text-sm font-medium text-komaru-text hover:bg-komaru-accent/10 hover:text-komaru-accent transition-all duration-200 ease-in-out"
            aria-url="/settings"
          >
            <SettingsIcon className="w-3.5 h-3.5" />
            <span>{t('settings', lang)}</span>
          </a>
          {user && (
            <button
              onClick={() => onUserAction('logout')}
              className="flex-1 flex items-center gap-2 px-3 py-2 rounded text-sm font-medium text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-all duration-200 ease-in-out"
              aria-label="Выйти"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{t('logout', lang)}</span>
            </button>
          )}
        </div>
      </div>
    </aside>
  )
}

export default Sidebar