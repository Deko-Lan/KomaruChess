import { useState, useCallback, useEffect } from 'react'
import { Zap, Users, Clock, Search, X, RefreshCw, Bell, Shield, Star, UserPlus, MessageSquare, Link } from 'lucide-react'
import ChessBoard from '../ChessBoard'
import { TIME_CONTROLS } from '../GameClock'
import { useAudio } from '../../hooks/useAudio'
import { Chess } from 'chess.js'
import { t, DEFAULT_LANGUAGE } from '../../locales/translations'

const RATING_RANGES = [
  { min: 0, max: 800, label: 'Beginner', color: 'text-green-400' },
  { min: 800, max: 1200, label: 'Intermediate', color: 'text-blue-400' },
  { min: 1200, max: 1600, label: 'Club Player', color: 'text-yellow-400' },
  { min: 1600, max: 2000, label: 'Advanced', color: 'text-orange-400' },
  { min: 2000, max: 2400, label: 'Expert', color: 'text-red-400' },
  { min: 2400, max: 3000, label: 'Master', color: 'text-purple-400' },
]

// Lichess-style time controls for 3x4 grid (12 controls)
const LICHESS_TIME_CONTROLS = [
  { id: 'bullet-1', label: '1+0', initial: 60, increment: 0, category: 'bullet' },
  { id: 'bullet-2-1', label: '2+1', initial: 120, increment: 1, category: 'bullet' },
  { id: 'blitz-3', label: '3+0', initial: 180, increment: 0, category: 'blitz' },
  { id: 'blitz-3-2', label: '3+2', initial: 180, increment: 2, category: 'blitz' },
  { id: 'blitz-5', label: '5+0', initial: 300, increment: 0, category: 'blitz' },
  { id: 'blitz-5-3', label: '5+3', initial: 300, increment: 3, category: 'blitz' },
  { id: 'rapid-10', label: '10+0', initial: 600, increment: 0, category: 'rapid' },
  { id: 'rapid-10-5', label: '10+5', initial: 600, increment: 5, category: 'rapid' },
  { id: 'rapid-15-10', label: '15+10', initial: 900, increment: 10, category: 'rapid' },
  { id: 'rapid-30', label: '30+0', initial: 1800, increment: 0, category: 'rapid' },
  { id: 'rapid-30-20', label: '30+20', initial: 1800, increment: 20, category: 'rapid' },
  { id: 'custom', label: 'Своя игра', initial: 600, increment: 0, category: 'custom' },
]

const TIME_CATEGORIES = [
  { id: 'bullet', label: t('bullet'), color: 'text-red-500', bg: 'bg-red-500/10' },
  { id: 'blitz', label: t('blitz'), color: 'text-orange-500', bg: 'bg-orange-500/10' },
  { id: 'rapid', label: t('rapid'), color: 'text-green-600', bg: 'bg-green-500/10' },
]

// Quick Start time controls (subset for quick start tab)
const QUICK_START_CONTROLS = [
  { id: 'bullet-1', label: '1+0', initial: 60, increment: 0, category: 'Пуля' },
  { id: 'bullet-2-1', label: '2+1', initial: 120, increment: 1, category: 'Пуля' },
  { id: 'blitz-3', label: '3+0', initial: 180, increment: 0, category: 'Блиц' },
  { id: 'blitz-3-2', label: '3+2', initial: 180, increment: 2, category: 'Блиц' },
  { id: 'blitz-5', label: '5+0', initial: 300, increment: 0, category: 'Блиц' },
  { id: 'blitz-5-3', label: '5+3', initial: 300, increment: 3, category: 'Блиц' },
  { id: 'rapid-10', label: '10+0', initial: 600, increment: 0, category: 'Рапид' },
  { id: 'rapid-10-5', label: '10+5', initial: 600, increment: 5, category: 'Рапид' },
  { id: 'rapid-15-10', label: '15+10', initial: 900, increment: 10, category: 'Рапид' },
  { id: 'rapid-30', label: '30+0', initial: 1800, increment: 0, category: 'Классика' },
  { id: 'rapid-30-20', label: '30+20', initial: 1800, increment: 20, category: 'Классика' },
  { id: 'custom', label: 'Своя игра', initial: 600, increment: 0, category: 'Настроить' },
]

export default function PlayView({ socket, user, onNavigate, addNotification }) {
  const [selectedTab, setSelectedTab] = useState(() => {
    try {
      const requestedTab = sessionStorage.getItem('komaru_play_tab')
      sessionStorage.removeItem('komaru_play_tab')
      return requestedTab === 'friend' ? 'friend' : 'quick'
    } catch {
      return 'quick'
    }
  })
  const [selectedTimeControl, setSelectedTimeControl] = useState(QUICK_START_CONTROLS[3])
  const [searching, setSearching] = useState(false)
  const [gameId, setGameId] = useState(null)
  const [opponent, setOpponent] = useState(null)
  const [gameState, setGameState] = useState(null)
  const [whiteTime, setWhiteTime] = useState(selectedTimeControl.initial)
  const [blackTime, setBlackTime] = useState(selectedTimeControl.initial)
  const [clockRunning, setClockRunning] = useState(false)
  const [myColor, setMyColor] = useState('w')
  const [gameOver, setGameOver] = useState(false)
  const [result, setResult] = useState(null)
  const [lastOpponent, setLastOpponent] = useState(null)
  const [notifications, setNotifications] = useState([])
  const [chatMessages, setChatMessages] = useState([])
  const [chatDraft, setChatDraft] = useState('')
  const [showRematch, setShowRematch] = useState(false)
  const [inviteUrl, setInviteUrl] = useState('')

  const { playNotification, playError, playGameStart } = useAudio()

  // Sync time control with selected tab
  const getTimeControlsForTab = (tab) => {
    switch (tab) {
      case 'quick':
        return QUICK_START_CONTROLS
      case 'lobby':
        return LICHESS_TIME_CONTROLS
      case 'friend':
        return QUICK_START_CONTROLS
      case 'custom':
        return [{ id: 'custom', label: 'Своя игра', initial: 600, increment: 0 }]
      case 'correspondence':
        return [{ id: 'correspondence', label: 'Переписка', initial: 86400, increment: 86400 }]
      default:
        return QUICK_START_CONTROLS
    }
  }

  // When tab changes, reset to first time control of that tab
  useEffect(() => {
    const controls = getTimeControlsForTab(selectedTab)
    if (controls.length > 0) setSelectedTimeControl(controls[0])
  }, [selectedTab])

  useEffect(() => {
    const selectPlayTab = (event) => setSelectedTab(event.detail || 'quick')
    window.addEventListener('komaru:select-play-tab', selectPlayTab)
    return () => window.removeEventListener('komaru:select-play-tab', selectPlayTab)
  }, [])

  // Handle socket events
  useEffect(() => {
    if (!socket) return

    const handleGameFound = (data) => {
      const game = data.game || data
      const color = data.color === 'black' || data.color === 'b' ? 'b' : 'w'
      setSearching(false)
      setGameId(data.gameId || game.id)
      setOpponent({ ...data.opponent, name: data.opponent?.username || data.opponent?.name, anonymityEnabled: !!data.opponent?.anonymityEnabled })
      setMyColor(color)
      setGameState(game.fen || data.fen)
      const control = game.timeControl || selectedTimeControl
      if (control.initial) {
        setSelectedTimeControl(control)
        setWhiteTime(control.initial)
        setBlackTime(control.initial)
      }
      setChatMessages([])
      setClockRunning(color === 'w')
      setGameOver(false)
      setResult(null)
      playGameStart()
    }

    const handleMove = (data) => {
      if (data.fen) {
        setGameState(data.fen)
        setClockRunning(new Chess(data.fen).turn() === myColor)
      }
      if (data.whiteTime !== undefined) setWhiteTime(data.whiteTime)
      if (data.blackTime !== undefined) setBlackTime(data.blackTime)
    }

    const handleGameEnd = (data) => {
      setGameOver(true)
      setResult(data.result === 'white' ? 'w' : data.result === 'black' ? 'b' : 'draw')
      setClockRunning(false)
      if (data.result !== 'draw') setShowRematch(true)
    }

    const handleOpponentLeft = () => {
      setNotifications(prev => [...prev, { id: Date.now(), type: 'info', message: t('opponentDisconnected') }])
      setGameOver(true)
      setResult('draw')
      setClockRunning(false)
    }

    const handleRematchOffer = (data) => {
      setNotifications(prev => [...prev, {
        id: Date.now(),
        type: 'rematch',
        message: `${data.from || data.opponentName || 'Соперник'} предлагает реванш`,
        gameId: data.gameId,
      }])
      playNotification()
    }

    const handleRematchAccepted = (data) => {
      setGameId(data.gameId)
      setGameState(data.fen)
      setWhiteTime(selectedTimeControl.initial)
      setBlackTime(selectedTimeControl.initial)
      setClockRunning(data.color === 'w')
      setMyColor(data.color)
      setGameOver(false)
      setResult(null)
      setShowRematch(false)
      playNotification()
    }

    const handleError = (data) => {
      setNotifications(prev => [...prev, { id: Date.now(), type: 'error', message: data?.message || t('errorOccurred') }])
      playError()
    }

    const handleChallengeCreated = ({ inviteId }) => {
      const url = `${window.location.origin}/?invite=${encodeURIComponent(inviteId)}#play`
      setInviteUrl(url)
      navigator.clipboard?.writeText(url).catch(() => {})
    }
    const inviteId = new URLSearchParams(window.location.search).get('invite')
    if (inviteId && socket.connected) {
      socket.emit('challenge:join', { inviteId })
      window.history.replaceState(null, '', `${window.location.pathname}#play`)
    }

    socket.on('challenge:created', handleChallengeCreated)
    socket.on('challenge:error', handleError)
    socket.on('matchFound', handleGameFound)
    socket.on('opponentMove', handleMove)
    socket.on('gameEnd', handleGameEnd)
    socket.on('opponentLeft', handleOpponentLeft)
    socket.on('drawOffered', (data) => setNotifications(prev => [...prev, { id: Date.now(), type: 'draw', gameId: data.gameId, message: `${data.from || 'Соперник'} предлагает ничью` }]))
    socket.on('rematchOffered', handleRematchOffer)
    socket.on('chatMessage', (data) => setChatMessages(prev => [...prev, data]))
    socket.on('chatError', handleError)
    socket.on('error', handleError)

    return () => {
      socket.off('challenge:created', handleChallengeCreated)
      socket.off('challenge:error', handleError)
      socket.off('matchFound', handleGameFound)
      socket.off('opponentMove', handleMove)
      socket.off('gameEnd', handleGameEnd)
      socket.off('opponentLeft', handleOpponentLeft)
      socket.off('drawOffered')
      socket.off('rematchOffered', handleRematchOffer)
      socket.off('chatMessage')
      socket.off('chatError', handleError)
      socket.off('error', handleError)
    }
  }, [socket, selectedTimeControl, myColor, playNotification, playGameStart, playError])

  const handleSearch = useCallback(() => {
    if (!socket?.connected || searching) return
    setSearching(true)
    socket.emit('findMatch', { timeControl: selectedTimeControl })
  }, [socket, searching, selectedTimeControl.id])

  const handleCreateFriendInvite = useCallback(() => {
    if (!socket || !selectedTimeControl) return
    setInviteUrl('')
    socket.emit('challenge:create', { timeControl: selectedTimeControl })
  }, [socket, selectedTimeControl])

  const handleCancelSearch = useCallback(() => {
    if (!socket || !searching) return
    socket.emit('cancelSearch')
    setSearching(false)
  }, [socket, searching])

  const handleResign = useCallback(() => {
    if (!socket || !gameId || gameOver) return
    socket.emit('resign', { gameId })
    setGameOver(true)
    setResult(myColor === 'w' ? 'b' : 'w')
    setClockRunning(false)
  }, [socket, gameId, gameOver, myColor])

  const handleOfferDraw = useCallback(() => {
    if (!socket || !gameId || gameOver) return
    socket.emit('offerDraw', { gameId })
    setNotifications(prev => [...prev, { id: Date.now(), type: 'info', message: t('drawOfferedToOpponent') }])
  }, [socket, gameId, gameOver])

  const handleAcceptDraw = useCallback((notif) => {
    if (!socket || !notif.gameId) return
    socket.emit('acceptDraw', { gameId: notif.gameId })
    setNotifications(prev => prev.filter(item => item.id !== notif.id))
  }, [socket])

  const handleSendMessage = useCallback(() => {
    const message = chatDraft.trim()
    if (!message || !socket || !gameId) return
    socket.emit('sendMessage', { gameId, message })
    setChatMessages(prev => [...prev, { from: user?.username || 'Вы', message, timestamp: new Date().toISOString() }])
    setChatDraft('')
  }, [chatDraft, socket, gameId, user])

  const handleRematch = useCallback(() => {
    if (!socket || !gameId) return
    socket.emit('rematch', { gameId })
    setShowRematch(false)
  }, [socket, gameId, selectedTimeControl.id])

  const handleDeclineRematch = useCallback(() => {
    setShowRematch(false)
  }, [])

  const handleAcceptRematch = useCallback((notif) => {
    if (!socket) return
    socket.emit('acceptRematch', { gameId: notif.gameId })
    setNotifications(prev => prev.filter(n => n.id !== notif.id))
  }, [socket])

  const handleDismissNotification = useCallback((id) => {
    setNotifications(prev => prev.filter(n => n.id !== id))
  }, [])

  const handleBoardMove = useCallback((move, fen) => {
    if (!socket || !gameId || gameOver) return
    if (move) {
      setGameState(fen)
      socket.emit('makeMove', { gameId, move: move.san, fen, whiteTime, blackTime })
    }
  }, [socket, gameId, gameOver, whiteTime, blackTime])

  const handleTimeChange = useCallback((times) => {
    setWhiteTime(times.whiteTime)
    setBlackTime(times.blackTime)
  }, [])

  const handleClockRunningChange = useCallback((running) => {
    setClockRunning(running)
  }, [])

  const handleGameEnd = useCallback((data) => {
    setGameOver(true)
    setResult(data.result === 'white' ? 'w' : data.result === 'black' ? 'b' : 'draw')
    setClockRunning(false)
    if (socket && gameId) socket.emit('finishGame', { gameId, result: data.result })
  }, [socket, gameId])

  // Notification dismissal timeout
  useEffect(() => {
    notifications.forEach(n => {
      if (n.type !== 'rematch') {
        setTimeout(() => handleDismissNotification(n.id), 5000)
      }
    })
  }, [notifications, handleDismissNotification])

  const getRatingInfo = (rating) => {
    return RATING_RANGES.find(r => rating >= r.min && rating < r.max) || RATING_RANGES[RATING_RANGES.length - 1]
  }

  return (
    <div className="flex flex-col h-full w-full max-w-7xl mx-auto px-4 py-6 gap-6 min-h-[calc(100vh-64px)]">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-komaru-text flex items-center gap-3">
            <Zap className="w-7 h-7 text-komaru-accent" />
            {t('playOnline')}
          </h1>
          <p className="text-komaru-textMuted mt-1">{t('findGameInSeconds')}</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <div className="hidden sm:flex items-center gap-2 px-4 py-2 bg-komaru-bg border border-komaru-border rounded-lg">
            <Shield className="w-4 h-4 text-komaru-accent" />
            <span className="text-sm font-medium text-komaru-text">{t('ratedGamesAffectRating')}</span>
          </div>
        </div>
      </div>

      {/* Time Control Section with Tabs and 3x4 Lichess-style Grid */}
      <div className="card">
        {/* Tabs: Quick Start, Lobby, Play with Friend */}
        <div className="flex gap-1 mb-4 border-b border-komaru-border">
          {[
            { id: 'quick', label: 'Быстрый старт', icon: Zap },
            { id: 'lobby', label: 'Зал ожидания', icon: Users },
            { id: 'correspondence', label: 'Игра по переписке', icon: Clock },
            { id: 'friend', label: 'Игра с другом', icon: UserPlus },
          ].map(tab => {
            const TabIcon = tab.icon
            return (
            <button
              key={tab.id}
              onClick={() => {
                setSelectedTab(tab.id)
                if (!searching && !gameId) {
                  const controls = getTimeControlsForTab(tab.id)
                  if (controls.length > 0) setSelectedTimeControl(controls[0])
                }
              }}
              className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-t-lg transition-all duration-200 border-b-2 -mb-px ${
                selectedTab === tab.id
                  ? 'border-komaru-accent text-komaru-accent bg-komaru-accent/5'
                  : 'border-transparent text-komaru-textMuted hover:text-komaru-text hover:bg-komaru-bg'
              }`}
            >
              <TabIcon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
            )
          })}
        </div>

        {/* Time Control Grid - 3 rows x 4 cols (Lichess style) for Lobby, compact for others */}
        <div className="space-y-3">
          {selectedTab === 'lobby' ? (
            // Full 3x4 Lichess-style grid
            <div>
              {TIME_CATEGORIES.map(category => (
                <div key={category.id} className="space-y-2">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`text-xs font-semibold uppercase tracking-wider ${category.color}`}>{category.label}</span>
                    <div className="flex-1 h-px bg-komaru-border" />
                  </div>
                  <div className="grid grid-cols-4 gap-3">
                    {LICHESS_TIME_CONTROLS
                      .filter(tc => tc.category === category.id)
                      .map(tc => (
                        <button
                          key={tc.id}
                          onClick={() => !searching && !gameId && setSelectedTimeControl(tc)}
                          disabled={searching || gameId}
                          className={`p-4 py-3 rounded-xl border transition-all duration-200 text-center relative ${
                            selectedTimeControl.id === tc.id
                              ? 'border-komaru-accent bg-komaru-accent/10 text-komaru-accent'
                              : 'border-komaru-border bg-komaru-bg text-komaru-text hover:border-komaru-accent/50'
                          } ${(searching || gameId) ? 'opacity-50 cursor-not-allowed' : ''}`}
                        >
                          <span className="font-bold text-base">{tc.label}</span>
                          {selectedTimeControl.id === tc.id && (
                            <div className="absolute inset-0 border border-komaru-accent/30 pointer-events-none rounded-xl" />
                          )}
                        </button>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            // Compact 2x4 grid for Quick Start and Play with Friend
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {getTimeControlsForTab(selectedTab).map(tc => (
                <button
                  key={tc.id}
                  onClick={() => !searching && !gameId && setSelectedTimeControl(tc)}
                  disabled={searching || gameId}
                  className={`min-h-20 p-4 rounded-lg border transition-all duration-200 text-center relative ${
                    selectedTimeControl.id === tc.id
                      ? 'border-komaru-accent bg-komaru-accent/10 text-komaru-accent'
                      : 'border-komaru-border bg-komaru-bg text-komaru-text hover:border-komaru-accent/50'
                  } ${(searching || gameId) ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <span className="block font-bold text-base">{tc.label}</span>
                  {tc.category && <span className="block mt-1 text-xs text-komaru-textMuted">{tc.category}</span>}
                  {selectedTimeControl.id === tc.id && (
                    <div className="absolute inset-0 border border-komaru-accent/30 pointer-events-none rounded-lg" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Main Game Area or Searching */}
      {searching && !gameId ? (
        <div className="card flex flex-col items-center justify-center py-16 relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-r from-komaru-accent/5 via-transparent to-komaru-accent/5 animate-pulse" />
          <div className="relative z-10 flex flex-col items-center gap-6">
            <div className="relative">
              <div className="w-32 h-32 rounded-full border-4 border-komaru-border flex items-center justify-center">
                <div className="w-24 h-24 rounded-full border-4 border-t-komaru-accent border-r-komaru-accent/50 border-b-transparent border-l-transparent animate-spin" />
              </div>
              <button
                onClick={handleCancelSearch}
                className="absolute -bottom-4 -right-4 w-10 h-10 rounded-full bg-komaru-bg border border-komaru-border flex items-center justify-center hover:bg-komaru-border transition-colors"
              >
                <X className="w-5 h-5 text-komaru-text" />
              </button>
            </div>
            <div className="text-center">
              <h3 className="text-xl font-bold text-komaru-text">{t('searchingForGame', { timeControl: selectedTimeControl.label })}</h3>
              <p className="text-komaru-textMuted mt-1">{t('matchingWithSimilarRating')}</p>
              <div className="mt-4 flex items-center justify-center gap-4 text-sm text-komaru-textDim">
                <span className="flex items-center gap-1">
                  <Bell className="w-4 h-4" />
                  {t('soundOn')}
                </span>
                <span className="flex items-center gap-1" id="online-count">
                  <Users className="w-4 h-4" />
                  <span id="online-value">—</span> {t('online')}
                </span>
              </div>
            </div>
            <button
              onClick={handleCancelSearch}
              className="btn-secondary flex items-center gap-2 mt-4"
            >
              <X className="w-5 h-5" />
              {t('cancelSearch')}
            </button>
          </div>
        </div>
      ) : gameId ? (
        <div className="flex flex-col gap-6">
          {/* Opponent Info */}
          <div className="card p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className={`w-14 h-14 rounded-full bg-gradient-to-br ${myColor === 'w' ? 'from-white to-gray-200' : 'from-komaru-bg to-komaru-textDim'} flex items-center justify-center border-2 ${myColor === 'w' ? 'border-gray-300' : 'border-komaru-border'}`}>
                <span className="text-2xl">{opponent?.name ? opponent?.name.charAt(0).toUpperCase() : t('anonymous')}</span>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-komaru-text">{opponent?.anonymityEnabled ? t('anonymous') : (opponent?.name || t('opponent'))}</h3>
                  {opponent?.rating && (
                    <span className={`text-sm font-medium px-2 py-0.5 rounded-full ${getRatingInfo(opponent.rating).color} bg-opacity-20`}>
                      {opponent.rating}
                    </span>
                  )}
                </div>
                <div className="text-sm text-komaru-textMuted flex items-center gap-2">
                  <span>{opponent?.title || ''}</span>
                  {opponent?.online && <span className="w-2 h-2 rounded-full bg-green-400" />}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleOfferDraw}
                disabled={gameOver}
                className="btn-ghost text-sm"
              >
                {t('offerDraw')}
              </button>
              <button
                onClick={handleResign}
                disabled={gameOver}
                className="btn-danger text-sm"
              >
                {t('resign')}
              </button>
            </div>
          </div>

          {/* Chess Board */}
          <ChessBoard
            game={gameState ? new Chess(gameState) : undefined}
            onMove={handleBoardMove}
            onGameEnd={handleGameEnd}
            timeControl={selectedTimeControl}
            whiteTime={whiteTime}
            blackTime={blackTime}
            onTimeChange={handleTimeChange}
            clockRunning={clockRunning}
            onClockRunningChange={handleClockRunningChange}
            orientation={myColor}
            flipped={myColor === 'b'}
            showCoords={true}
            enableSounds={true}
            lastMove={null}
            check={gameState ? new Chess(gameState).inCheck() : false}
          />

          <section className="card p-4 space-y-3" aria-label="Игровой чат">
            <h3 className="font-semibold text-komaru-text">Чат партии</h3>
            <div className="max-h-40 min-h-12 overflow-y-auto space-y-2 text-sm" aria-live="polite">
              {chatMessages.map((item, index) => <p key={`${item.timestamp || index}-${index}`} className="text-komaru-textMuted"><span className="font-medium text-komaru-text">{item.from}: </span>{item.message}</p>)}
            </div>
            <div className="flex gap-2">
              <input value={chatDraft} onChange={(event) => setChatDraft(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && handleSendMessage()} maxLength={300} className="input-field" placeholder="Сообщение..." />
              <button onClick={handleSendMessage} disabled={!chatDraft.trim()} className="btn-primary">Отправить</button>
            </div>
          </section>

          {/* Game Status */}
          <div className="card p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="flex items-center gap-4 flex-wrap">
              {gameOver ? (
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                    result === 'draw' ? 'bg-yellow-500/20' : result === myColor ? 'bg-green-500/20' : 'bg-red-500/20'
                  }`}>
                    {result === 'draw' ? (
                      <Star className="w-5 h-5 text-yellow-400" />
                    ) : result === myColor ? (
                      <Zap className="w-5 h-5 text-green-400" />
                    ) : (
                      <X className="w-5 h-5 text-red-500" />
                    )}
                  </div>
                  <div>
                    <p className="font-bold text-komaru-text">
                      {result === 'draw' ? t('draw') : result === myColor ? t('youWon') : t('youLost')}
                    </p>
                    <p className="text-sm text-komaru-textMuted">{t('gameOver')}</p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                    clockRunning && myColor === (gameState ? new Chess(gameState).turn() : 'w') ? 'bg-komaru-accent/20' : 'bg-komaru-bg'
                  }`}>
                    {clockRunning && myColor === (gameState ? new Chess(gameState).turn() : 'w') ? (
                      <Zap className="w-5 h-5 text-komaru-accent animate-pulse" />
                    ) : (
                      <Clock className="w-5 h-5 text-komaru-textMuted" />
                    )}
                  </div>
                  <div>
                    <p className="font-medium text-komaru-text">
                      {myColor === (gameState ? new Chess(gameState).turn() : 'w') ? t('yourTurn') : t('opponentsTurn')}
                    </p>
                    <p className="text-sm text-komaru-textMuted">
                      {selectedTimeControl.label} • {selectedTimeControl.increment > 0 ? `+${selectedTimeControl.increment}s` : t('noIncrement')}
                    </p>
                  </div>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              {showRematch && (
                <div className="flex items-center gap-2">
                  <span className="text-sm text-komaru-textMuted">{t('rematchQuestion')}</span>
                  <button onClick={handleRematch} className="btn-primary text-sm">{t('accept')}</button>
                  <button onClick={handleDeclineRematch} className="btn-outline text-sm">{t('decline')}</button>
                </div>
              )}
              {!gameOver && !showRematch && (
                <button onClick={() => setShowRematch(true)} className="btn-outline text-sm">
                  <RefreshCw className="w-4 h-4 mr-1" />
                  {t('rematch')}
                </button>
              )}
              {gameOver && !showRematch && (
                <button onClick={() => { setGameId(null); setOpponent(null); }} className="btn-primary">
                  <Search className="w-4 h-4 mr-1" />
                  {t('newGame')}
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="card flex flex-col items-center justify-center py-16">
          <div className="w-20 h-20 rounded-full bg-komaru-bg border border-komaru-border flex items-center justify-center mb-6">
            <Zap className="w-10 h-10 text-komaru-accent" />
          </div>
          <h3 className="text-xl font-bold text-komaru-text mb-2">{t('readyToPlay')}</h3>
          <p className="text-komaru-textMuted text-center max-w-md mb-6">
            Выберите контроль времени и нажмите «Найти игру», чтобы найти соперника, соответствующего вашему рейтингу.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 w-full max-w-lg">
            <button
              onClick={handleSearch}
              disabled={!socket?.connected}
              className="btn-primary flex-1 flex items-center justify-center gap-2 py-4 text-lg font-semibold"
            >
              <Zap className="w-5 h-5" />
              Найти игру ({selectedTimeControl.label})
            </button>
            {selectedTab === 'friend' && (
              <button onClick={handleCreateFriendInvite} disabled={!socket?.connected} className="btn-outline flex-1 flex items-center justify-center gap-2 py-4 font-semibold">
                <Link className="w-5 h-5" /> Создать ссылку
              </button>
            )}
          </div>
          {inviteUrl && selectedTab === 'friend' && <input readOnly value={inviteUrl} onClick={(event) => event.currentTarget.select()} className="input-field max-w-lg mt-3" aria-label="Ссылка-приглашение" />}
          <p className="text-xs text-komaru-textDim mt-4 text-center">
            {socket ? t('connectedToServer') : t('connecting')}
          </p>
        </div>
      )}

      {/* Notifications */}
      {notifications.length > 0 && (
        <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2 md:static md:flex-row md:items-end md:justify-end md:relative">
          {notifications.map(notif => (
            <div
              key={notif.id}
              className={`animate-in slide-in-from-right duration-300 flex items-center gap-3 px-4 py-3 rounded-xl shadow-xl min-w-[280px] max-w-md ${
                notif.type === 'error' ? 'bg-red-500/20 border border-red-500/30' :
                notif.type === 'rematch' ? 'bg-komaru-accent/20 border border-komaru-accent/30' :
                'bg-komaru-card border border-komaru-border'
              }`}
            >
              <span className="flex-1 text-sm text-komaru-text">{notif.message}</span>
              {notif.type === 'rematch' && (
                <div className="flex items-center gap-2">
                  <button onClick={() => handleAcceptRematch(notif)} className="btn-primary text-sm px-3">Принять</button>
                  <button onClick={() => handleDismissNotification(notif.id)} className="btn-ghost text-sm p-2"><X className="w-4 h-4" /></button>
                </div>
              )}
              {notif.type === 'draw' && (
                <div className="flex items-center gap-2">
                  <button onClick={() => handleAcceptDraw(notif)} className="btn-primary text-sm px-3">Принять</button>
                  <button onClick={() => handleDismissNotification(notif.id)} className="btn-ghost text-sm px-2">Отклонить</button>
                </div>
              )}
              {notif.type !== 'rematch' && notif.type !== 'draw' && (
                <button onClick={() => handleDismissNotification(notif.id)} className="btn-ghost p-1.5">
                  <X className="w-4 h-4 text-komaru-textMuted" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}