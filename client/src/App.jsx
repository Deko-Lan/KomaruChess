import { useState, useCallback, useEffect, useRef } from 'react'
import { ErrorBoundary } from './components/ErrorBoundary'
import Header from './components/Header'
import Sidebar from './components/Sidebar'
import PlayView from './components/views/Play'
import BotsView from './components/views/Bots'
import AnalysisView from './components/views/Analysis'
import PuzzlesView from './components/views/Puzzles'
import LearnView from './components/views/Learn'
import LoginView from './components/views/LoginView'
import ProfileView from './components/views/ProfileView'
import SettingsView from './components/views/Settings'
import ShopView from './components/views/Shop'
import FriendsView from './components/views/FriendsView'
import { CommunityView, SpectateView, TournamentView } from './components/views/MoreViews'
import OtherHub from './components/views/OtherHub'
import StreakFlame from './components/StreakFlame'
import FriendInviteCard from './components/FriendInviteCard'
import { useAuth } from './context/AuthContext'
import { useSocket } from './hooks/useSocket'
import { applyBoardColors, getBoardColors, getSavedPieceSet } from './utils/pieceSets.js'
import { applyAnnotationColor, getSavedAnnotationColor } from './utils/annotationColors.js'

// Hash-based routing: all tabs use #play, #bots, #puzzles, etc.
const TAB_IDS = ['play', 'bots', 'puzzles', 'analysis', 'learn', 'friends', 'leaderboard', 'spectate', 'community', 'profile', 'settings', 'shop', 'other']

// Ensure valid viewId prevents routing errors
const validateViewId = (viewId) => TAB_IDS.includes(viewId) ? viewId : 'play'

function ViewContent({ currentView, socket, user, onNavigate, addNotification, onlineCount }) {
  switch (currentView) {
    case 'play':
      return <PlayView socket={socket} user={user} onNavigate={onNavigate} addNotification={addNotification} />
    case 'bots':
      return <BotsView socket={socket} user={user} onNavigate={onNavigate} />
    case 'analysis':
      return <AnalysisView socket={socket} user={user} onNavigate={onNavigate} />
    case 'puzzles':
      return <PuzzlesView socket={socket} user={user} onNavigate={onNavigate} />
    case 'learn':
      return <LearnView socket={socket} user={user} onNavigate={onNavigate} />
    case 'friends':
      return (
        <div className="flex flex-col h-full w-full max-w-7xl mx-auto px-4 py-6">
          <FriendsView user={user} onNavigate={onNavigate} />
        </div>
      )
    case 'leaderboard':
      return <TournamentView onNavigate={onNavigate} />
    case 'spectate':
      return <SpectateView socket={socket} />
    case 'community':
      return <CommunityView onNavigate={onNavigate} onlineCount={onlineCount} />
    case 'profile':
      return <ProfileView socket={socket} user={user} onNavigate={onNavigate} />
    case 'settings':
      return <SettingsView socket={socket} user={user} onNavigate={onNavigate} />
    case 'shop':
      return <ShopView user={user} />
    case 'other':
      return <OtherHub onNavigate={onNavigate} user={user} />
    default:
      return <PlayView socket={socket} user={user} onNavigate={onNavigate} addNotification={addNotification} />
  }
}

function App() {
  const { user, isAuthenticated, loading: authLoading, logout, resetCache } = useAuth()
  const [currentView, setCurrentView] = useState('play')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [notifications, setNotifications] = useState([])
  const [onlineCount, setOnlineCount] = useState(0)
  const [openChallengeCount, setOpenChallengeCount] = useState(0)

  useEffect(() => {
    applyBoardColors(getBoardColors())
    applyAnnotationColor(getSavedAnnotationColor(user?.id, user), user?.id, user)
    document.documentElement.style.setProperty('--komaru-piece-set', getSavedPieceSet(user))
  }, [user])

  const toggleSidebar = useCallback(() => {
    if (window.innerWidth < 1024) setSidebarOpen(open => !open)
    else {
      setSidebarOpen(true)
      setSidebarCollapsed(collapsed => !collapsed)
    }
  }, [])

  // Initialize socket connection when authenticated
  const socket = useSocket(isAuthenticated ? user : null)

  useEffect(() => {
    if (!socket) {
      setOnlineCount(0)
      setOpenChallengeCount(0)
      return undefined
    }
    const handleOnlineCount = (payload) => setOnlineCount(Math.max(0, Number(payload?.count) || 0))
    const handleChallengeCount = (payload) => setOpenChallengeCount(Array.isArray(payload?.challenges) ? payload.challenges.length : 0)
    const requestOnlineCount = () => socket.emit('getOnlineCount')
    const requestChallengeCount = () => socket.emit('challenge:list')
    socket.on('onlineCount', handleOnlineCount)
    socket.on('challenge:list', handleChallengeCount)
    socket.on('connect', requestOnlineCount)
    socket.on('connect', requestChallengeCount)
    if (socket.connected) {
      requestOnlineCount()
      requestChallengeCount()
    }
    return () => {
      socket.off('onlineCount', handleOnlineCount)
      socket.off('challenge:list', handleChallengeCount)
      socket.off('connect', requestOnlineCount)
      socket.off('connect', requestChallengeCount)
    }
  }, [socket])

  // On mount: ensure the URL has a valid tab hash without adding a duplicate history entry.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const initialHash = window.location.hash.replace('#', '')
    if (!initialHash || !TAB_IDS.includes(initialHash)) {
      window.history.replaceState({ guard: true }, '', '#play')
    }
  }, [])

  // Keep the active view in sync with the URL for hash links, browser back/forward and popstate.
  useEffect(() => {
    const syncViewFromLocation = () => {
      const hash = window.location.hash.replace('#', '') || 'play'
      const nextView = TAB_IDS.includes(hash) ? hash : 'play'
      setCurrentView(previous => (previous === nextView ? previous : nextView))
    }
    window.addEventListener('hashchange', syncViewFromLocation)
    window.addEventListener('popstate', syncViewFromLocation)
    syncViewFromLocation()
    return () => {
      window.removeEventListener('hashchange', syncViewFromLocation)
      window.removeEventListener('popstate', syncViewFromLocation)
    }
  }, [])

  // Handle navigation from sidebar/header - updates the view and URL history.
  const navigateTo = useCallback((viewId) => {
    const validId = validateViewId(viewId)
    setCurrentView(validId)
    // Desktop (>= lg): sidebar stays pinned open — only close it on mobile.
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setSidebarOpen(false)
    }
    if (typeof window !== 'undefined') {
      const targetHash = '#' + validId
      if (window.location.hash !== targetHash) {
        window.history.pushState({ guard: true }, '', targetHash)
      }
    }
  }, [])

  // Handle quick play from sidebar
  const handleQuickPlay = useCallback((timeControlId) => {
    navigateTo('play')
  }, [navigateTo])

  // Handle header search
  const handleSearch = useCallback((query) => {
    if (query.trim()) {
      console.log('Search:', query)
    }
  }, [])

  // Handle user menu actions
  const handleUserAction = useCallback((action) => {
    switch (action) {
      case 'settings':
        navigateTo('settings')
        break
      case 'logout':
        logout()
        break
      case 'zen':
        document.body.classList.toggle('zen-mode')
        break
      case 'berserk':
        document.body.classList.toggle('berserk-mode')
        break
      default:
        break
    }
  }, [logout, navigateTo])

  // Add notification
  const addNotification = useCallback((notification) => {
    const id = Date.now()
    setNotifications(prev => [...prev, { ...notification, id }])
    if (notification.autoDismiss !== false) {
      setTimeout(() => {
        setNotifications(prev => prev.filter(n => n.id !== id))
      }, 5000)
    }
  }, [])

  // Dismiss notification
  const dismissNotification = useCallback((id) => {
    setNotifications(prev => prev.filter(n => n.id !== id))
  }, [])

  // Listen for socket notifications
  useEffect(() => {
    if (!socket) return

    const handleNotification = (data) => {
      addNotification({
        type: data.type || 'info',
        message: data.message,
        title: data.title,
      })
    }

    const handleGameInvite = (data) => {
      addNotification({
        type: 'challenge',
        message: `${data.from} challenged you to a ${data.timeControl} game`,
        title: 'New Challenge',
        data,
        autoDismiss: false,
      })
    }

    const handleGameStart = (data) => {
      addNotification({
        type: 'game',
        message: `Game started vs ${data.opponent}`,
        title: 'Game Started',
        data,
      })
      navigateTo('play')
    }

    socket.on('notification', handleNotification)
    socket.on('game:invite', handleGameInvite)
    socket.on('game:start', handleGameStart)

    return () => {
      socket.off('notification', handleNotification)
      socket.off('game:invite', handleGameInvite)
      socket.off('game:start', handleGameStart)
    }
  }, [socket, addNotification, navigateTo])

  if (authLoading) {
    return (
      <div className="min-h-screen bg-komaru-bg flex items-center justify-center">
        <div className="flex flex-col items-center gap-4 text-komaru-text">
          <div className="w-12 h-12 border-4 border-komaru-accent border-t-transparent rounded-full animate-spin" />
          <p className="text-lg">Загрузка KomaruChess...</p>
        </div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return (
      <LoginView />
    )
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-komaru-bg flex flex-col" style={{ overflowX: 'clip' }}>
        {/* Header - now only has logo, search, language/theme, notifications; profile moved to Sidebar */}
        <Header
          currentView={currentView}
          onNavigate={navigateTo}
          user={user}
          onUserAction={handleUserAction}
          notifications={notifications}
          onDismissNotification={dismissNotification}
          sidebarOpen={sidebarOpen}
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={toggleSidebar}
          resetCache={resetCache}
          addNotification={addNotification}
        />

        {/* Main Layout */}
        {/* overflow-x: clip (not hidden/auto) keeps the window as the scroll container so position: sticky panels work */}
        <div className="flex flex-1" style={{ overflowX: 'clip' }}>
          {/* Sidebar - now has profile block and quick actions at bottom */}
          <Sidebar
            currentView={currentView}
            onNavigate={navigateTo}
            user={user}
            open={sidebarOpen}
            collapsed={sidebarCollapsed}
            onlineCount={onlineCount}
            openChallengeCount={openChallengeCount}
            notifications={notifications}
            onDismissNotification={dismissNotification}
            socket={socket}
            onCollapsedChange={setSidebarCollapsed}
            onToggleSidebar={toggleSidebar}
            onClose={() => setSidebarOpen(false)}
          />

          {/* Content Area */}
          <main style={{ overflowX: 'clip' }} className={`min-w-0 flex-1 transition-[margin] duration-300 ${sidebarOpen ? (sidebarCollapsed ? 'lg:ml-[68px]' : 'lg:ml-[240px]') : 'lg:ml-0'}`}>
            <div key={currentView} className="komaru-page-enter min-h-full">
              <ViewContent
                currentView={currentView}
                socket={socket}
                user={user}
                onNavigate={navigateTo}
                addNotification={addNotification}
                onlineCount={onlineCount}
              />
            </div>
          </main>
        </div>

        {/* ?friend=<id> invite link handler */}
        <FriendInviteCard user={user} />

        {/* Mobile sidebar overlay - always in DOM but hidden when closed to prevent click interception */}
        <div
          className={`fixed inset-0 bg-black/50 z-40 lg:hidden transition-opacity duration-300 ${sidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none hidden'}`}
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />

      </div>
    </ErrorBoundary>
  )
}

export default App