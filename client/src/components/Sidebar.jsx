import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import {
  LogOut, Home, Bot, Puzzle, Book, Users, Trophy, Microscope, Settings as SettingsIcon,
  MessageCircle, Crown, Eye, ShoppingBag, Menu, Sun, Moon, User, ChevronDown, Search,
  Bell, MessageSquare, UserPlus, Check, X, Send, MoreHorizontal, GraduationCap, Shuffle,
  Gamepad2, Sparkles, Swords, Grid2x2,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { t } from '../locales/translations'
import api from '../services/api'
import CountryFlag from './CountryFlag'

const TAB_IDS = ['play', 'bots', 'puzzles', 'analysis', 'learn', 'friends', 'leaderboard', 'spectate', 'community', 'profile', 'settings', 'shop', 'other']

const NAV_GROUPS = [
  {
    id: 'play', labelKey: 'play', ru: 'Играть', en: 'Play', icon: Home,
    items: [
      { id: 'play', label: 'Играть онлайн', en: 'Play online', icon: Home },
      { id: 'bots', label: 'Боты', en: 'Bots', icon: Bot },
      { id: 'play', tab: 'friend', label: 'С друзьями', en: 'Play a friend', icon: UserPlus },
      { id: 'bots', mode: 'chess960', label: 'Варианты (Chess960)', en: 'Variants (Chess960)', icon: Shuffle },
    ],
  },
  {
    id: 'puzzles', labelKey: 'puzzles', ru: 'Задачи', en: 'Puzzles', icon: Puzzle,
    items: [
      { id: 'puzzles', mode: 'practice', label: 'Практика', en: 'Practice', icon: Puzzle },
      { id: 'puzzles', mode: 'daily', label: 'Задача дня', en: 'Daily puzzle', icon: Sparkles },
      { id: 'puzzles', mode: 'rush', label: 'Puzzle Rush', en: 'Puzzle Rush', icon: Swords },
      { id: 'puzzles', mode: 'solo', label: 'Одиночные шахматы', en: 'Solo chess', icon: Gamepad2 },
    ],
  },
  {
    id: 'learn', labelKey: 'learn', ru: 'Обучение', en: 'Learn', icon: Book,
    items: [
      { id: 'learn', module: 'coach', label: 'Тренер', en: 'Coach', icon: GraduationCap },
      { id: 'learn', label: 'Уроки', en: 'Lessons', icon: Book },
      { id: 'learn', module: 'rules', label: 'Правила', en: 'Rules', icon: Book },
      { id: 'learn', module: 'glossary', label: 'Шахматный словарь', en: 'Glossary', icon: MessageCircle },
    ],
  },
  {
    id: 'analysis', labelKey: 'analysis', ru: 'Анализ', en: 'Analysis', icon: Microscope,
    items: [
      { id: 'analysis', label: 'Анализ партии', en: 'Game analysis', icon: Microscope },
    ],
  },
  {
    id: 'community', ru: 'Сообщество', en: 'Community', icon: Users,
    items: [
      { id: 'community', label: 'Тир-лист и зал славы', en: 'Tier list & hall of fame', icon: Trophy },
      { id: 'leaderboard', label: 'Турниры', en: 'Tournaments', icon: Grid2x2 },
      { id: 'spectate', label: 'Смотреть партии', en: 'Watch games', icon: Eye },
    ],
  },
  {
    id: 'friends', ru: 'Друзья', en: 'Friends', icon: Users,
    items: [
      { id: 'friends', label: 'Мои друзья', en: 'My friends', icon: Users },
      { id: 'play', tab: 'friend', label: 'Пригласить на игру', en: 'Challenge a friend', icon: Swords },
    ],
  },
  {
    id: 'shop', ru: 'Магазин', en: 'Shop', icon: ShoppingBag,
    items: [
      { id: 'shop', label: 'Магазин и коллекция', en: 'Shop & collection', icon: ShoppingBag },
    ],
  },
  {
    id: 'other', ru: 'Другое', en: 'More', icon: MoreHorizontal,
    items: [
      { id: 'other', label: 'Все разделы', en: 'All sections', icon: MoreHorizontal },
    ],
  },
]

const FRIEND_DEMO_KEY = 'komaru_friend_requests_cache'

function readLocalJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw)
    return parsed ?? fallback
  } catch {
    return fallback
  }
}

function getChatKey(userId) { return `komaru_chats_${userId || 'guest'}` }

// ---------------------------------------------------------------------------
// Collapsible navigation group. The flyout itself is rendered exactly ONCE
// by the Sidebar (single portal popup, never overlapping menus); this
// component only reports hover / click on its own button.
// ---------------------------------------------------------------------------
function NavGroup({ group, collapsed, isActive, lang, hovered, onHover, onHoverEnd, onSelect }) {
  const buttonRef = useRef(null)
  const Icon = group.icon
  const label = lang === 'ru' ? group.ru : group.en
  const active = group.items.some(item => item.id === group.id) || (group.id === 'play' && isActive('bots'))

  const handleHover = () => {
    const rect = buttonRef.current?.getBoundingClientRect()
    if (rect) onHover(group.id, rect)
  }

  return (
    <div className="relative">
      {/* Hover zone is strictly this button: empty space beside the
          collapsed sidebar can never trigger the flyout. */}
      <button
        ref={buttonRef}
        type="button"
        data-testid={`sidebar-group-${group.id}`}
        title={collapsed ? label : undefined}
        aria-haspopup="true"
        aria-expanded={hovered}
        onMouseEnter={handleHover}
        onMouseLeave={onHoverEnd}
        onFocus={handleHover}
        onBlur={onHoverEnd}
        onClick={() => onSelect(group.id)}
        className={`relative flex w-full items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-200 ${collapsed ? 'justify-center' : 'gap-2 text-left'} ${active ? 'bg-komaru-accent/10 text-komaru-text' : 'text-komaru-text hover:bg-komaru-accent/10'}`}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span aria-hidden={collapsed} className={`min-w-0 flex-1 truncate overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-300 ${collapsed ? 'max-w-0 opacity-0' : 'max-w-[170px] opacity-100'}`}>{label}</span>
        {!collapsed && <ChevronDown className={`h-3.5 w-3.5 shrink-0 opacity-60 transition-transform duration-200 ${hovered ? 'rotate-180' : ''}`} />}
        {collapsed && <span className="sr-only">{label}</span>}
      </button>
    </div>
  )
}


// ---------------------------------------------------------------------------
// Bottom profile row + 4 quick action icons with popovers
// ---------------------------------------------------------------------------
function SidebarProfile({ user, collapsed, lang, socket, notifications = [], onDismissNotification, onNavigate, onAction }) {
  const { logout, language } = useAuth()
  const { toggleTheme, isDark } = useTheme()
  const languageCode = language || lang || 'ru'
  const [panel, setPanel] = useState(null)
  const [friendTab, setFriendTab] = useState('friends')
  const [friends, setFriends] = useState(() => Array.isArray(user?.friends) ? user.friends : [])
  const [requests, setRequests] = useState(() => readLocalJson(FRIEND_DEMO_KEY, []))
  const [friendQuery, setFriendQuery] = useState('')
  const [friendResults, setFriendResults] = useState([])
  const [friendNote, setFriendNote] = useState('')
  const [chats, setChats] = useState(() => readLocalJson(getChatKey(user?.id), []))
  const [activeChatId, setActiveChatId] = useState(null)
  const [chatDraft, setChatDraft] = useState('')
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [readIds, setReadIds] = useState([])
  const [popoverPos, setPopoverPos] = useState({ left: 238, bottom: 200 })
  const popRef = useRef(null)
  const popoverRef = useRef(null)

  const userId = user?.id || 'guest'
  const chatKey = getChatKey(userId)

  useEffect(() => {
    if (Array.isArray(user?.friends)) setFriends(user.friends)
  }, [user?.friends])

  useEffect(() => {
    let cancelled = false
    const loadRequests = async () => {
      try {
        const data = await api.getFriendRequests()
        if (cancelled) return
        const list = Array.isArray(data?.requests) ? data.requests : Array.isArray(data) ? data : null
        if (!list) return
        setRequests(list)
        try { localStorage.setItem(FRIEND_DEMO_KEY, JSON.stringify(list)) } catch {}
      } catch {}
    }
    loadRequests()
    return () => { cancelled = true }
  }, [userId])

  useEffect(() => {
    const syncChats = (event) => {
      if (event.key && event.key !== chatKey) return
      setChats(readLocalJson(chatKey, []))
    }
    window.addEventListener('storage', syncChats)
    window.addEventListener('komaru:chats-change', syncChats)
    return () => {
      window.removeEventListener('storage', syncChats)
      window.removeEventListener('komaru:chats-change', syncChats)
    }
  }, [chatKey])

  useEffect(() => {
    if (!panel) return undefined
    const handleOutside = (event) => {
      const insideTrigger = popRef.current && popRef.current.contains(event.target)
      const insidePopover = popoverRef.current && popoverRef.current.contains(event.target)
      if (!insideTrigger && !insidePopover) setPanel(null)
    }
    const handleKey = (event) => { if (event.key === 'Escape') setPanel(null) }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [panel])

  const togglePanel = (name) => {
    if (panel === name) { setPanel(null); return }
    if (typeof window !== 'undefined') {
      const rect = popRef.current?.getBoundingClientRect()
      const width = Math.min(352, window.innerWidth - 24)
      const preferredLeft = collapsed ? 76 : (rect ? rect.right + 8 : 238)
      setPopoverPos({
        left: Math.max(8, Math.min(preferredLeft, window.innerWidth - width - 8)),
        bottom: Math.max(12, (rect ? window.innerHeight - rect.top : 190) + 8),
      })
    }
    setPanel(name)
  }

  const saveChats = (next) => {
    setChats(next)
    try { localStorage.setItem(chatKey, JSON.stringify(next)) } catch {}
    window.dispatchEvent(new CustomEvent('komaru:chats-change'))
  }

  const incomingRequests = requests.filter(item => item?.fromUser || item?.senderName || item?.from)
  const requestCount = incomingRequests.length

  // Friends popover --------------------------------------------------------
  const refreshFriends = async () => {
    try {
      const [friendsData, requestsData] = await Promise.all([api.getFriends(), api.getFriendRequests()])
      const friendList = Array.isArray(friendsData?.friends) ? friendsData.friends : Array.isArray(friendsData) ? friendsData : null
      const requestList = Array.isArray(requestsData?.requests) ? requestsData.requests : Array.isArray(requestsData) ? requestsData : null
      if (!friendList || !requestList) return
      setFriends(friendList)
      setRequests(requestList)
      try { localStorage.setItem(FRIEND_DEMO_KEY, JSON.stringify(requestList)) } catch {}
    } catch {}
  }
  useEffect(() => {
    if (panel === 'friends') refreshFriends()
  }, [panel])

  const handleAcceptRequest = async (request) => {
    const id = request.id || request.requestId
    try { await api.acceptFriendRequest(id) } catch {}
    setRequests(prev => prev.filter(item => item !== request))
    const sender = request.fromUser || {}
    setFriends(prev => prev.some(friend => friend.id === sender.id || friend.username === (sender.username || request.senderName)) ? prev : [...prev, { id: sender.id || id, username: sender.username || request.senderName || 'Игрок', rating: sender.rating, online: false }])
  }
  const handleRejectRequest = async (request) => {
    const id = request.id || request.requestId
    try { await api.rejectFriendRequest(id) } catch {}
    setRequests(prev => prev.filter(item => item !== request))
  }
  const handleFriendSearch = async (event) => {
    event.preventDefault()
    const query = friendQuery.trim()
    if (!query) return
    setFriendNote('')
    try {
      const data = await api.searchUsers(query)
      const users = Array.isArray(data?.users) ? data.users : Array.isArray(data) ? data : []
      setFriendResults(users.filter(item => item && item.username))
    } catch {
      setFriendResults([])
      setFriendNote(lang === 'ru' ? 'Поиск недоступен без соединения с сервером.' : 'Search is unavailable offline.')
    }
  }
  const handleAddFriend = async (person) => {
    try {
      await api.sendFriendRequest(person.username)
      setFriendNote(lang === 'ru' ? `Запрос отправлен: ${person.username}` : `Request sent to ${person.username}`)
    } catch {
      setFriendNote(lang === 'ru' ? 'Не удалось отправить запрос.' : 'Could not send request.')
    }
  }
  const startChatWith = (friend) => {
    const name = friend.username || friend.name || 'Игрок'
    const existing = chats.find(chat => chat.name === name)
    if (existing) {
      setActiveChatId(existing.id)
      setPanel('messages')
      return
    }
    const chat = { id: `chat_${Date.now()}`, name, messages: [] }
    saveChats([chat, ...chats])
    setActiveChatId(chat.id)
    setPanel('messages')
  }
  const openNewChat = () => {
    const name = friendQuery.trim() || (lang === 'ru' ? 'Новый чат' : 'New chat')
    const chat = { id: `chat_${Date.now()}`, name, messages: [] }
    saveChats([chat, ...chats])
    setActiveChatId(chat.id)
    setFriendQuery('')
    setPanel('messages')
  }
  const sendMessage = () => {
    const text = chatDraft.trim()
    if (!text || !activeChatId) return
    const next = chats.map(chat => chat.id === activeChatId
      ? { ...chat, messages: [...(chat.messages || []), { id: `m_${Date.now()}`, from: user?.username || 'Вы', text, at: Date.now() }] }
      : chat)
    saveChats(next)
    setChatDraft('')
    try { socket?.emit?.('chat:send', { to: chats.find(c => c.id === activeChatId)?.name, message: text }) } catch {}
  }

  const visibleNotifications = (Array.isArray(notifications) ? notifications : []).filter(item => !unreadOnly || !item.read)

  if (!user) {
    return (
      <div className="komaru-sidebar-profile mt-auto overflow-hidden border-t border-komaru-border p-2">
        <button type="button" onClick={() => onNavigate?.('profile')} className="w-full rounded-lg px-3 py-2 text-sm text-komaru-text hover:bg-komaru-accent/10" aria-label="Войти">
          {collapsed ? <User className="mx-auto h-4 w-4" /> : (lang === 'ru' ? 'Войти' : 'Sign in')}
        </button>
      </div>
    )
  }

  return (
    <div className="komaru-sidebar-profile relative mt-auto border-t border-komaru-border p-2" ref={popRef}>
      {/* Search (hidden when collapsed) */}
      {!collapsed && (
        <div className="relative mb-2">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-komaru-textMuted" />
          <input
            type="search"
            data-testid="sidebar-search"
            value={friendQuery}
            onChange={(event) => setFriendQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                onNavigate?.('friends')
              }
            }}
            placeholder={lang === 'ru' ? 'Поиск игроков…' : 'Search players…'}
            className="w-full rounded-lg border border-komaru-border bg-komaru-bg py-1.5 pl-8 pr-2 text-xs text-komaru-text placeholder-komaru-textMuted focus:border-komaru-accent focus:outline-none"
          />
        </div>
      )}

      {/* Profile row */}
      <button
        type="button"
        data-testid="sidebar-profile"
        aria-label={user.username ? `Профиль ${user.username}` : 'Профиль'}
        title={user.username || 'Профиль'}
        onClick={() => onNavigate?.('profile')}
        className={`flex w-full min-w-0 items-center overflow-hidden rounded-lg p-1.5 transition-colors hover:bg-komaru-accent/10 ${collapsed ? 'justify-center' : 'gap-2'}`}
      >
        {user.avatar ? (
          <img src={user.avatar} alt={user.username || 'Профиль'} className="h-9 w-9 shrink-0 rounded-full border border-komaru-border object-cover" />
        ) : (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-komaru-accent/15 text-sm font-bold text-komaru-text">{user.username?.[0]?.toUpperCase() || '?'}</span>
        )}
        {!collapsed && (
          <span className="flex min-w-0 flex-1 items-center gap-1.5">
            <span className="komaru-sidebar-nick truncate text-sm font-semibold">{user.username || (lang === 'ru' ? 'Игрок' : 'Player')}</span>
            {user.country && user.country !== 'ANON' && <CountryFlag code={user.country} className="h-3 w-4 shrink-0" />}
            {(user.isCrownAdmin || user.isCreator || (user.role && user.role !== 'user')) && <Crown className="h-3.5 w-3.5 shrink-0 text-komaru-text" aria-label="Роль администратора" />}
          </span>
        )}
      </button>

      {/* 4 quick action icons */}
      <div className={`mt-2 grid ${collapsed ? 'grid-cols-1 gap-1' : 'grid-cols-4'} items-center`}>
        <button
          type="button"
          data-testid="sidebar-friends"
          title={lang === 'ru' ? 'Друзья' : 'Friends'}
          aria-label={lang === 'ru' ? 'Друзья' : 'Friends'}
          onClick={() => togglePanel('friends')}
          className={`relative flex h-9 items-center justify-center rounded-lg transition-colors ${panel === 'friends' ? 'bg-komaru-accent/15 text-komaru-text' : 'text-komaru-text hover:bg-komaru-accent/10'}`}
        >
          <Users className="h-4 w-4" />
          {requestCount > 0 && (
            <span data-testid="sidebar-friend-requests-badge" className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">{requestCount > 9 ? '9+' : requestCount}</span>
          )}
        </button>
        <button
          type="button"
          data-testid="sidebar-messages"
          title={lang === 'ru' ? 'Сообщения' : 'Messages'}
          aria-label={lang === 'ru' ? 'Сообщения' : 'Messages'}
          onClick={() => togglePanel('messages')}
          className={`relative flex h-9 items-center justify-center rounded-lg transition-colors ${panel === 'messages' ? 'bg-komaru-accent/15 text-komaru-text' : 'text-komaru-text hover:bg-komaru-accent/10'}`}
        >
          <MessageSquare className="h-4 w-4" />
        </button>
        <button
          type="button"
          data-testid="sidebar-notifications"
          title={lang === 'ru' ? 'Уведомления' : 'Notifications'}
          aria-label={lang === 'ru' ? 'Уведомления' : 'Notifications'}
          onClick={() => togglePanel('notifications')}
          className={`relative flex h-9 items-center justify-center rounded-lg transition-colors ${panel === 'notifications' ? 'bg-komaru-accent/15 text-komaru-text' : 'text-komaru-text hover:bg-komaru-accent/10'}`}
        >
          <Bell className="h-4 w-4" />
          {notifications.some(item => !item.read) && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-komaru-accent" />}
        </button>
        <button
          type="button"
          data-testid="sidebar-settings"
          title={t('settings', languageCode)}
          aria-label={t('settings', languageCode)}
          onClick={() => { setPanel(null); onNavigate?.('settings') }}
          className="flex h-9 items-center justify-center rounded-lg text-komaru-text transition-colors hover:bg-komaru-accent/10"
        >
          <SettingsIcon className="h-4 w-4" />
        </button>
      </div>

      {!collapsed && (
        <div className="mt-1 flex items-center justify-between px-1">
          <button type="button" data-testid="sidebar-theme" onClick={toggleTheme} title={isDark ? 'Светлая тема' : 'Тёмная тема'} aria-label={isDark ? 'Светлая тема' : 'Тёмная тема'} className="flex h-8 w-8 items-center justify-center rounded-lg text-komaru-text transition-colors hover:bg-komaru-accent/10">
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button type="button" data-testid="sidebar-logout" onClick={() => logout()} title={t('logout', languageCode)} aria-label={t('logout', languageCode)} className="flex h-8 w-8 items-center justify-center rounded-lg text-komaru-text transition-colors hover:bg-red-500/10 hover:text-red-400">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Popovers ----------------------------------------------------------- */}
      {panel && createPortal((
        <div
          ref={popoverRef}
          data-testid={`sidebar-popover-${panel}`}
          style={{ left: popoverPos.left, bottom: popoverPos.bottom, width: 'min(22rem, calc(100vw - 1.5rem))' }}
          className="komaru-popover fixed z-[80] overflow-hidden rounded-2xl border border-komaru-border bg-[var(--komaru-card)] shadow-2xl"
        >
          {panel === 'friends' && (
            <div className="flex max-h-[30rem] flex-col">
              <div className="flex items-center justify-between border-b border-komaru-border px-4 py-3">
                <h3 className="text-sm font-bold text-komaru-text">{lang === 'ru' ? 'Друзья' : 'Friends'}</h3>
                <div className="flex gap-1 rounded-lg bg-komaru-bg p-0.5">
                  {[['friends', lang === 'ru' ? 'Друзья' : 'Friends'], ['requests', lang === 'ru' ? 'Запросы' : 'Requests']].map(([id, text]) => (
                    <button key={id} type="button" onClick={() => setFriendTab(id)} className={`rounded-md px-2.5 py-1 text-xs font-medium ${friendTab === id ? 'bg-komaru-accent/15 text-komaru-text' : 'text-komaru-textMuted hover:text-komaru-text'}`}>
                      {text}{id === 'requests' && requestCount > 0 ? ` (${requestCount})` : ''}
                    </button>
                  ))}
                </div>
              </div>
              <div className="border-b border-komaru-border p-3">
                <form onSubmit={handleFriendSearch} className="flex gap-2">
                  <input value={friendQuery} onChange={(event) => setFriendQuery(event.target.value)} placeholder={lang === 'ru' ? 'Найти игрока…' : 'Search players…'} className="input-field min-w-0 flex-1 py-1.5 text-sm" />
                  <button type="submit" className="btn-primary px-3 py-1.5 text-xs"><Search className="h-3.5 w-3.5" /></button>
                </form>
                {friendNote && <p className="mt-2 text-xs text-komaru-textMuted">{friendNote}</p>}
                {friendResults.length > 0 && (
                  <div className="mt-2 max-h-28 space-y-1 overflow-y-auto">
                    {friendResults.slice(0, 5).map(person => (
                      <div key={person.id || person.username} className="flex items-center justify-between gap-2 rounded-lg bg-komaru-bg px-2 py-1.5 text-xs">
                        <span className="truncate text-komaru-text">{person.username}</span>
                        <button type="button" onClick={() => handleAddFriend(person)} className="rounded-md bg-komaru-accent/15 px-2 py-1 font-medium text-komaru-text">{lang === 'ru' ? 'Добавить' : 'Add'}</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex-1 overflow-y-auto p-2">
                {friendTab === 'friends' ? (
                  friends.length === 0 ? (
                    <p className="px-3 py-6 text-center text-sm text-komaru-textMuted">{lang === 'ru' ? 'Пока нет друзей. Найдите игрока по нику.' : 'No friends yet. Search by username.'}</p>
                  ) : friends.map(friend => (
                    <div key={friend.id || friend.username} className="flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-komaru-bg">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-komaru-accent/15 text-xs font-bold text-komaru-text">{(friend.username || friend.name || '?')[0]?.toUpperCase()}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-komaru-text">{friend.username || friend.name}</span>
                        <span className="text-[11px] text-komaru-textMuted">{friend.online ? (lang === 'ru' ? 'В сети' : 'Online') : (lang === 'ru' ? 'Не в сети' : 'Offline')}</span>
                      </span>
                      <button type="button" title={lang === 'ru' ? 'Вызвать на игру' : 'Challenge'} onClick={() => { setPanel(null); try { sessionStorage.setItem('komaru_play_tab', 'friend') } catch {}; onNavigate?.('play'); window.dispatchEvent(new CustomEvent('komaru:select-play-tab', { detail: 'friend' })) }} className="rounded-lg p-1.5 text-komaru-textMuted hover:bg-komaru-accent/10"><Swords className="h-3.5 w-3.5" /></button>
                      <button type="button" title={lang === 'ru' ? 'Написать' : 'Message'} onClick={() => startChatWith(friend)} className="rounded-lg p-1.5 text-komaru-textMuted hover:bg-komaru-accent/10"><MessageSquare className="h-3.5 w-3.5" /></button>
                    </div>
                  ))
                ) : incomingRequests.length === 0 ? (
                  <p className="px-3 py-6 text-center text-sm text-komaru-textMuted">{lang === 'ru' ? 'Входящих заявок нет.' : 'No incoming requests.'}</p>
                ) : incomingRequests.map(request => {
                  const sender = request.fromUser || {}
                  const name = sender.username || request.senderName || request.from || 'Игрок'
                  return (
                    <div key={request.id || request.requestId || name} className="flex items-center gap-2 rounded-lg px-2 py-2 hover:bg-komaru-bg">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-komaru-accent/15 text-xs font-bold text-komaru-text">{name[0]?.toUpperCase()}</span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-komaru-text">{name}</span>
                      <button type="button" onClick={() => handleAcceptRequest(request)} title={lang === 'ru' ? 'Принять' : 'Accept'} className="rounded-lg bg-green-500/15 p-1.5 text-green-400 hover:bg-green-500/25"><Check className="h-3.5 w-3.5" /></button>
                      <button type="button" onClick={() => handleRejectRequest(request)} title={lang === 'ru' ? 'Отклонить' : 'Decline'} className="rounded-lg bg-red-500/10 p-1.5 text-red-400 hover:bg-red-500/20"><X className="h-3.5 w-3.5" /></button>
                    </div>
                  )
                })}
              </div>
              <button type="button" onClick={() => { setPanel(null); onNavigate?.('friends') }} className="border-t border-komaru-border px-4 py-2.5 text-center text-xs font-semibold text-komaru-text hover:bg-komaru-accent/10">
                {lang === 'ru' ? 'Посмотреть всех друзей' : 'View all friends'}
              </button>
            </div>
          )}

          {panel === 'messages' && (
            <div className="flex max-h-[28rem] flex-col">
              <div className="flex items-center justify-between border-b border-komaru-border px-4 py-3">
                <h3 className="text-sm font-bold text-komaru-text">{lang === 'ru' ? 'Сообщения' : 'Messages'}</h3>
                <button type="button" onClick={openNewChat} className="rounded-lg bg-komaru-accent/15 px-2.5 py-1 text-xs font-semibold text-komaru-text hover:bg-komaru-accent/25">+ {lang === 'ru' ? 'Новый чат' : 'New chat'}</button>
              </div>
              {activeChatId && chats.some(chat => chat.id === activeChatId) ? (() => {
                const chat = chats.find(item => item.id === activeChatId)
                return (
                  <>
                    <div className="flex items-center gap-2 border-b border-komaru-border px-3 py-2">
                      <button type="button" onClick={() => setActiveChatId(null)} className="text-xs text-komaru-textMuted hover:text-komaru-text">←</button>
                      <span className="truncate text-sm font-semibold text-komaru-text">{chat.name}</span>
                    </div>
                    <div className="flex-1 space-y-2 overflow-y-auto p-3">
                      {(chat.messages || []).length === 0 ? (
                        <p className="py-6 text-center text-xs text-komaru-textMuted">{lang === 'ru' ? 'Начните диалог первым сообщением.' : 'Start the conversation.'}</p>
                      ) : chat.messages.map(message => (
                        <div key={message.id || message.at} className="rounded-xl bg-komaru-bg px-3 py-2 text-sm text-komaru-text">
                          <span className="mb-0.5 block text-[10px] font-semibold text-komaru-text">{message.from}</span>
                          {message.text}
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-2 border-t border-komaru-border p-2">
                      <input value={chatDraft} onChange={(event) => setChatDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') sendMessage() }} placeholder={lang === 'ru' ? 'Сообщение…' : 'Message…'} className="input-field min-w-0 flex-1 py-1.5 text-sm" />
                      <button type="button" onClick={sendMessage} disabled={!chatDraft.trim()} className="btn-primary px-3 py-1.5 text-xs"><Send className="h-3.5 w-3.5" /></button>
                    </div>
                  </>
                )
              })() : (
                <div className="max-h-72 flex-1 overflow-y-auto p-2">
                  {chats.length === 0 ? (
                    <p className="px-3 py-6 text-center text-sm text-komaru-textMuted">{lang === 'ru' ? 'Личных диалогов пока нет.' : 'No personal chats yet.'}</p>
                  ) : chats.map(chat => (
                    <button key={chat.id} type="button" onClick={() => setActiveChatId(chat.id)} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-komaru-bg">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-komaru-accent/15 text-xs font-bold text-komaru-text">{(chat.name || '?')[0]?.toUpperCase()}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-komaru-text">{chat.name}</span>
                        <span className="block truncate text-[11px] text-komaru-textMuted">{chat.messages?.[chat.messages.length - 1]?.text || (lang === 'ru' ? 'Нет сообщений' : 'No messages')}</span>
                      </span>
                    </button>
                  ))}
                  {friends.length > 0 && (
                    <div className="mt-2 border-t border-komaru-border pt-2">
                      <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-komaru-textMuted">{lang === 'ru' ? 'Написать другу' : 'Message a friend'}</p>
                      <div className="flex flex-wrap gap-1.5 px-2">
                        {friends.slice(0, 8).map(friend => (
                          <button key={friend.id || friend.username} type="button" onClick={() => startChatWith(friend)} className="rounded-full bg-komaru-bg px-2.5 py-1 text-xs text-komaru-text hover:bg-komaru-accent/15">{friend.username || friend.name}</button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {panel === 'notifications' && (
            <div className="flex max-h-[26rem] flex-col">
              <div className="flex items-center justify-between border-b border-komaru-border px-4 py-3">
                <h3 className="text-sm font-bold text-komaru-text">{lang === 'ru' ? 'Уведомления' : 'Notifications'}</h3>
                <label className="flex cursor-pointer items-center gap-2 text-[11px] text-komaru-textMuted">
                  <input type="checkbox" checked={unreadOnly} onChange={(event) => setUnreadOnly(event.target.checked)} className="accent-[var(--komaru-accent)]" />
                  {lang === 'ru' ? 'Только непрочитанные' : 'Unread only'}
                </label>
              </div>
              <div className="flex-1 overflow-y-auto p-2">
                {visibleNotifications.length === 0 ? (
                  <p className="px-3 py-6 text-center text-sm text-komaru-textMuted">{lang === 'ru' ? 'Новых событий нет.' : 'No events yet.'}</p>
                ) : visibleNotifications.map(item => (
                  <div key={item.id} className={`flex items-start gap-2 rounded-lg px-2 py-2 ${!item.read ? 'bg-komaru-accent/5' : ''}`}>
                    <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${item.read ? 'bg-komaru-border' : 'bg-komaru-accent'}`} />
                    <div className="min-w-0 flex-1">
                      {item.title && <p className="truncate text-xs font-semibold text-komaru-text">{item.title}</p>}
                      <p className="break-words text-xs text-komaru-textMuted">{item.message}</p>
                    </div>
                    {onDismissNotification && (
                      <button type="button" onClick={() => onDismissNotification(item.id)} className="rounded p-1 text-komaru-textMuted hover:text-komaru-text"><X className="h-3 w-3" /></button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ), document.body)}
    </div>
  )
}

function Sidebar({ currentView, onNavigate, user, open, collapsed = false, onlineCount = 0, openChallengeCount = 0, notifications = [], onDismissNotification, socket, onCollapsedChange, onClose, onToggleSidebar }) {
  const { language } = useAuth()
  const lang = language || 'ru'
  const [moreExpanded, setMoreExpanded] = useState(false)
  const [hoverExpanded, setHoverExpanded] = useState(false)
  // Single flyout state: which group is hovered + the hovered button's rect.
  const [flyoutView, setFlyoutView] = useState(null)
  const [flyoutOpen, setFlyoutOpen] = useState(false)
  const flyoutCloseTimer = useRef(null)
  const flyoutRef = useRef(null)
  const sidebarRef = useRef(null)

  const isActive = (viewId) => currentView === viewId

  const handleNav = useCallback((viewId) => {
    const validId = TAB_IDS.includes(viewId) ? viewId : 'play'
    onNavigate?.(validId)
    if (typeof window !== 'undefined' && window.innerWidth < 1024) onClose?.()
  }, [onNavigate, onClose])

  const handleAction = useCallback((action) => {
    if (action?.type === 'learn-module') {
      try { sessionStorage.setItem('komaru_learn_module', action.module) } catch {}
      handleNav('learn')
      window.dispatchEvent(new CustomEvent('komaru:learn-module', { detail: action.module }))
    }
  }, [handleNav])

  // ---- Single flyout popup (rendered once via portal) ----------------------
  const cancelFlyoutClose = useCallback(() => {
    if (flyoutCloseTimer.current) { clearTimeout(flyoutCloseTimer.current); flyoutCloseTimer.current = null }
  }, [])

  const openFlyout = useCallback((key, rect) => {
    cancelFlyoutClose()
    setFlyoutView({ key, left: rect.right + 8, top: rect.top })
    setFlyoutOpen(true)
  }, [cancelFlyoutClose])

  const scheduleFlyoutClose = useCallback(() => {
    cancelFlyoutClose()
    // 100ms buffer so moving the mouse from the menu into the flyout
    // never closes it; leaving both hides it smoothly.
    flyoutCloseTimer.current = setTimeout(() => setFlyoutOpen(false), 100)
  }, [cancelFlyoutClose])

  const closeFlyout = useCallback(() => {
    cancelFlyoutClose()
    setFlyoutOpen(false)
  }, [cancelFlyoutClose])

  useEffect(() => () => { if (flyoutCloseTimer.current) clearTimeout(flyoutCloseTimer.current) }, [])

  // Collapsing the sidebar instantly hides the flyout.
  useEffect(() => { if (collapsed) closeFlyout() }, [collapsed, closeFlyout])

  // The first click outside the sidebar + flyout closes it immediately.
  useEffect(() => {
    if (!flyoutOpen) return undefined
    const handleDown = (event) => {
      const inFlyout = flyoutRef.current?.contains(event.target)
      const inSidebar = sidebarRef.current?.contains(event.target)
      if (!inFlyout && !inSidebar) setFlyoutOpen(false)
    }
    document.addEventListener('mousedown', handleDown)
    return () => document.removeEventListener('mousedown', handleDown)
  }, [flyoutOpen])

  const runFlyoutItem = useCallback((item) => {
    setFlyoutOpen(false)
    if (item.tab) {
      try { sessionStorage.setItem('komaru_play_tab', item.tab) } catch {}
      handleNav('play')
      window.dispatchEvent(new CustomEvent('komaru:select-play-tab', { detail: item.tab }))
      return
    }
    if (item.mode && item.id === 'puzzles') {
      try { sessionStorage.setItem('komaru_puzzles_mode', item.mode) } catch {}
    }
    if (item.mode && item.id === 'bots') {
      try { sessionStorage.setItem('komaru_bot_mode', item.mode) } catch {}
    }
    if (item.module) {
      handleAction({ type: 'learn-module', module: item.module })
      return
    }
    handleNav(item.id)
  }, [handleNav, handleAction])

  // Clicking a main section always opens that page («Играть» -> play home).
  const handleGroupSelect = useCallback((groupId) => {
    closeFlyout()
    handleNav(TAB_IDS.includes(groupId) ? groupId : 'play')
  }, [closeFlyout, handleNav])

  const flyoutGroup = flyoutView ? NAV_GROUPS.find(item => item.id === flyoutView.key) : null

  return (
    <aside
      ref={sidebarRef}
      data-testid="sidebar"
      data-collapsed={collapsed}
      className={`komaru-sidebar fixed bottom-0 left-0 top-16 z-30 flex flex-col overflow-hidden border-r border-komaru-border bg-[var(--komaru-sbg)] transition-[width,transform] duration-300 ease-in-out ${collapsed ? 'w-[68px]' : 'w-[230px]'} ${open ? 'translate-x-0' : '-translate-x-full'}`}
      aria-label={t('menu', lang)}
    >
      {/* Collapse toggle */}
      <div className="flex items-center justify-center border-b border-komaru-border px-2 py-2">
        <button
          type="button"
          data-testid="sidebar-menu-toggle"
          onClick={() => onToggleSidebar?.()}
          className={`flex w-full shrink-0 items-center rounded-lg px-2 py-2 text-sm font-semibold text-komaru-text transition-colors hover:bg-komaru-accent/10 ${collapsed ? 'justify-center' : 'gap-2'}`}
          aria-label={t('menu', lang)}
          title={t('menu', lang)}
        >
          <Menu className="h-5 w-5 shrink-0" />
          <span aria-hidden={collapsed} className={`overflow-hidden whitespace-nowrap transition-[opacity,max-width] duration-300 ${collapsed ? 'max-w-0 opacity-0' : 'max-w-[170px] opacity-100'}`}>{t('menu', lang)}</span>
        </button>
      </div>

      {/* Main sections with hover submenus */}
      <nav className="flex-1 space-y-1 overflow-y-auto overflow-x-visible p-2 scrollbar-thin">
        {NAV_GROUPS.map(group => (
          <NavGroup
            key={group.id}
            group={group}
            collapsed={collapsed}
            isActive={isActive}
            lang={lang}
            hovered={flyoutOpen && flyoutView?.key === group.id}
            onHover={openFlyout}
            onHoverEnd={scheduleFlyoutClose}
            onSelect={handleGroupSelect}
          />
        ))}
      </nav>

      {/* Profile + 4 quick actions */}
      <SidebarProfile
        user={user}
        collapsed={collapsed}
        lang={lang}
        socket={socket}
        notifications={notifications}
        onDismissNotification={onDismissNotification}
        onNavigate={handleNav}
        onAction={handleAction}
      />

      {/* The ONLY flyout popup: one portal, positioned by the hovered button. */}
      {flyoutGroup && flyoutView && createPortal((
        <div
          ref={flyoutRef}
          data-testid={`sidebar-submenu-${flyoutGroup.id}`}
          style={{ position: 'fixed', left: flyoutView.left, top: flyoutView.top, width: 224 }}
          onMouseEnter={cancelFlyoutClose}
          onMouseLeave={scheduleFlyoutClose}
          className={`komaru-sidebar-flyout pointer-events-auto z-50 rounded-xl border border-komaru-border/80 bg-[var(--komaru-card)] p-1.5 shadow-2xl shadow-black/50 transition-[opacity,transform] duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${flyoutOpen ? 'opacity-100 translate-x-0 scale-100' : 'opacity-0 -translate-x-2.5 scale-[0.97] pointer-events-none'}`}
        >
          {flyoutGroup.items.map(item => {
            const ItemIcon = item.icon
            return (
              <button
                key={`${item.id}-${item.tab || item.mode || item.module || 'main'}`}
                type="button"
                onClick={() => runFlyoutItem(item)}
                className="komaru-drawer-item flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm text-komaru-text transition-colors duration-150 hover:bg-komaru-accent/10"
              >
                <ItemIcon className="h-3.5 w-3.5 shrink-0 opacity-80" />
                <span className="truncate">{lang === 'ru' ? item.label : item.en}</span>
              </button>
            )
          })}
        </div>
      ), document.body)}
    </aside>
  )
}

export default Sidebar
