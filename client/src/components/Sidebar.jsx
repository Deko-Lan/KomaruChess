import React, { useCallback } from 'react'
import { User as UserIcon, LogOut, Home, Bot, Puzzle, Book, Gift, Users, Target, Trophy, Microscope, Folder, Layout, Settings as SettingsIcon, Bell, MessageCircle, Calendar, Mic, LogIn, Shield, Inbox, Package, Minimize } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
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
  const { username, rating } = user || {}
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

  return (
    <aside
      className={`fixed inset-y-0 left-0 w-64 bg-[var(--komaru-sbg)] border-r border-komaru-border flex flex-col z-30 transition-all duration-300 ease-in-out ${open ? 'translate-x-0' : 'transform -translate-x-full'}`}
      aria-label="Основное меню"
    >
      {/* Header / Account Section */}
      <div className="p-4 border-b border-komaru-border flex flex-col items-center gap-2">
        {user && (
          <div className="flex flex-col items-center gap-1">
            <UserIcon
              className="w-10 h-10 rounded-full bg-komaru-border border border-komaru-border text-komaru-accent"
            />
            <div className="text-center text-xs text-komaru-textMuted">
              {username || 'User'}
            </div>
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
        <TabItem
          label={t('profile', lang)}
          icon={UserIcon}
          isActive={isActive('profile')}
          onClick={() => handleTabChange('profile')}
        />
        <TabItem
          label={t('settings', lang)}
          icon={SettingsIcon}
          isActive={isActive('settings')}
          onClick={() => handleTabChange('settings')}
        />
      </nav>

      {/* Quick Play and Footer */}
      <div className="p-2 border-t border-komaru-border flex flex-col gap-2">
        <button
          onClick={() => onQuickPlay && onQuickPlay()}
          className="flex items-center gap-2 px-3 py-2 rounded text-sm font-medium text-komaru-accent hover:bg-komaru-accent/10 transition-all duration-200 ease-in-out"
          aria-label="Быстрая игра"
        >
          <Home className="w-4 h-4" />
          <span>Быстрая игра</span>
        </button>

        {user && (
          <>
            <hr className="my-2 border-komaru-border" />
            <button
              onClick={onClose}
              className="flex items-center gap-2 px-3 py-2 rounded text-sm text-komaru-textMuted hover:text-komaru-accent transition-all duration-200 ease-in-out"
              aria-label="Выход"
            >
              <LogOut className="w-4 h-4" />
              <span>Выйти</span>
            </button>
          </>
        )}
      </div>
    </aside>
  )
}

export default Sidebar