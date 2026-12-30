import React, { useState, useCallback, useRef } from 'react'
import { LogOut, Home, Bot, Puzzle, Book, Users, Trophy, Microscope, Settings as SettingsIcon, MessageCircle, Crown, Eye, ShoppingBag, Menu, Sun, Moon, User } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { t } from '../locales/translations'
import { BOTS, EXCLUSIVE_BOTS } from '../utils/chess'

// Hash-based tab routing: all views use #play, #bots, #puzzles, etc.
const TAB_IDS = ['play', 'bots', 'puzzles', 'analysis', 'learn', 'friends', 'leaderboard', 'spectate', 'community', 'profile', 'settings', 'shop']

const TabItem = ({ id, label, icon: Icon, onClick, isActive, collapsed, badge, secondaryBadge }) => {
  const handleClick = (e) => {
    e.preventDefault()
    onClick?.(id || label)
  }
  return (
    <button
      type="button"
      onClick={handleClick}
      title={collapsed ? label : undefined}
      className={`relative flex w-full items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-200 ${collapsed ? 'justify-center' : 'gap-2 text-left'} ${
        isActive
          ? 'bg-komaru-accent/10 text-komaru-accent'
          : 'text-komaru-text hover:bg-komaru-accent/10 hover:text-komaru-accent'
      }`}
    >
      <Icon className="w-4 h-4" />
      <span data-sidebar-label aria-hidden={collapsed} className={`min-w-0 flex-1 truncate overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-300 ${collapsed ? 'max-w-0 opacity-0' : 'max-w-[180px] opacity-100'}`}>{label}</span>
      {Number.isFinite(badge) && badge > 0 && <span title={collapsed ? 'Online players' : undefined} className={`${collapsed ? 'absolute -right-1 -top-1 min-w-4 px-1 text-[9px]' : 'ml-auto min-w-5 px-1.5 text-xs'} rounded-full bg-komaru-accent/15 text-center font-mono font-bold tabular-nums text-komaru-accent`}>{badge > 99 ? '99+' : badge}</span>}
      {Number.isFinite(secondaryBadge) && secondaryBadge > 0 && <span title={collapsed ? 'Open challenges' : undefined} className={`${collapsed ? 'absolute -bottom-1 -right-1 min-w-4 px-1 text-[9px]' : 'min-w-5 px-1.5 text-xs'} rounded-full bg-amber-500/15 text-center font-mono font-bold tabular-nums text-amber-400`}>{secondaryBadge > 99 ? '99+' : secondaryBadge}</span>}
    </button>
  )
}

function Sidebar({ currentView, onNavigate, user, open, collapsed = false, onlineCount = 0, openChallengeCount = 0, onCollapsedChange, onClose, onToggleSidebar }) {
  const { username, rating, role } = user || {}
  const { language, logout } = useAuth()
  const { toggleTheme, isDark } = useTheme()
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

  const openLearnModule = useCallback((moduleId) => {
    try { sessionStorage.setItem('komaru_learn_module', moduleId) } catch {}
    onNavigate?.('learn')
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('komaru:learn-module', { detail: moduleId }))
    }
  }, [onNavigate])

  const isActive = (viewId) => currentView === viewId

  const [isMoreExpanded, setIsMoreExpanded] = useState(false)
  const [hoverExpanded, setHoverExpanded] = useState(false)
  const handleMouseEnter = () => {
    if (collapsed && window.innerWidth >= 1024) {
      setHoverExpanded(true)
      onCollapsedChange?.(false)
    }
  }
  const handleMouseLeave = () => {
    if (hoverExpanded) {
      setHoverExpanded(false)
      onCollapsedChange?.(true)
    }
  }

  const puzzlesSolved = Math.max(0, Number(user?.puzzlesSolved) || 0)
  const availableBots = BOTS.length + 20 + Math.min(EXCLUSIVE_BOTS.length, Math.floor(puzzlesSolved / 5))

  return (
    <aside
      data-testid="sidebar"
      data-collapsed={collapsed}
      className={`komaru-sidebar fixed left-0 top-16 bottom-0 ${collapsed ? 'w-[68px]' : 'w-[240px]'} overflow-hidden bg-[var(--komaru-sbg)] border-r border-komaru-border flex flex-col z-30 transition-[width] duration-300 ease-in-out ${open ? 'translate-x-0' : '-translate-x-full'}`}
      aria-label={t('menu', lang)}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* Menu toggle + logo (top-left corner) */}
      <div className={`flex border-b border-komaru-border ${collapsed ? 'flex-col items-center gap-1 px-2 py-1' : 'items-center gap-1 px-2 py-1'}`}>
        <button type="button" data-testid="sidebar-menu-toggle" onClick={() => onToggleSidebar?.()} className="flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-semibold text-komaru-text transition-colors hover:bg-komaru-accent/10 hover:text-komaru-accent" aria-label={t('menu', lang)} title={t('menu', lang)}>
          <Menu className="h-5 w-5 shrink-0" />
          <span data-sidebar-label aria-hidden={collapsed} className={`whitespace-nowrap overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-300 ${collapsed ? 'max-w-0 opacity-0' : 'max-w-[180px] opacity-100'}`}>{t('menu', lang)}</span>
        </button>
      </div>

      {/* Navigation Tabs - always visible, with label truncation on collapse */}
      <nav className="flex-1 flex flex-col gap-1 overflow-y-auto p-2">
        <TabItem
          id="play"
          label={t('play', lang)}
          icon={Home}
          onClick={handleTabChange}
          isActive={isActive('play')}
          collapsed={collapsed}
          badge={onlineCount}
          secondaryBadge={openChallengeCount}
        />
        <TabItem
          id="bots"
          label={t('bots', lang)}
          icon={Bot}
          onClick={handleTabChange}
          isActive={isActive('bots')}
          collapsed={collapsed}
        />
        <TabItem
          id="puzzles"
          label={t('puzzles', lang)}
          icon={Puzzle}
          onClick={handleTabChange}
          isActive={isActive('puzzles')}
          collapsed={collapsed}
          badge={puzzlesSolved}
        />
        <TabItem
          id="analysis"
          label={t('analysis', lang)}
          icon={Microscope}
          onClick={handleTabChange}
          isActive={isActive('analysis')}
          collapsed={collapsed}
        />
        <TabItem
          id="learn"
          label={t('learn', lang)}
          icon={Book}
          onClick={handleTabChange}
          isActive={isActive('learn')}
          collapsed={collapsed}
        />
      </nav>

      {/* More/Toggle Section - expands on hover or click */}
      <div className="p-2 border-t border-komaru-border">
        <button onClick={() => setIsMoreExpanded(value => !value)} title={collapsed ? 'Ещё' : undefined} aria-expanded={isMoreExpanded} aria-label={isMoreExpanded ? 'Скрыть ещё' : 'Показать ещё'} className={`w-full rounded-lg px-3 py-2 text-sm font-medium text-komaru-text transition-colors ${collapsed ? 'flex justify-center' : 'flex items-center justify-between text-left'} ${isMoreExpanded ? 'bg-komaru-accent/10 text-komaru-accent' : 'hover:bg-komaru-accent/10 hover:text-komaru-accent'}`}>
          <span data-sidebar-label aria-hidden={collapsed} className={` overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-300 ${collapsed ? 'max-w-0 opacity-0' : 'max-w-[180px] opacity-100'}`}>{isMoreExpanded ? 'Меньше' : 'Ещё'}</span>
          <svg className={`h-4 w-4 transition-transform ${isMoreExpanded ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="currentColor"><path d="M9 5l7 7-7 7" /></svg>
        </button>
        {isMoreExpanded && (
          <div className="mt-2 space-y-1">
            <button
              title={collapsed ? 'Играть с друзьями' : undefined}
              onClick={() => {
                try { sessionStorage.setItem('komaru_play_tab', 'friend') } catch {}
                onNavigate('play')
                window.dispatchEvent(new CustomEvent('komaru:select-play-tab', { detail: 'friend' }))
              }}
              className={`flex w-full items-center ${collapsed ? 'justify-center' : 'gap-2'} px-3 py-2 rounded-lg text-sm transition-colors duration-150 ${
                isActive('friends') ? 'bg-komaru-accent/10 text-komaru-accent' : 'text-komaru-text hover:bg-komaru-accent/10 hover:text-komaru-accent'
              }`}
            >
              <Users className="w-4 h-4" />
              <span data-sidebar-label aria-hidden={collapsed} className={` overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-300 ${collapsed ? 'max-w-0 opacity-0' : 'max-w-[180px] opacity-100'}`}>Играть с друзьями</span>
            </button>
            <button
              title={collapsed ? 'Турниры' : undefined}
              onClick={() => onNavigate('leaderboard')}
              className={`flex w-full items-center ${collapsed ? 'justify-center' : 'gap-2'} px-3 py-2 rounded-lg text-sm transition-colors duration-150 ${
                isActive('leaderboard') ? 'bg-komaru-accent/10 text-komaru-accent' : 'text-komaru-text hover:bg-komaru-accent/10 hover:text-komaru-accent'
              }`}
            >
              <Trophy className="w-4 h-4" />
              <span data-sidebar-label aria-hidden={collapsed} className={` overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-300 ${collapsed ? 'max-w-0 opacity-0' : 'max-w-[180px] opacity-100'}`}>Турниры</span>
            </button>
            <button
              title={collapsed ? 'Смотреть за матчами' : undefined}
              onClick={() => onNavigate('spectate')}
              className={`flex w-full items-center ${collapsed ? 'justify-center' : 'gap-2'} px-3 py-2 rounded-lg text-sm transition-colors duration-150 ${
                isActive('spectate') ? 'bg-komaru-accent/10 text-komaru-accent' : 'text-komaru-text hover:bg-komaru-accent/10 hover:text-komaru-accent'
              }`}
            >
              <Eye className="w-4 h-4" />
              <span data-sidebar-label aria-hidden={collapsed} className={` overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-300 ${collapsed ? 'max-w-0 opacity-0' : 'max-w-[180px] opacity-100'}`}>Смотреть за матчами</span>
            </button>
            <button
              title={collapsed ? 'Сообщество' : undefined}
              onClick={() => onNavigate('community')}
              className={`flex w-full items-center ${collapsed ? 'justify-center' : 'gap-2'} px-3 py-2 rounded-lg text-sm transition-colors duration-150 ${
                isActive('community') ? 'bg-komaru-accent/10 text-komaru-accent' : 'text-komaru-text hover:bg-komaru-accent/10 hover:text-komaru-accent'
              }`}
            >
              <MessageCircle className="w-4 h-4" />
              <span data-sidebar-label aria-hidden={collapsed} className={` overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-300 ${collapsed ? 'max-w-0 opacity-0' : 'max-w-[180px] opacity-100'}`}>Сообщество</span>
            </button>
            <button type="button" data-testid="sidebar-shop" title={collapsed ? 'Магазин' : undefined} onClick={() => handleTabChange('shop')} className={`flex w-full items-center ${collapsed ? 'justify-center' : 'gap-2'} rounded-lg px-3 py-2 text-sm transition-colors duration-150 ${isActive('shop') ? 'bg-komaru-accent/10 text-komaru-accent' : 'text-komaru-text hover:bg-komaru-accent/10 hover:text-komaru-accent'}`}>
              <ShoppingBag className="h-4 w-4" />
              <span data-sidebar-label aria-hidden={collapsed} className={` overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-300 ${collapsed ? 'max-w-0 opacity-0' : 'max-w-[180px] opacity-100'}`}>Магазин</span>
            </button>
            <div className="my-1 border-t border-komaru-border/70" aria-hidden="true" />
            <button type="button" data-testid="sidebar-learn-coach" title={collapsed ? 'Coach' : undefined} onClick={() => openLearnModule('coach')} className={`flex w-full items-center ${collapsed ? 'justify-center' : 'gap-2'} rounded-lg px-3 py-2 text-sm transition-colors duration-150 ${isActive('learn') ? 'bg-komaru-accent/10 text-komaru-accent' : 'text-komaru-text hover:bg-komaru-accent/10 hover:text-komaru-accent'}`}>
              <Bot className="h-4 w-4" />
              <span data-sidebar-label aria-hidden={collapsed} className={` overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-300 ${collapsed ? 'max-w-0 opacity-0' : 'max-w-[180px] opacity-100'}`}>Coach</span>
            </button>
            <button type="button" data-testid="sidebar-learn-rules" title={collapsed ? 'Правила' : undefined} onClick={() => openLearnModule('rules')} className={`flex w-full items-center ${collapsed ? 'justify-center' : 'gap-2'} rounded-lg px-3 py-2 text-sm transition-colors duration-150 ${isActive('learn') ? 'bg-komaru-accent/10 text-komaru-accent' : 'text-komaru-text hover:bg-komaru-accent/10 hover:text-komaru-accent'}`}>
              <Book className="h-4 w-4" />
              <span data-sidebar-label aria-hidden={collapsed} className={` overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-300 ${collapsed ? 'max-w-0 opacity-0' : 'max-w-[180px] opacity-100'}`}>Правила</span>
            </button>
            <button type="button" data-testid="sidebar-learn-glossary" title={collapsed ? 'Глоссарий' : undefined} onClick={() => openLearnModule('glossary')} className={`flex w-full items-center ${collapsed ? 'justify-center' : 'gap-2'} rounded-lg px-3 py-2 text-sm transition-colors duration-150 ${isActive('learn') ? 'bg-komaru-accent/10 text-komaru-accent' : 'text-komaru-text hover:bg-komaru-accent/10 hover:text-komaru-accent'}`}>
              <MessageCircle className="h-4 w-4" />
              <span data-sidebar-label aria-hidden={collapsed} className={` overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-300 ${collapsed ? 'max-w-0 opacity-0' : 'max-w-[180px] opacity-100'}`}>Глоссарий</span>
            </button>
          </div>
        )}

        {/* Quick links when expanded - show key actions */}
        {isMoreExpanded && (
          <div className="mt-4 pt-4 border-t border-komaru-border/70">
            <button type="button" title="Найти друзей" onClick={() => onNavigate('friends')} className="flex w-full items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors duration-150 text-komaru-text hover:bg-komaru-accent/10 hover:text-komaru-accent">
              <Users className="w-3.5 h-3.5" />Найти друзей
            </button>
            <button type="button" title="Настройки" onClick={() => onNavigate('settings')} className="flex w-full items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors duration-150 text-komaru-text hover:bg-komaru-accent/10 hover:text-komaru-accent">
              <SettingsIcon className="w-3.5 h-3.5" />Настройки
            </button>
          </div>
        )}
      </div>

      {/* Compact profile row (Chess.com style): avatar, nick, crown, theme / settings / logout - ALWAYS at bottom */}
      <div className="komaru-sidebar-profile mt-auto overflow-hidden border-t border-komaru-border p-2">
        {user ? (
          <div className={`flex min-w-0 items-center ${collapsed ? 'justify-center' : 'gap-1'}`}>
            <button type="button" data-testid="sidebar-profile" aria-label={username ? `Профиль ${username}` : 'Профиль'} title={username || 'Профиль'} onClick={() => handleTabChange('profile')} className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-lg p-1 transition-colors hover:bg-komaru-accent/10">
              {user.avatar ? <img src={user.avatar} alt={username || 'Профиль'} className="h-8 w-8 shrink-0 rounded-full border border-komaru-border object-cover" /> : <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-komaru-accent/15 text-sm font-bold text-komaru-accent">{username?.[0]?.toUpperCase() || '?'}</span>}
              {!collapsed && (
                <span className="flex min-w-0 items-center gap-1">
                  <span data-sidebar-label className="komaru-sidebar-nick truncate text-sm font-semibold">{username || 'Игрок'}</span>
                  {(user.isCrownAdmin || user.isCreator || role) && <Crown className="h-3.5 w-3.5 shrink-0 text-komaru-accent" aria-label="Роль администратора" />}
                </span>
              )}
            </button>
            {!collapsed && (
              <div className="flex shrink-0 items-center">
                <button type="button" data-testid="sidebar-theme" onClick={toggleTheme} title={isDark ? 'Светлая тема' : 'Тёмная тема'} aria-label={isDark ? 'Светлая тема' : 'Тёмная тема'} className="flex h-8 w-8 items-center justify-center rounded-lg text-komaru-text transition-colors hover:bg-komaru-accent/10 hover:text-komaru-accent">
                  {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </button>
                <button type="button" data-testid="sidebar-settings" onClick={() => handleTabChange('settings')} title={t('settings', lang)} aria-label={t('settings', lang)} className="flex h-8 w-8 items-center justify-center rounded-lg text-komaru-text transition-colors hover:bg-komaru-accent/10 hover:text-komaru-accent">
                  <SettingsIcon className="h-4 w-4" />
                </button>
                <button type="button" data-testid="sidebar-logout" onClick={() => logout()} title={t('logout', lang)} aria-label={t('logout', lang)} className="flex h-8 w-8 items-center justify-center rounded-lg text-komaru-text transition-colors hover:bg-red-500/10 hover:text-red-400">
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        ) : (
          <button onClick={() => onNavigate('profile')} title={collapsed ? 'Войти' : undefined} className={`w-full rounded px-3 py-2 text-sm text-komaru-accent transition-colors hover:text-komaru-accent/90 ${collapsed ? 'flex justify-center' : 'text-left'}`} aria-label="Войти">
            {collapsed ? <User className="h-4 w-4" /> : 'Войти'}
          </button>
        )}
      </div>
    </aside>
  )
}

export default Sidebar