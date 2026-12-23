import { useState, useCallback, useEffect, useMemo, useRef } from 'react'
import { Zap, Users, Clock, Search, X, RefreshCw, Bell, Shield, Star, UserPlus, MessageSquare, Link } from 'lucide-react'
import ChessBoard from '../ChessBoard'
import BulletIcon from '../BulletIcon'
import { TIME_CONTROLS } from '../GameClock'
import { useAudio } from '../../hooks/useAudio'
import { Chess } from 'chess.js'
import { t, DEFAULT_LANGUAGE } from '../../locales/translations'
import { useAuth } from '../../context/AuthContext'
import { awardKomaruCoins } from '../../utils/komaruWallet.js'

const PENDING_INVITE_KEY = 'komaru_pending_invite'

function getPendingInviteId() {
  if (typeof window === 'undefined') return ''
  const urlInviteId = new URLSearchParams(window.location.search).get('invite')?.trim()
  if (urlInviteId) {
    try { window.sessionStorage.setItem(PENDING_INVITE_KEY, urlInviteId) } catch {}
    window.setTimeout(() => {
      try {
        if (window.sessionStorage.getItem(PENDING_INVITE_KEY) === urlInviteId) restoreInviteQuery(urlInviteId)
      } catch {
        restoreInviteQuery(urlInviteId)
      }
    }, 0)
    return urlInviteId
  }
  try { return window.sessionStorage.getItem(PENDING_INVITE_KEY) || '' } catch { return '' }
}

function restoreInviteQuery(inviteId) {
  if (typeof window === 'undefined' || !inviteId) return
  const url = new URL(window.location.href)
  if (url.searchParams.get('invite') === inviteId) return
  url.searchParams.set('invite', inviteId)
  if (!url.hash) url.hash = '#play'
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
}

function clearInviteQuery(inviteId) {
  if (typeof window === 'undefined' || !inviteId) return
  try {
    if (window.sessionStorage.getItem(PENDING_INVITE_KEY) === inviteId) window.sessionStorage.removeItem(PENDING_INVITE_KEY)
  } catch {}
  const url = new URL(window.location.href)
  if (url.searchParams.get('invite') !== inviteId) return
  url.searchParams.delete('invite')
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
}

void getPendingInviteId()

const RATING_RANGES = [
  { min: 0, max: 800, labelKey: 'beginner', color: 'text-green-400' },
  { min: 800, max: 1200, labelKey: 'averagePlayer', color: 'text-blue-400' },
  { min: 1200, max: 1600, labelKey: 'clubPlayer', color: 'text-yellow-400' },
  { min: 1600, max: 2000, labelKey: 'advanced', color: 'text-orange-400' },
  { min: 2000, max: 2400, labelKey: 'expert', color: 'text-red-400' },
  { min: 2400, max: 3000, labelKey: 'master', color: 'text-purple-400' },
]

function getRatingMode(timeControl) {
  const category = String(timeControl?.category || '').toLowerCase()
  if (['bullet', 'blitz', 'rapid', 'classical'].includes(category)) return category
  const id = String(timeControl?.id || '').toLowerCase()
  if (id.startsWith('bullet')) return 'bullet'
  if (id.startsWith('blitz')) return 'blitz'
  if (id.startsWith('classical') || id.startsWith('rapid-30')) return 'classical'
  if (id.startsWith('rapid')) return 'rapid'
  return 'classical'
}

function getProfileRating(profile, mode) {
  const rating = Number(profile?.rating?.[mode])
  return Number.isFinite(rating) ? rating : null
}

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
  { id: 'custom', label: 'customGame', initial: 600, increment: 0, category: 'custom' },
]

// Quick Start time controls (subset for quick start tab)
const QUICK_START_CONTROLS = [
  { id: 'bullet-1', label: '1+0', initial: 60, increment: 0, category: 'bullet' },
  { id: 'bullet-2-1', label: '2+1', initial: 120, increment: 1, category: 'bullet' },
  { id: 'blitz-3', label: '3+0', initial: 180, increment: 0, category: 'blitz' },
  { id: 'blitz-3-2', label: '3+2', initial: 180, increment: 2, category: 'blitz' },
  { id: 'blitz-5', label: '5+0', initial: 300, increment: 0, category: 'blitz' },
  { id: 'blitz-5-3', label: '5+3', initial: 300, increment: 3, category: 'blitz' },
  { id: 'rapid-10', label: '10+0', initial: 600, increment: 0, category: 'rapid' },
  { id: 'rapid-10-5', label: '10+5', initial: 600, increment: 5, category: 'rapid' },
  { id: 'rapid-15-10', label: '15+10', initial: 900, increment: 10, category: 'rapid' },
  { id: 'rapid-30', label: '30+0', initial: 1800, increment: 0, category: 'classical' },
  { id: 'rapid-30-20', label: '30+20', initial: 1800, increment: 20, category: 'classical' },
  { id: 'custom', label: 'customGame', initial: 600, increment: 0, category: 'customGame' },
]

const CORRESPONDENCE_CONTROLS = [
  { id: 'correspondence-1d', labelKey: 'correspondence1Day', initial: 86400, increment: 0, category: 'correspondence' },
  { id: 'correspondence-3d', labelKey: 'correspondence3Days', initial: 259200, increment: 0, category: 'correspondence' },
  { id: 'correspondence-7d', labelKey: 'correspondence7Days', initial: 604800, increment: 0, category: 'correspondence' },
]

export default function PlayView({ socket, user, onNavigate, addNotification }) {
  const { language, updateUser, syncRating } = useAuth()
  const lang = language || DEFAULT_LANGUAGE
  const rawSocket = socket?.socket || socket
  const timeCategories = useMemo(() => [
    { id: 'bullet', label: t('bullet', lang), color: 'text-red-500', bg: 'bg-red-500/10' },
    { id: 'blitz', label: t('blitz', lang), color: 'text-orange-500', bg: 'bg-orange-500/10' },
    { id: 'rapid', label: t('rapid', lang), color: 'text-green-600', bg: 'bg-green-500/10' },
    { id: 'custom', label: t('customGame', lang), color: 'text-komaru-accent', bg: 'bg-komaru-accent/10' },
  ], [lang])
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
  const [gameMoves, setGameMoves] = useState([])
  const activeGame = useMemo(() => {
    if (!gameState) return null
    const game = new Chess()
    for (const san of gameMoves) game.move(san)
    return game.fen() === gameState ? game : new Chess(gameState)
  }, [gameState, gameMoves])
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
  const [openChallenges, setOpenChallenges] = useState([])
  const [pendingInviteId, setPendingInviteId] = useState(() => getPendingInviteId())
  const inviteJoinStateRef = useRef({ inviteId: '', inFlight: false, resolved: false, retryTimer: null, attempts: 0, requestVersion: 0 })

  const awardOnlineWin = useCallback((outcome, resultGameId = gameId) => {
    const rawResult = typeof outcome === 'string' ? outcome : outcome?.result
    const winner = rawResult === 'white' || rawResult === 'w' ? 'w' : rawResult === 'black' || rawResult === 'b' ? 'b' : null
    if (!resultGameId || !winner || winner !== myColor) return false
    const reward = awardKomaruCoins(user?.id || 'guest', 10, `online-win:${resultGameId}`, user || {})
    if (reward.awarded) updateUser({ komaruCoins: reward.wallet.balance, shopInventory: reward.wallet.ownedItems })
    return reward.awarded
  }, [gameId, myColor, updateUser, user])

  const { playNotification, playError, playGameStart } = useAudio()
  const languageRef = useRef(lang)
  const playErrorRef = useRef(playError)
  languageRef.current = lang
  playErrorRef.current = playError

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
        return [{ id: 'custom', label: 'customGame', initial: 600, increment: 0 }]
      case 'correspondence':
        return CORRESPONDENCE_CONTROLS
      default:
        return QUICK_START_CONTROLS
    }
  }

  const getTimeControlLabel = (control) => {
    if (control.id === 'custom') return t('customGame', lang)
    if (control.labelKey) return t(control.labelKey, lang)
    if (control.id === 'correspondence') return t('correspondence', lang)
    return control.label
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
      setGameMoves(Array.isArray(game.moves) ? game.moves : [])
      const control = game.timeControl || selectedTimeControl
      if (control.initial) {
        setSelectedTimeControl(control)
        setWhiteTime(Number.isFinite(game.whiteTime) ? game.whiteTime : control.initial)
        setBlackTime(Number.isFinite(game.blackTime) ? game.blackTime : control.initial)
      }
      setChatMessages([])
      setClockRunning(false)
      setGameOver(false)
      setResult(null)
      playGameStart()
    }

    const handleMove = (data) => {
      if (data.fen) {
        if (data.move) setGameMoves(previous => [...previous, data.move])
        setGameState(data.fen)
        setClockRunning(new Chess(data.fen).turn() === myColor)
      }
      if (data.whiteTime !== undefined) setWhiteTime(data.whiteTime)
      if (data.blackTime !== undefined) setBlackTime(data.blackTime)
    }

    const handleGameEnd = (data) => {
      awardOnlineWin(data.result, data.gameId || gameId)
      setGameOver(true)
      setResult(data.result === 'white' ? 'w' : data.result === 'black' ? 'b' : 'draw')
      setClockRunning(false)
      if (data.result !== 'draw') setShowRematch(true)
    }

    const handleRatingUpdate = (payload) => {
      if (user && !user.isGuest) syncRating(payload)
    }

    const handleOpponentLeft = () => {
      setNotifications(prev => [...prev, { id: Date.now(), type: 'info', message: t('opponentDisconnected', lang) }])
      setGameOver(true)
      setResult('draw')
      setClockRunning(false)
    }

    const handleRematchOffer = (data) => {
      setNotifications(prev => [...prev, {
        id: Date.now(),
        type: 'rematch',
        message: t('rematchOffered', lang, { from: data.from || data.opponentName || t('opponent', lang) }),
        gameId: data.gameId,
      }])
      playNotification()
    }

    const handleRematchAccepted = (data) => {
      setGameId(data.gameId)
      if (data.opponent) setOpponent({ ...data.opponent, name: data.opponent.username || data.opponent.name, anonymityEnabled: !!data.opponent.anonymityEnabled })
      setGameState(data.fen)
      setGameMoves([])
      setWhiteTime(selectedTimeControl.initial)
      setBlackTime(selectedTimeControl.initial)
      setClockRunning(false)
      setMyColor(data.color)
      setGameOver(false)
      setResult(null)
      setShowRematch(false)
      playNotification()
    }

    const handleError = (data) => {
      const message = data?.code === 'invite_unavailable' ? t('inviteUnavailable', lang) : data?.message || t('errorOccurred', lang)
      setNotifications(prev => [...prev, { id: Date.now(), type: 'error', message }])
      playError()
    }

    const handleChallengeList = (payload) => setOpenChallenges(Array.isArray(payload?.challenges) ? payload.challenges : [])
    const handleChallengeCreated = ({ inviteId }) => {
      const url = `${window.location.origin}/?invite=${encodeURIComponent(inviteId)}#play`
      setInviteUrl(url)
      navigator.clipboard?.writeText(url).catch(() => {})
    }
    socket.on('challenge:created', handleChallengeCreated)
    socket.on('challenge:error', handleError)
    const requestChallengeList = () => socket.emit('challenge:list')
    socket.on('challenge:list', handleChallengeList)
    socket.on('connect', requestChallengeList)
    if (socket.connected) requestChallengeList()
    socket.on('matchFound', handleGameFound)
    socket.on('opponentMove', handleMove)
    socket.on('gameEnd', handleGameEnd)
    socket.on('ratingUpdate', handleRatingUpdate)
    socket.on('opponentLeft', handleOpponentLeft)
    socket.on('drawOffered', (data) => setNotifications(prev => [...prev, { id: Date.now(), type: 'draw', gameId: data.gameId, message: t('drawOfferReceived', lang, { from: data.from || t('opponent', lang) }) }]))
    socket.on('rematchOffered', handleRematchOffer)
    socket.on('chatMessage', (data) => setChatMessages(prev => [...prev, data]))
    socket.on('chatError', handleError)
    socket.on('error', handleError)

    return () => {
      socket.off('challenge:created', handleChallengeCreated)
      socket.off('challenge:error', handleError)
      socket.off('challenge:list', handleChallengeList)
      socket.off('connect', requestChallengeList)
      socket.off('matchFound', handleGameFound)
      socket.off('opponentMove', handleMove)
      socket.off('gameEnd', handleGameEnd)
      socket.off('ratingUpdate', handleRatingUpdate)
      socket.off('opponentLeft', handleOpponentLeft)
      socket.off('drawOffered')
      socket.off('rematchOffered', handleRematchOffer)
      socket.off('chatMessage')
      socket.off('chatError', handleError)
      socket.off('error', handleError)
    }
  }, [socket, selectedTimeControl, myColor, gameId, awardOnlineWin, playNotification, playGameStart, playError, syncRating, user, lang])

  useEffect(() => {
    if (!rawSocket || !pendingInviteId) return undefined

    let active = true
    let state = inviteJoinStateRef.current
    if (state.inviteId !== pendingInviteId) {
      if (state.retryTimer) window.clearTimeout(state.retryTimer)
      state = { inviteId: pendingInviteId, inFlight: false, resolved: false, retryTimer: null, attempts: 0, requestVersion: 0 }
      inviteJoinStateRef.current = state
    }

    const clearRetryTimer = () => {
      if (state.retryTimer) window.clearTimeout(state.retryTimer)
      state.retryTimer = null
    }
    const finishInvite = () => {
      if (state.resolved) return
      state.resolved = true
      state.inFlight = false
      state.requestVersion += 1
      clearRetryTimer()
      clearInviteQuery(pendingInviteId)
      if (active) setPendingInviteId(current => current === pendingInviteId ? '' : current)
    }
    const notifyInviteError = () => {
      setNotifications(previous => [...previous, { id: Date.now(), type: 'error', message: t('inviteUnavailable', languageRef.current) }])
      playErrorRef.current()
    }
    const requestJoin = () => {
      if (!active || state.resolved || state.inFlight || !rawSocket.connected) return
      restoreInviteQuery(pendingInviteId)
      state.inFlight = true
      state.attempts += 1
      const requestVersion = ++state.requestVersion
      rawSocket.timeout(5000).emit('challenge:join', { inviteId: pendingInviteId }, (timeoutError, response) => {
        if (state.inviteId !== pendingInviteId || state.requestVersion !== requestVersion) return
        state.inFlight = false
        if (state.resolved) return
        if (timeoutError || !response) {
          const retryDelay = Math.min(500 * (2 ** Math.min(state.attempts - 1, 4)), 8000)
          if (active && !state.retryTimer) {
            state.retryTimer = window.setTimeout(() => {
              state.retryTimer = null
              requestJoin()
            }, retryDelay)
          }
          return
        }
        if (response.ok) {
          finishInvite()
          return
        }
        notifyInviteError()
        finishInvite()
      })
    }
    const scheduleJoin = () => {
      if (!active || state.resolved || state.retryTimer) return
      state.retryTimer = window.setTimeout(() => {
        state.retryTimer = null
        requestJoin()
      }, 0)
    }
    const handleConnect = () => {
      state.requestVersion += 1
      state.inFlight = false
      clearRetryTimer()
      scheduleJoin()
    }
    const handleDisconnect = () => {
      state.requestVersion += 1
      state.inFlight = false
      clearRetryTimer()
    }
    const handleInviteAccepted = (data) => {
      if (data?.inviteId === pendingInviteId) finishInvite()
    }
    const handleInviteRejected = (data) => {
      if (data?.inviteId === pendingInviteId) finishInvite()
    }

    rawSocket.on('connect', handleConnect)
    rawSocket.on('disconnect', handleDisconnect)
    rawSocket.on('matchFound', handleInviteAccepted)
    rawSocket.on('challenge:error', handleInviteRejected)
    if (rawSocket.connected) scheduleJoin()

    return () => {
      active = false
      state.requestVersion += 1
      state.inFlight = false
      clearRetryTimer()
      rawSocket.off('connect', handleConnect)
      rawSocket.off('disconnect', handleDisconnect)
      rawSocket.off('matchFound', handleInviteAccepted)
      rawSocket.off('challenge:error', handleInviteRejected)
    }
  }, [rawSocket, pendingInviteId])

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
    socket.emit('cancelSearch', lang)
    setSearching(false)
  }, [socket, searching, lang])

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
    setNotifications(prev => [...prev, { id: Date.now(), type: 'info', message: t('drawOfferedToOpponent', lang) }])
  }, [socket, gameId, gameOver, lang])

  const handleAcceptDraw = useCallback((notif) => {
    if (!socket || !notif.gameId) return
    socket.emit('acceptDraw', { gameId: notif.gameId })
    setNotifications(prev => prev.filter(item => item.id !== notif.id))
  }, [socket])

  const handleSendMessage = useCallback(() => {
    const message = chatDraft.trim()
    if (!message || !socket || !gameId) return
    socket.emit('sendMessage', { gameId, message })
    setChatMessages(prev => [...prev, { from: user?.username || t('you', lang), message, timestamp: new Date().toISOString() }])
    setChatDraft('')
  }, [chatDraft, socket, gameId, user, lang])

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

  const handleBoardMove = useCallback((move, fen, clockTimes) => {
    if (!socket || !gameId || gameOver) return
    if (move) {
      setGameMoves(previous => [...previous, move.san])
      setGameState(fen)
      setClockRunning(!new Chess(fen).isGameOver())
      const nextWhiteTime = clockTimes?.whiteTime ?? whiteTime
      const nextBlackTime = clockTimes?.blackTime ?? blackTime
      setWhiteTime(nextWhiteTime)
      setBlackTime(nextBlackTime)
      socket.emit('makeMove', { gameId, move: move.san, fen, whiteTime: nextWhiteTime, blackTime: nextBlackTime })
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
    awardOnlineWin(data.result, gameId)
    setGameOver(true)
    setResult(data.result === 'white' ? 'w' : data.result === 'black' ? 'b' : 'draw')
    setClockRunning(false)
    if (socket && gameId) socket.emit('finishGame', { gameId, result: data.result })
  }, [socket, gameId, awardOnlineWin])

  // Notification dismissal timeout
  useEffect(() => {
    notifications.forEach(n => {
      if (n.type !== 'rematch') {
        setTimeout(() => handleDismissNotification(n.id), 5000)
      }
    })
  }, [notifications, handleDismissNotification])

  const getRatingInfo = (rating) => {
    const range = RATING_RANGES.find(item => rating >= item.min && rating < item.max) || RATING_RANGES[RATING_RANGES.length - 1]
    return { ...range, label: t(range.labelKey, lang) }
  }
  const selectedRatingMode = getRatingMode(selectedTimeControl)
  const userRatingForControl = getProfileRating(user, selectedRatingMode)
  const opponentRatingForControl = opponent?.rating != null && Number.isFinite(Number(opponent.rating)) ? Number(opponent.rating) : null

  return (
    <div data-testid="play-view" className="flex flex-col h-full w-full max-w-7xl mx-auto px-4 py-6 gap-6 min-h-[calc(100vh-64px)]">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-komaru-text flex items-center gap-3">
            <Zap className="w-7 h-7 text-komaru-accent" />
            {t('playOnline', lang)}
          </h1>
          <p className="text-komaru-textMuted mt-1">{t('findGameInSeconds', lang)}</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <div className="hidden sm:flex items-center gap-2 px-4 py-2 bg-komaru-bg border border-komaru-border rounded-lg">
            <Shield className="w-4 h-4 text-komaru-accent" />
            <span className="text-sm font-medium text-komaru-text">{t('ratedGamesAffectRating', lang)}</span>
          </div>
        </div>
      </div>

      {/* Time Control Section with Tabs and 3x4 Lichess-style Grid */}
      {!gameId && (
      <div className="card">
        {/* Tabs: Quick Start, Lobby, Play with Friend */}
        <div className="flex gap-1 mb-4 border-b border-komaru-border">
          {[
            { id: 'quick', label: t('quickStart', lang), icon: Zap },
            { id: 'lobby', label: t('waitingRoom', lang), icon: Users },
            { id: 'correspondence', label: t('correspondence', lang), icon: Clock },
            { id: 'friend', label: t('playWithFriend', lang), icon: UserPlus },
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
              {timeCategories.map(category => (
                <div key={category.id} className="space-y-2">
                  <div className="mb-1 flex items-center gap-2">
                    {category.id === 'bullet' ? <BulletIcon className={`h-4 w-4 ${category.color}`} /> : <Clock className={`h-4 w-4 ${category.color}`} />}
                    <span className={`text-xs font-semibold uppercase tracking-wider ${category.color}`}>{category.label}</span>
                    <div className="flex-1 h-px bg-komaru-border" />
                  </div>
                  <div className="grid grid-cols-4 gap-3">
                    {LICHESS_TIME_CONTROLS
                      .filter(tc => tc.category === category.id)
                      .map(tc => (
                        <button
                          key={tc.id}
                          data-testid={`play-time-control-${tc.id}`}
                          onClick={() => !searching && !gameId && setSelectedTimeControl(tc)}
                          disabled={searching || gameId}
                          className={`p-4 py-3 rounded-xl border transition-all duration-200 text-center relative ${
                            selectedTimeControl.id === tc.id
                              ? 'border-komaru-accent bg-komaru-accent/10 text-komaru-accent'
                              : 'border-komaru-border bg-komaru-bg text-komaru-text hover:border-komaru-accent/50'
                          } ${(searching || gameId) ? 'opacity-50 cursor-not-allowed' : ''}`}
                        >
                          <span className="font-bold text-base">{getTimeControlLabel(tc)}</span>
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
                  data-testid={`play-time-control-${tc.id}`}
                  onClick={() => !searching && !gameId && setSelectedTimeControl(tc)}
                  disabled={searching || gameId}
                  className={`min-h-20 p-4 rounded-lg border transition-all duration-200 text-center relative ${
                    selectedTimeControl.id === tc.id
                      ? 'border-komaru-accent bg-komaru-accent/10 text-komaru-accent'
                      : 'border-komaru-border bg-komaru-bg text-komaru-text hover:border-komaru-accent/50'
                  } ${(searching || gameId) ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <span className="block font-bold text-base">{getTimeControlLabel(tc)}</span>
                  {tc.category && <span className="mt-1 flex items-center justify-center gap-1 text-xs text-komaru-textMuted">{tc.category === 'bullet' && <BulletIcon className="h-3 w-3" />}{t(tc.category, lang)}</span>}
                  {selectedTimeControl.id === tc.id && (
                    <div className="absolute inset-0 border border-komaru-accent/30 pointer-events-none rounded-lg" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      )}

      {selectedTab === 'lobby' && !searching && !gameId && (
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-komaru-border p-4">
            <div><h2 className="font-semibold text-komaru-text">{t('openChallenges', lang)}</h2><p className="text-xs text-komaru-textMuted">{t('acceptToStartGame', lang)}</p></div>
            <button className="btn-outline px-3 py-2 text-sm" disabled={!socket?.connected} onClick={() => socket?.emit('challenge:list')}>{t('refreshList', lang)}</button>
          </div>
          {openChallenges.length ? (
            <div className="overflow-x-auto"><table className="w-full min-w-[34rem] text-left"><thead><tr className="border-b border-komaru-border text-xs uppercase text-komaru-textMuted"><th className="p-3">{t('playerLabel', lang)}</th><th className="p-3">{t('timeControlLabel', lang)}</th><th className="p-3">{t('createdLabel', lang)}</th><th className="p-3 text-right">{t('actionLabel', lang)}</th></tr></thead><tbody>{openChallenges.map(challenge => <tr key={challenge.inviteId} className="border-b border-komaru-border/60"><td className="p-3 text-komaru-text">{challenge.username}</td><td className="p-3 font-mono text-komaru-textMuted">{challenge.timeControl?.label || '—'}</td><td className="p-3 text-sm text-komaru-textMuted">{new Date(challenge.createdAt).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })}</td><td className="p-3 text-right"><button className="btn-primary px-3 py-2 text-sm" disabled={!socket?.connected} onClick={() => socket?.emit('challenge:join', { inviteId: challenge.inviteId })}>{t('accept', lang)}</button></td></tr>)}</tbody></table></div>
          ) : <p className="p-6 text-center text-sm text-komaru-textMuted">{t('noOpenChallenges', lang)}</p>}
        </section>
      )}

      {/* Main Game Area or Searching */}
      {searching && !gameId ? (
        <div data-testid="play-searching" className="card flex flex-col items-center justify-center py-16 relative overflow-hidden">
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
              <h3 className="text-xl font-bold text-komaru-text">{t('searchingForGame', lang, { timeControl: getTimeControlLabel(selectedTimeControl) })}</h3>
              <p className="text-komaru-textMuted mt-1">{t('matchingWithSimilarRating', lang)}</p>
              <div className="mt-4 flex items-center justify-center gap-4 text-sm text-komaru-textDim">
                <span className="flex items-center gap-1">
                  <Bell className="w-4 h-4" />
                  {t('soundOn', lang)}
                </span>
                <span className="flex items-center gap-1" id="online-count">
                  <Users className="w-4 h-4" />
                  <span id="online-value">—</span> {t('online', lang)}
                </span>
              </div>
            </div>
            <button
              onClick={handleCancelSearch}
              className="btn-secondary flex items-center gap-2 mt-4"
            >
              <X className="w-5 h-5" />
              {t('cancelSearch', lang)}
            </button>
          </div>
        </div>
      ) : gameId ? (
        <div className="komaru-game-layout" data-testid="play-active-layout">
          <section data-testid="play-board-panel" className="komaru-game-layout__board">
            <ChessBoard
              game={activeGame || undefined}
              onMove={handleBoardMove}
              onGameEnd={handleGameEnd}
              timeControl={selectedTimeControl}
              whiteTime={whiteTime}
              blackTime={blackTime}
              onTimeChange={handleTimeChange}
              clockRunning={clockRunning}
              onClockRunningChange={handleClockRunningChange}
              orientation={myColor === 'w' ? 'white' : 'black'}
              isOpponentTurn={!!activeGame && activeGame.turn() !== myColor}
              gameDisabled={gameOver}
              whiteName={myColor === 'w' ? (user?.username || t('you', lang)) : (opponent?.name || t('opponent', lang))}
              blackName={myColor === 'b' ? (user?.username || t('you', lang)) : (opponent?.name || t('opponent', lang))}
              whiteRating={myColor === 'w' ? userRatingForControl : opponentRatingForControl}
              blackRating={myColor === 'b' ? userRatingForControl : opponentRatingForControl}
              flipped={myColor === 'b'}
              showCoords={true}
              enableSounds={true}
              lastMove={null}
              check={activeGame?.inCheck() || false}
            />
          </section>
          <aside className="komaru-game-panel" data-testid="play-game-panel">
            <div className="komaru-game-panel__scroll space-y-4">
              {/* Opponent Info */}
              <div className="card p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className={`w-14 h-14 rounded-full bg-gradient-to-br ${myColor === 'w' ? 'from-white to-gray-200' : 'from-komaru-bg to-komaru-textDim'} flex items-center justify-center border-2 ${myColor === 'w' ? 'border-gray-300' : 'border-komaru-border'}`}>
                    <span className="text-2xl">{opponent?.name ? opponent?.name.charAt(0).toUpperCase() : t('anonymous', lang)}</span>
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-lg font-bold text-komaru-text">{opponent?.anonymityEnabled ? t('anonymous', lang) : (opponent?.name || t('opponent', lang))}</h3>
                      {opponentRatingForControl !== null && (
                        <span data-testid="play-opponent-rating" data-rating-mode={selectedRatingMode} data-rating-value={opponentRatingForControl} title={getTimeControlLabel(selectedTimeControl)} className={`text-sm font-medium px-2 py-0.5 rounded-full ${getRatingInfo(opponentRatingForControl).color} bg-opacity-20`}>
                          {opponentRatingForControl} · {getTimeControlLabel(selectedTimeControl)}
                        </span>
                      )}
                    </div>
                    <div className="text-sm text-komaru-textMuted flex items-center gap-2">
                      <span>{opponent?.title || ''}</span>
                      {opponent?.online && <span className="w-2 h-2 rounded-full bg-green-400" />}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap justify-end">
                  {userRatingForControl !== null && <span data-testid="play-user-rating" data-rating-mode={selectedRatingMode} data-rating-value={userRatingForControl} title={getTimeControlLabel(selectedTimeControl)} className={`rounded-full border border-komaru-border bg-komaru-bg px-2 py-1 text-xs font-medium ${getRatingInfo(userRatingForControl).color}`}>{t('you', lang)}: {userRatingForControl} · {getTimeControlLabel(selectedTimeControl)}</span>}
                  <button onClick={handleOfferDraw} disabled={gameOver} className="btn-ghost text-sm">{t('offerDraw', lang)}</button>
                  <button onClick={handleResign} disabled={gameOver} className="btn-danger text-sm">{t('resign', lang)}</button>
                </div>
              </div>

              <section className="card p-4 space-y-3" aria-label={t('gameChat', lang)}>
                <h3 className="font-semibold text-komaru-text">{t('gameChat', lang)}</h3>
                <div className="max-h-40 min-h-12 overflow-y-auto space-y-2 text-sm" aria-live="polite">
                  {chatMessages.map((item, index) => <p key={`${item.timestamp || index}-${index}`} className="text-komaru-textMuted"><span className="font-medium text-komaru-text">{item.from}: </span>{item.message}</p>)}
                </div>
                <div className="flex gap-2">
                  <input value={chatDraft} onChange={(event) => setChatDraft(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && handleSendMessage()} maxLength={300} className="input-field" placeholder={t('messagePlaceholder', lang)} />
                  <button onClick={handleSendMessage} disabled={!chatDraft.trim()} className="btn-primary">{t('sendMessage', lang)}</button>
                </div>
              </section>

              {/* Game Status */}
              <div className="card p-4 flex flex-col gap-4">
                <div className="flex items-center gap-4 flex-wrap">
                  {gameOver ? (
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center ${result === 'draw' ? 'bg-yellow-500/20' : result === myColor ? 'bg-green-500/20' : 'bg-red-500/20'}`}>
                        {result === 'draw' ? <Star className="w-5 h-5 text-yellow-400" /> : result === myColor ? <Zap className="w-5 h-5 text-green-400" /> : <X className="w-5 h-5 text-red-500" />}
                      </div>
                      <div>
                        <p className="font-bold text-komaru-text">{result === 'draw' ? t('draw', lang) : result === myColor ? t('youWon', lang) : t('youLost', lang)}</p>
                        <p className="text-sm text-komaru-textMuted">{t('gameOver', lang)}</p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center ${clockRunning && myColor === (activeGame?.turn() || 'w') ? 'bg-komaru-accent/20' : 'bg-komaru-bg'}`}>
                        {clockRunning && myColor === (activeGame?.turn() || 'w') ? <Zap className="w-5 h-5 text-komaru-accent animate-pulse" /> : <Clock className="w-5 h-5 text-komaru-textMuted" />}
                      </div>
                      <div>
                        <p className="font-medium text-komaru-text">{myColor === (activeGame?.turn() || 'w') ? t('yourTurn', lang) : t('opponentTurn', lang)}</p>
                        <p className="text-sm text-komaru-textMuted">{getTimeControlLabel(selectedTimeControl)} • {selectedTimeControl.increment > 0 ? `+${selectedTimeControl.increment}s` : t('noIncrement', lang)}</p>
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {showRematch && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm text-komaru-textMuted">{t('rematchQuestion', lang)}</span>
                      <button onClick={handleRematch} className="btn-primary text-sm">{t('accept', lang)}</button>
                      <button onClick={handleDeclineRematch} className="btn-outline text-sm">{t('decline', lang)}</button>
                    </div>
                  )}
                  {!gameOver && !showRematch && <button onClick={() => setShowRematch(true)} className="btn-outline text-sm"><RefreshCw className="w-4 h-4 mr-1" />{t('rematch', lang)}</button>}
                  {gameOver && !showRematch && <button onClick={() => { setGameId(null); setOpponent(null); }} className="btn-primary"><Search className="w-4 h-4 mr-1" />{t('newGame', lang)}</button>}
                </div>
              </div>
            </div>
          </aside>
        </div>
      ) : (
        <div className="card flex flex-col items-center justify-center py-16">
          <div className="w-20 h-20 rounded-full bg-komaru-bg border border-komaru-border flex items-center justify-center mb-6">
            <Zap className="w-10 h-10 text-komaru-accent" />
          </div>
          <h3 className="text-xl font-bold text-komaru-text mb-2">{t('readyToPlay', lang)}</h3>
          <p className="text-komaru-textMuted text-center max-w-md mb-6">
            {t('selectTimeControl', lang)}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 w-full max-w-lg">
            <button
              data-testid="play-find-game"
              onClick={handleSearch}
              disabled={!socket?.connected}
              className="btn-primary flex-1 flex items-center justify-center gap-2 py-4 text-lg font-semibold"
            >
              <Zap className="w-5 h-5" />
              {t('findGameLabel', lang, { label: getTimeControlLabel(selectedTimeControl) })}
            </button>
            {['friend', 'correspondence', 'lobby'].includes(selectedTab) && (
              <button onClick={handleCreateFriendInvite} disabled={!socket?.connected} className="btn-outline flex-1 flex items-center justify-center gap-2 py-4 font-semibold">
                <Link className="w-5 h-5" /> {t('createInvite', lang)}
              </button>
            )}
          </div>
          {inviteUrl && ['friend', 'correspondence', 'lobby'].includes(selectedTab) && <input readOnly value={inviteUrl} onClick={(event) => event.currentTarget.select()} className="input-field max-w-lg mt-3" aria-label={t('createInvite', lang)} />}
          <p className="text-xs text-komaru-textDim mt-4 text-center">
            {socket ? t('connectedToServer', lang) : t('connecting', lang)}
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
                  <button onClick={() => handleAcceptRematch(notif)} className="btn-primary text-sm px-3">{t('accept', lang)}</button>
                  <button onClick={() => handleDismissNotification(notif.id)} className="btn-ghost text-sm p-2"><X className="w-4 h-4" /></button>
                </div>
              )}
              {notif.type === 'draw' && (
                <div className="flex items-center gap-2">
                  <button onClick={() => handleAcceptDraw(notif)} className="btn-primary text-sm px-3">{t('accept', lang)}</button>
                  <button onClick={() => handleDismissNotification(notif.id)} className="btn-ghost text-sm px-2">{t('decline', lang)}</button>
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