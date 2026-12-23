import { memo, useState, useCallback, useEffect, useMemo, useRef } from 'react'
import { Bot, Zap, Shield, Star, Crown, ChevronDown, ChevronUp, User, X, RefreshCw, Flag, Clock, Palette, Settings, Play, Lock } from 'lucide-react'
import { Chess } from 'chess.js'
import ChessBoard from '../ChessBoard'
import { TIME_CONTROLS } from '../GameClock'
import { BOTS, EXCLUSIVE_BOTS } from '../../utils/chess'
import { useAudio } from '../../hooks/useAudio'
import { useTheme } from '../../context/ThemeContext'
import { useAuth } from '../../context/AuthContext'
import { getPieceProgress, recordPieceBotWin } from '../../utils/pieceProgress.js'
import { useLocalBotEngine } from '../../hooks/useLocalBotEngine'

const normalizeFen = (fen) => (fen && fen !== 'start' ? fen : new Chess().fen())

// Consistent engraved silhouette fallback, optionally layered beneath an archival portrait.
function BotAvatar({ avatar, className = '' }) {
  const isImageUrl = typeof avatar === 'string' && /^https?:\/\//.test(avatar)
  return (
    <div className={`relative flex h-full w-full items-end justify-center overflow-hidden rounded-xl bg-gradient-to-b from-[#1f3345] to-[#080d13] ${className}`}>
      <svg viewBox="0 0 96 96" className="absolute inset-0 h-full w-full" aria-hidden="true">
        <path d="M18 96c2-19 11-30 26-35l4-5-9-8c-4-4-6-9-6-15 0-13 7-23 17-23s17 10 17 23c0 6-2 11-6 15l-9 8 4 5c15 5 24 16 26 35z" fill="#9aabb9" />
        <path d="M28 96c3-15 9-23 20-27 11 4 17 12 20 27" fill="#182532" />
        <path d="M48 9c13 0 22 11 21 25-1 12-8 21-21 24-13-3-20-12-21-24C26 20 35 9 48 9z" fill="none" stroke="var(--komaru-accent)" strokeOpacity=".7" strokeWidth="1.4" />
        <path d="M8 76h80M15 82h66" stroke="var(--komaru-accent)" strokeOpacity=".22" />
      </svg>
      {isImageUrl && <img src={avatar} alt="" className="absolute inset-0 h-full w-full object-cover grayscale contrast-110" referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.remove() }} />}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-komaru-accent/5" />
    </div>
  )
}

// 20 local engine presets with the requested +200 Elo labels.
const STOCKFISH_LEVELS = Array.from({ length: 20 }, (_, index) => {
  const level = index + 1
  const elo = level * 200
  return { level, elo, name: `Stockfish · ${level}`, desc: `Уровень ${level} · ${elo} Эло` }
})

const getStockfishBot = (level) => {
  const preset = STOCKFISH_LEVELS[Math.max(0, Math.min(19, level - 1))]
  return {
    id: `stockfish-${preset.level}`,
    name: preset.name,
    rating: preset.elo,
    avatar: null,
    isStockfish: true,
    level: preset.level,
    style: preset.desc,
    blurb: `Локальный шахматный движок, уровень ${preset.level}.`,
  }
}

const BotCard = memo(function BotCard({ bot, isSelected, onSelect, getRatingInfo, isGrandmaster }) {
  const ratingInfo = getRatingInfo(bot.rating)
  const isStockfish = bot.isStockfish
  const isCelebrity = bot.isCelebrity && !isGrandmaster
  return (
    <button onClick={() => onSelect(bot)} className={`bot-select-card relative group rounded-xl border-2 p-3 transition-colors duration-200 ${isSelected ? 'border-komaru-accent bg-komaru-accent/10 shadow-lg shadow-komaru-accent/25' : 'border-komaru-border bg-komaru-bg hover:border-komaru-accent/50 hover:bg-komaru-accent/5'}`}>
      <div className="flex items-start gap-3">
        <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-komaru-accent/30 bg-komaru-bg">
          <BotAvatar avatar={bot.avatar} />
          {isStockfish && <span className="absolute bottom-0 right-0 rounded-tl bg-komaru-accent px-1 text-xs font-bold text-white">L{bot.level}</span>}
          {isCelebrity && bot.title && <span className="absolute right-0 top-0 rounded-bl bg-komaru-accent px-1 text-xs font-bold text-white">{bot.title}</span>}
        </div>
        <div className="min-w-0 flex-1 text-left">
          <div className="flex items-center gap-2">
            <h4 className="truncate font-medium text-komaru-text group-hover:text-komaru-accent">{bot.name}</h4>
            <span className={`text-base font-bold ${ratingInfo.color}`}>{bot.rating}</span>
          </div>
          <p className="mt-1 line-clamp-1 text-xs text-komaru-textMuted">{bot.style || bot.blurb}</p>
        </div>
      </div>
      {isSelected && <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-komaru-accent text-xs font-bold text-white">✓</span>}
    </button>
  )
})

const CategoryAccordion = memo(function CategoryAccordion({ category, isExpanded, onToggle, selectedBotId, onSelect, getRatingInfo }) {
  const ratingInfo = getRatingInfo(category.bots[0]?.rating || category.minElo)
  return (
    <div className="card overflow-hidden">
      <button onClick={() => onToggle(category.id)} className="w-full px-4 py-4 flex items-center justify-between gap-4 bg-komaru-bg/50 hover:bg-komaru-accent/5 transition-colors">
        <div className="flex items-center gap-3"><span className="text-xl">{category.emoji}</span><div><h4 className="font-semibold text-komaru-text">{category.title}</h4><p className="text-sm text-komaru-textMuted">{category.bots.length} ботов</p></div></div>
        <div className="flex items-center gap-3"><span className={`text-sm font-medium px-2 py-1 rounded-full ${ratingInfo.bg} ${ratingInfo.border} ${ratingInfo.color}`}>{ratingInfo.label}</span>{isExpanded ? <ChevronUp className="h-5 w-5 text-komaru-accent" /> : <ChevronDown className="h-5 w-5 text-komaru-textMuted" />}</div>
      </button>
      {isExpanded && <div className="p-4 border-t border-komaru-border bg-komaru-bg/30"><div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {category.bots.map(bot => <BotCard key={bot.id} bot={bot} isSelected={selectedBotId === bot.id} onSelect={onSelect} getRatingInfo={getRatingInfo} isGrandmaster={false} />)}
      </div></div>}
    </div>
  )
})

const GrandmasterBadge = memo(function GrandmasterBadge({ bot, isSelected, onSelect, getRatingInfo }) {
  const ratingInfo = getRatingInfo(bot.rating)
  return (
    <button onClick={() => onSelect(bot)} className={`bot-select-card relative group flex flex-col items-center rounded-2xl border-2 p-3 transition-colors ${isSelected ? 'border-komaru-accent bg-komaru-accent/10 shadow-lg shadow-komaru-accent/25' : 'border-komaru-border bg-komaru-bg hover:border-komaru-accent/50 hover:bg-komaru-accent/5'}`}>
      <div className="relative mb-3 h-20 w-20 overflow-hidden rounded-2xl border border-komaru-accent/40 md:h-24 md:w-24"><BotAvatar avatar={bot.avatar} />{bot.rating >= 2700 && <Crown className="absolute bottom-1 right-1 h-5 w-5 text-komaru-accent drop-shadow" />}</div>
      {bot.title && <div className="absolute left-2 top-2 rounded bg-komaru-accent px-1.5 py-0.5 text-xs font-bold text-white">{bot.title}</div>}
      <h4 className="mb-1 w-full truncate text-center font-bold text-komaru-text group-hover:text-komaru-accent">{bot.name}</h4>
      <span className={`text-lg font-bold ${ratingInfo.color}`}>{bot.rating}</span>
      <p className="mt-1 line-clamp-1 text-center text-xs text-komaru-textMuted">{bot.style}</p>
      {isSelected && <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-komaru-accent text-xs font-bold text-white">✓</span>}
      <div className="pointer-events-none absolute inset-0 rounded-xl border-2 border-komaru-accent/30 opacity-0 transition-opacity group-hover:opacity-100" />
      <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 w-56 -translate-x-1/2 opacity-0 transition-opacity group-hover:opacity-100"><div className="rounded-lg bg-komaru-accent/95 p-2 text-xs text-white">“{bot.quotes?.start || bot.blurb}”</div></div>
    </button>
  )
})

export default function BotsView({ socket, user, onNavigate }) {
  const { theme, toggleTheme } = useTheme()
  const { updateUser } = useAuth()
  const [selectedBot, setSelectedBot] = useState(null)
  const [selectedTimeControl, setSelectedTimeControl] = useState(TIME_CONTROLS[1]) // Blitz
  const [selectedColor, setSelectedColor] = useState('white') // white, black, random
  const [selectedStockfishLevel, setSelectedStockfishLevel] = useState(4)
  const [puzzlesSolved, setPuzzlesSolved] = useState(() => {
    try {
      return Math.max(Number(user?.puzzlesSolved) || 0, Number(localStorage.getItem(`komaru_puzzles_solved:${user?.id || 'guest'}`)) || 0)
    } catch {
      return Math.max(0, Number(user?.puzzlesSolved) || 0)
    }
  })
  const unlockedExclusiveCount = Math.min(EXCLUSIVE_BOTS.length, Math.floor(puzzlesSolved / 3))
  const [gameState, setGameState] = useState(null)
  const [whiteTime, setWhiteTime] = useState(selectedTimeControl.initial)
  const [blackTime, setBlackTime] = useState(selectedTimeControl.initial)
  const [clockRunning, setClockRunning] = useState(false)
  const [myColor, setMyColor] = useState('w')
  const myColorRef = useRef(myColor)
  const botOutcomeRecordedRef = useRef(false)
  myColorRef.current = myColor
  const [gameOver, setGameOver] = useState(false)
  const [result, setResult] = useState(null)
  const [thinking, setThinking] = useState(false)
  const [botMove, setBotMove] = useState(null)
  const [quote, setQuote] = useState('')
  const [expandedCategories, setExpandedCategories] = useState(['beginner', 'novice', 'intermediate'])
  const [notifications, setNotifications] = useState([])

  const recordBotOutcome = useCallback((outcome) => {
    const rawResult = typeof outcome === 'string' ? outcome : outcome?.result
    if (!selectedBot || !rawResult || botOutcomeRecordedRef.current) return
    const isDraw = rawResult === 'draw' || rawResult === '1/2-1/2'
    const winner = rawResult === 'white' || rawResult === 'w' ? 'w' : rawResult === 'black' || rawResult === 'b' ? 'b' : null
    if (!isDraw && !winner) return
    botOutcomeRecordedRef.current = true
    const won = !isDraw && winner === myColorRef.current
    const progress = won ? recordPieceBotWin(user, selectedBot.rating) : getPieceProgress(user)
    const stats = user?.stats || {}
    updateUser({
      stats: {
        ...stats,
        games: (Number(stats.games) || 0) + 1,
        wins: (Number(stats.wins) || 0) + (won ? 1 : 0),
        losses: (Number(stats.losses) || 0) + (!won && !isDraw ? 1 : 0),
        draws: (Number(stats.draws) || 0) + (isDraw ? 1 : 0),
        botWins: progress.botWins,
        botWins1000Plus: progress.botWins1000Plus,
        lessonsCompleted: Math.max(Number(stats.lessonsCompleted) || 0, Number(user?.lessonsCompleted) || 0),
      },
    })
  }, [selectedBot, updateUser, user])

  const { playNotification, playError, setEnabled: setAudioEnabled } = useAudio()

  useEffect(() => {
    const stored = Number(localStorage.getItem(`komaru_puzzles_solved:${user?.id || 'guest'}`)) || 0
    setPuzzlesSolved(Math.max(Number(user?.puzzlesSolved) || 0, stored))
  }, [user?.id, user?.puzzlesSolved])

  useEffect(() => {
    const requestedId = sessionStorage.getItem('komaru_unlock_bot')
    if (!requestedId) return
    const bot = EXCLUSIVE_BOTS.find(item => item.id === requestedId)
    if (bot && bot.unlockAt <= puzzlesSolved) {
      setSelectedBot(bot)
      setQuote(bot.blurb)
    }
    sessionStorage.removeItem('komaru_unlock_bot')
  }, [puzzlesSolved])

  // Get rating info
  const getRatingInfo = useCallback((rating) => {
    if (rating >= 2400) return { label: 'Гроссмейстер', color: 'text-purple-400', bg: 'bg-purple-500/20', border: 'border-purple-500/30' }
    if (rating >= 2200) return { label: 'Мастер', color: 'text-red-400', bg: 'bg-red-500/20', border: 'border-red-500/30' }
    if (rating >= 2000) return { label: 'Эксперт', color: 'text-orange-400', bg: 'bg-orange-500/20', border: 'border-orange-500/30' }
    if (rating >= 1800) return { label: 'Продвинутый', color: 'text-yellow-400', bg: 'bg-yellow-500/20', border: 'border-yellow-500/30' }
    if (rating >= 1500) return { label: 'Клубный игрок', color: 'text-blue-400', bg: 'bg-blue-500/20', border: 'border-blue-500/30' }
    if (rating >= 1200) return { label: 'Опытный', color: 'text-green-400', bg: 'bg-green-500/20', border: 'border-green-500/30' }
    return { label: 'Новичок', color: 'text-gray-400', bg: 'bg-gray-500/20', border: 'border-gray-500/30' }
  }, [])

  // Toggle category expansion
  const toggleCategory = useCallback((id) => {
    setExpandedCategories(prev =>
      prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]
    )
  }, [])

  // Select a bot
  const handleSelectBot = useCallback((bot) => {
    if (bot.isExclusive && bot.unlockAt > puzzlesSolved) return
    setSelectedBot(bot)
    if (bot.isStockfish && bot.level) setSelectedStockfishLevel(bot.level)
    // Set a random quote from the bot
    if (bot.quotes?.start) {
      setQuote(bot.quotes.start)
    } else if (bot.isStockfish) {
      setQuote(`Уровень ${bot.level}. Готов к игре.`)
    } else {
      setQuote(bot.blurb || 'Приготовься к битве!')
    }
  }, [puzzlesSolved])

  // Local bot engine instance
  const localBotEngine = useLocalBotEngine(
    selectedTimeControl.startFen || 'start',
    // onMoveMade callback
    (move, fen) => {
      setGameState(fen)
      if (!move) {
        setBotMove(null)
        return
      }
      setBotMove({ from: move.from, to: move.to })
      const movedColor = new Chess(fen).turn() === 'w' ? 'b' : 'w'
      if (movedColor !== myColorRef.current && selectedTimeControl.increment > 0) {
        if (movedColor === 'w') setWhiteTime(previous => previous + selectedTimeControl.increment)
        else setBlackTime(previous => previous + selectedTimeControl.increment)
      }
      setThinking(false)
      setClockRunning(myColorRef.current === new Chess(fen).turn())
    },
    // onGameEnd callback - result is 'white' | 'black' | 'draw' (same as ChessBoard)
    (data) => {
      recordBotOutcome(data.result)
      setGameOver(true)
      const resultValue = data.result === 'w' ? 'white' : data.result === 'b' ? 'black' : data.result === '1/2-1/2' ? 'draw' : data.result
      setResult(resultValue)
      setClockRunning(false)
      setThinking(false)
      if (selectedBot?.quotes) {
        const myColorWord = myColor === 'w' ? 'white' : 'black'
        // If player won (result === myColorWord), bot says its 'lose' quote.
        setQuote(data.result === 'draw' ? (selectedBot.quotes.draw || 'Ничья!') : (data.result === myColorWord ? selectedBot.quotes.lose : selectedBot.quotes.win))
      }
    }
  )
  const cancelPendingBotMove = localBotEngine.cancelBotMove

  // Start a new game against selected bot (local engine)
  const handleChallengeBot = useCallback((bot) => {
    botOutcomeRecordedRef.current = false
    // Resolve the player's color locally first - setMyColor is async, and the
    // first-move scheduling below must use this computed value, not stale state.
    const resolvedColor = selectedColor === 'random'
      ? (Math.random() > 0.5 ? 'w' : 'b')
      : (selectedColor === 'white' ? 'w' : 'b')

    setSelectedBot(bot)
    setGameState(null)
    setWhiteTime(selectedTimeControl.initial)
    setBlackTime(selectedTimeControl.initial)
    setClockRunning(false)
    myColorRef.current = resolvedColor
    setMyColor(resolvedColor)
    setGameOver(false)
    setResult(null)
    setThinking(false)
    setBotMove(null)
    setQuote('')

    // Reset game state for local engine
    const initialFen = normalizeFen(selectedTimeControl.startFen)
    localBotEngine.resetGame(initialFen)
    setGameState(initialFen)

    // Schedule first bot move if bot plays white (player has black) - 150ms delay
    if (bot && resolvedColor === 'b') {
      setThinking(true)
      localBotEngine.makeBotMoveLocal(bot)
    }

  }, [selectedColor, selectedTimeControl, localBotEngine])

  // Handle local bot game events - game end is handled in the engine callback
  // This effect just updates quote on game start
  useEffect(() => {
    if (!selectedBot) return
    if (selectedBot.quotes?.start) {
      setQuote(selectedBot.quotes.start)
    }
  }, [selectedBot])

  const handleBoardMove = useCallback((move, fen, clockTimes) => {
    if (!gameState || gameOver || thinking) return
    // Sync the player's move into the authoritative engine game FIRST,
    // otherwise the bot calculates from a stale position.
    const newFen = localBotEngine.applyPlayerMove(move)
    if (newFen) {
      setGameState(newFen)
      if (clockTimes) {
        setWhiteTime(clockTimes.whiteTime)
        setBlackTime(clockTimes.blackTime)
      }
      setBotMove({ from: move.from, to: move.to })
      const updatedGame = new Chess(newFen)
      if (updatedGame.isGameOver()) {
        const finalResult = updatedGame.isCheckmate() ? (updatedGame.turn() === 'w' ? 'b' : 'w') : '1/2-1/2'
        recordBotOutcome(finalResult)
        setGameOver(true)
        setResult(finalResult === 'w' ? 'white' : finalResult === 'b' ? 'black' : 'draw')
        setThinking(false)
        setClockRunning(false)
        return
      }
      setThinking(true)
      setClockRunning(false)
      localBotEngine.makeBotMoveLocal(selectedBot)
    }
  }, [gameState, gameOver, thinking, selectedBot, localBotEngine, recordBotOutcome])

  const handleTimeChange = useCallback((times) => {
    setWhiteTime(times.whiteTime)
    setBlackTime(times.blackTime)
  }, [])

  const handleClockRunningChange = useCallback((running) => {
    setClockRunning(running)
  }, [])

  const handleGameEnd = useCallback((data) => {
    setGameOver(true)
    const rawResult = typeof data === 'string' ? data : data.result
    recordBotOutcome(rawResult)
    const normalized = rawResult === 'w' ? 'white' : rawResult === 'b' ? 'black' : rawResult === '1/2-1/2' ? 'draw' : rawResult
    setResult(normalized)
    setClockRunning(false)
  }, [recordBotOutcome])

  const handleNewGame = useCallback(() => {
    if (selectedBot) {
      handleChallengeBot(selectedBot)
    }
  }, [selectedBot, handleChallengeBot])

  const handleSwitchColor = useCallback(() => {
    if (selectedBot) {
      botOutcomeRecordedRef.current = false
      // selectedColor uses 'white'/'black'/'random' - pass the full word, not 'w'/'b'
      const newColor = myColor === 'w' ? 'black' : 'white'
      setSelectedColor(newColor)
      const nextColor = myColor === 'w' ? 'b' : 'w'
      myColorRef.current = nextColor
      setMyColor(nextColor)
      setGameState(null)
      setWhiteTime(selectedTimeControl.initial)
      setBlackTime(selectedTimeControl.initial)
      setClockRunning(false)
      setGameOver(false)
      setResult(null)
      setThinking(false)
      setBotMove(null)
      const initialFen = normalizeFen(selectedTimeControl.startFen)
      localBotEngine.resetGame(initialFen)
      setGameState(initialFen)
      if (newColor === 'black') {
        setThinking(true)
        localBotEngine.makeBotMoveLocal(selectedBot)
      }
    }
  }, [selectedBot, myColor, selectedTimeControl, localBotEngine])

  const handleResign = useCallback(() => {
    if (!selectedBot || gameOver) return
    cancelPendingBotMove()
    recordBotOutcome(myColor === 'w' ? 'b' : 'w')
    setGameOver(true)
    setResult(myColor === 'w' ? 'black' : 'white')
    setClockRunning(false)
  }, [selectedBot, gameOver, myColor, recordBotOutcome, cancelPendingBotMove])

  const handleDismissNotification = useCallback((id) => {
    setNotifications(prev => prev.filter(n => n.id !== id))
  }, [])

  useEffect(() => {
    notifications.forEach(n => {
      if (n.type !== 'rematch') {
        setTimeout(() => handleDismissNotification(n.id), 5000)
      }
    })
  }, [notifications, handleDismissNotification])

  // Accordion Categories - build from BOTS data (excluding celebrities)
  const CATEGORIES = useMemo(() => [
    {
      id: 'beginner',
      title: 'Новички · 100–550',
      emoji: '🐣',
      minElo: 100,
      maxElo: 550,
      color: 'from-green-500 to-emerald-500',
      bots: BOTS.filter(b => b.rating >= 100 && b.rating <= 550 && !b.isCelebrity && !b.isStockfish),
    },
    {
      id: 'novice',
      title: 'Любители · 600–1000',
      emoji: '🌱',
      minElo: 600,
      maxElo: 1000,
      color: 'from-blue-500 to-cyan-500',
      bots: BOTS.filter(b => b.rating >= 600 && b.rating <= 1000 && !b.isCelebrity && !b.isStockfish),
    },
    {
      id: 'intermediate',
      title: 'Продвинутые · 1100–1500',
      emoji: '📈',
      minElo: 1100,
      maxElo: 1500,
      color: 'from-yellow-500 to-orange-500',
      bots: BOTS.filter(b => b.rating >= 1100 && b.rating <= 1500 && !b.isCelebrity && !b.isStockfish),
    },
    {
      id: 'advanced',
      title: 'Продвинутый (1600–2000)',
      emoji: '⚔️',
      minElo: 1600,
      maxElo: 2000,
      color: 'from-orange-500 to-red-500',
      bots: BOTS.filter(b => b.rating >= 1600 && b.rating <= 2000 && !b.isCelebrity && !b.isStockfish),
    },
    {
      id: 'master',
      title: 'Мастер/GM (2100–2882)',
      emoji: '👑',
      minElo: 2100,
      maxElo: 2882,
      color: 'from-purple-500 to-pink-500',
      bots: BOTS.filter(b => b.rating >= 2100 && b.rating <= 2882 && !b.isCelebrity && !b.isStockfish && b.id !== 'bot12'),
    },
    {
      id: 'adaptive',
      title: 'Движок Stockfish · 1–20',
      emoji: '🤖',
      minElo: 200,
      maxElo: 4000,
      color: 'from-komaru-accent to-blue-600',
      bots: STOCKFISH_LEVELS.map(sf => getStockfishBot(sf.level)),
    },
  ], [])

  // Celebrity bots (grandmasters + famous players)
  const CELEBRITY_BOTS = useMemo(() => BOTS.filter(b => b.isCelebrity), [])

  // Grandmaster bots (the 5 main GMs with crowns)
  const GRANDMASTER_BOTS = useMemo(() => CELEBRITY_BOTS.filter(b => b.rating >= 2700), [])

  // Time Control Grid - Lichess style
  const TimeControlGrid = () => {
    const timeControls = [
      { initial: 0, increment: 0, label: 'Без времени', short: '∞' },
      { initial: 60, increment: 0, label: '1+0', short: '1+0' },
      { initial: 180, increment: 0, label: '3+0', short: '3+0' },
      { initial: 180, increment: 2, label: '3+2', short: '3+2' },
      { initial: 300, increment: 0, label: '5+0', short: '5+0' },
      { initial: 600, increment: 0, label: '10+0', short: '10+0' },
      { initial: 900, increment: 10, label: '15+10', short: '15+10' },
      { initial: 1200, increment: 20, label: '20+20', short: '20+20' },
    ]
    // GameClock's TIME_CONTROLS only define 5 presets; synthesize any missing
    // one so every grid button is actually selectable.
    const findOrBuildTC = (tc) =>
      TIME_CONTROLS.find(t => t.initial === tc.initial && t.increment === tc.increment) ||
      { id: `grid-${tc.initial}-${tc.increment}`, label: tc.label, initial: tc.initial, increment: tc.increment }

    return (
      <div className="card p-4">
        <div className="flex items-center justify-between mb-3">
          <h4 className="font-semibold text-komaru-text flex items-center gap-2">
            <Clock className="w-5 h-5 text-komaru-accent" />
            Контроль времени
          </h4>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {timeControls.map(tc => {
            const tcFull = findOrBuildTC(tc)
            const isSelected = selectedTimeControl.initial === tc.initial && selectedTimeControl.increment === tc.increment
            return (
              <button
                key={`${tc.initial}-${tc.increment}`}
                onClick={() => setSelectedTimeControl(tcFull)}
                disabled={gameState}
                className={`min-h-14 whitespace-nowrap px-5 py-4 text-base font-medium rounded-lg transition-colors duration-200 border-2 ${
                  isSelected
                    ? 'bg-komaru-accent text-white border-komaru-accent shadow-lg shadow-komaru-accent/25'
                    : 'bg-komaru-bg text-komaru-text border-komaru-border hover:border-komaru-accent/50 hover:bg-komaru-accent/5'
                }`}
              >
                {tc.short}
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  // Color Selector
  const ColorSelector = () => (
    <div className="card p-4">
      <h4 className="font-semibold text-komaru-text flex items-center gap-2 mb-3">
        <Palette className="w-5 h-5 text-komaru-accent" />
        Цвет фигур
      </h4>
      <div className="flex gap-2">
        {[
          { value: 'white', label: 'Белые', icon: '⬜' },
          { value: 'random', label: 'Случайно', icon: '🎲' },
          { value: 'black', label: 'Чёрные', icon: '⬛' },
        ].map(c => (
          <button
            key={c.value}
            onClick={() => setSelectedColor(c.value)}
            className={`flex-1 flex flex-col items-center gap-1.5 px-3 py-3 rounded-lg border-2 transition-all duration-200 ${
              selectedColor === c.value
                ? 'bg-komaru-accent text-white border-komaru-accent shadow-lg shadow-komaru-accent/25'
                : 'bg-komaru-bg text-komaru-text border-komaru-border hover:border-komaru-accent/50 hover:bg-komaru-accent/5'
            }`}
          >
            <span className="text-2xl">{c.icon}</span>
            <span className="font-medium text-sm">{c.label}</span>
          </button>
        ))}
      </div>
    </div>
  )

  // Stockfish Level Selector
  const StockfishLevelSelector = () => (
    <div className="card p-4">
      <h4 className="font-semibold text-komaru-text flex items-center gap-2 mb-3">
        <Bot className="w-5 h-5 text-komaru-accent" />
        Движок Stockfish
      </h4>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-komaru-textMuted">Уровень {selectedStockfishLevel}</span>
          <span className="rounded-lg bg-komaru-accent/10 px-3 py-1 font-bold text-komaru-accent">{STOCKFISH_LEVELS[selectedStockfishLevel - 1].elo} Эло</span>
        </div>
        <input
          type="range"
          min="1"
          max="20"
          step="1"
          value={selectedStockfishLevel}
          aria-label="Уровень движка Stockfish"
          onChange={(event) => {
            const level = Number(event.target.value)
            setSelectedStockfishLevel(level)
            handleSelectBot(getStockfishBot(level))
          }}
          className="w-full accent-komaru-accent"
        />
        <div className="flex justify-between text-xs text-komaru-textMuted"><span>1 · 200</span><span>20 · 4000</span></div>
      </div>
    </div>
  )

  // Right Sidebar - Sticky Panel with Selected Bot Details & Launch Controls
  const RightSidebar = useMemo(() => {
    if (!selectedBot || gameState || gameOver) return null

    const ratingInfo = getRatingInfo(selectedBot.rating)
    const isCelebrity = selectedBot.isCelebrity || selectedBot.isStockfish
    const isGrandmaster = GRANDMASTER_BOTS.some(gm => gm.id === selectedBot.id)

    return (
      <aside className="relative w-full space-y-4 lg:sticky lg:overflow-y-auto lg:overscroll-contain" style={{ top: '80px', maxHeight: 'calc(100vh - 96px)' }}>
          {/* Selected Bot Profile Card */}
          <div className="card relative overflow-hidden border-2 border-komaru-accent/50 bg-gradient-to-r from-komaru-bg to-komaru-sbg">
            <div className="absolute left-0 top-0 bottom-0 w-1 bg-komaru-accent" />
            <button onClick={() => { setSelectedBot(null); setQuote('') }} className="absolute right-3 top-3 z-20 rounded-md p-2 text-2xl leading-none transition-opacity hover:opacity-70" style={{ color: '#ffffff' }} aria-label="Закрыть настройки бота">×</button>

            <div className="p-4 md:p-6 flex flex-col items-center text-center gap-4">
              {/* Large Avatar in Blue Frame */}
              <div className="relative flex-shrink-0 w-full">
                <div className="w-28 h-28 md:w-32 md:h-32 mx-auto rounded-2xl border-4 border-komaru-accent bg-gradient-to-br from-komaru-accent/10 to-komaru-accentDark/10 overflow-hidden flex items-center justify-center">
                  <BotAvatar avatar={selectedBot.avatar} />
                  {isGrandmaster && <Crown className="absolute bottom-1 right-1 z-10 h-8 w-8 text-komaru-accent drop-shadow-lg" />}
                  {isCelebrity && selectedBot.title && (
                    <div className="absolute bottom-1 right-1 bg-komaru-accent text-white text-xs font-bold px-1.5 py-0.5 rounded">
                      {selectedBot.title}
                    </div>
                  )}
                </div>
              </div>

              {/* Bot Info */}
              <div className="flex-1 min-w-0 w-full">
                <div className="flex flex-col items-center gap-2">
                  <h2 className="text-2xl md:text-3xl font-bold text-komaru-text truncate w-full text-center">{selectedBot.name}</h2>
                  <span className={`text-xl md:text-2xl font-bold ${ratingInfo.color} bg-gradient-to-r ${ratingInfo.color.replace('text-', 'from-').replace('400', '500')} to-transparent bg-clip-text`}>
                    {selectedBot.rating}
                  </span>
                  {isCelebrity && (
                    <span className="flex items-center gap-1 text-sm text-komaru-accent bg-komaru-accent/10 px-3 py-1 rounded-full border border-komaru-accent/20">
                      <Crown className="w-4 h-4" />
                      {isGrandmaster ? 'Гроссмейстер' : 'Знаменитость'}
                    </span>
                  )}
                </div>
                <p className="text-komaru-textMuted mt-2 md:mt-1 max-w-2xl text-center">{selectedBot.blurb}</p>
              </div>

              {/* Live Quote Bubble */}
              {quote && (
                <div className="relative bg-komaru-accent/10 border border-komaru-accent/30 rounded-xl p-4 max-w-md md:max-w-lg shadow-lg w-full">
                  <div className="absolute -top-2 left-4 w-4 h-4 bg-komaru-accent/10 border-l border-t border-komaru-accent/30 rotate-45" />
                  <p className="text-komaru-text italic text-base md:text-lg leading-relaxed text-center">"{quote}"</p>
                  <div className="absolute bottom-2 right-2 flex items-center gap-1 text-xs text-komaru-accent/70">
                    <Zap className="w-3 h-3 animate-pulse" />
                    <span>LIVE</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Launch Controls Panel */}
          <div className="card p-4 md:p-6 bg-gradient-to-r from-komaru-bg to-komaru-sbg border-2 border-komaru-accent/50 space-y-4">
            {TimeControlGrid()}
            {ColorSelector()}
            <div className="flex flex-col gap-3">
              {selectedBot?.isStockfish && StockfishLevelSelector()}
              <button
                onClick={() => handleChallengeBot(selectedBot)}
                disabled={!selectedBot || !!gameState}
                className="w-full py-4 md:py-5 bg-komaru-accent hover:bg-komaru-accentDark text-white font-bold text-lg md:text-xl rounded-xl transition-all duration-200 hover:scale-[1.02] active:scale-[0.98] shadow-lg shadow-komaru-accent/30 flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
              >
                <Play className="w-6 h-6" />
                <span>ИГРАТЬ</span>
                <Zap className="w-6 h-6" />
              </button>
            </div>
          </div>
      </aside>
    )
  }, [selectedBot, quote, getRatingInfo, handleChallengeBot, selectedTimeControl, selectedColor, selectedStockfishLevel, gameState, gameOver, handleSelectBot, localBotEngine])

  // Main Bot Selection View (Left Column)
  const BotSelectionView = useMemo(() => {
    if (gameState || gameOver) return null

    return (
      <div className="w-full min-w-0 space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-komaru-text flex items-center gap-3">
              <Bot className="w-7 h-7 text-komaru-accent" />
              Игра против ботов
            </h1>
            <p className="text-komaru-textMuted mt-1">Выберите соперника: мастера, стримеры и 20 уровней движка</p>
          </div>
          <div className="hidden sm:flex items-center gap-2 px-4 py-2 bg-komaru-bg border border-komaru-border rounded-lg">
            <Shield className="w-4 h-4 text-komaru-accent" />
            <span className="text-sm font-medium text-komaru-text">Нерейтинговые • Без изменений Эло</span>
          </div>
        </div>

        {/* Grandmaster Showcase Section */}
        <div className="card overflow-hidden">
          <div className="p-4 border-b border-komaru-border">
            <h3 className="text-lg font-semibold text-komaru-text flex items-center gap-2">
              <Crown className="w-5 h-5 text-yellow-400" />
              Гроссмейстеры и Легенды
            </h3>
            <p className="text-sm text-komaru-textMuted mt-1">Мировые чемпионы и элитные гроссмейстеры с уникальными стилями</p>
          </div>
          <div className="p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {GRANDMASTER_BOTS.map(bot => (
                <GrandmasterBadge key={bot.id} bot={bot} isSelected={selectedBot?.id === bot.id} onSelect={handleSelectBot} getRatingInfo={getRatingInfo} />
              ))}
            </div>
          </div>
        </div>

        {/* Other Celebrities Section */}
        {(CELEBRITY_BOTS.length > GRANDMASTER_BOTS.length) && (
          <div className="card overflow-hidden">
            <div className="p-4 border-b border-komaru-border">
              <h3 className="text-lg font-semibold text-komaru-text flex items-center gap-2">
                <Star className="w-5 h-5 text-komaru-accent" />
                Знаменитости и Стримеры
              </h3>
              <p className="text-sm text-komaru-textMuted mt-1">Популярные шахматисты и контент-креаторы</p>
            </div>
            <div className="p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {CELEBRITY_BOTS.filter(bot => !GRANDMASTER_BOTS.some(gm => gm.id === bot.id)).map(bot => (
                  <BotCard
                    key={bot.id}
                    bot={bot}
                    isSelected={selectedBot?.id === bot.id}
                    onSelect={handleSelectBot}
                    getRatingInfo={getRatingInfo}
                    isGrandmaster={false}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Accordion Categories */}
        <div className="space-y-3">
          {CATEGORIES.map(category => (
            <CategoryAccordion key={category.id} category={category} isExpanded={expandedCategories.includes(category.id)} onToggle={toggleCategory} selectedBotId={selectedBot?.id} onSelect={handleSelectBot} getRatingInfo={getRatingInfo} />
          ))}
        </div>

        <section className="card space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-semibold text-komaru-text">Эксклюзивные боты за задачи</h3>
              <p className="text-sm text-komaru-textMuted">Каждые 3 уникально решённые задачи открывают следующего соперника.</p>
            </div>
            <span className="rounded-full bg-komaru-accent/10 px-3 py-1 text-sm font-semibold text-komaru-accent">{unlockedExclusiveCount}/{EXCLUSIVE_BOTS.length}</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {EXCLUSIVE_BOTS.map(bot => {
              const unlocked = bot.unlockAt <= puzzlesSolved
              const remaining = Math.max(0, bot.unlockAt - puzzlesSolved)
              const progress = unlocked ? 3 : remaining <= 3 ? 3 - remaining : 0
              return (
                <button key={bot.id} disabled={!unlocked} onClick={() => handleSelectBot(bot)} className={`bot-select-card relative rounded-xl border p-4 text-left transition-colors ${unlocked ? 'border-komaru-accent/50 bg-komaru-bg hover:border-komaru-accent' : 'cursor-not-allowed border-komaru-border bg-komaru-bg/60'}`}>
                  <div className="flex items-center gap-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-komaru-accent/30"><BotAvatar avatar={null} /></div>
                    <div className="min-w-0 flex-1">
                      <h4 className="truncate font-semibold text-komaru-text">{bot.name}</h4>
                      <p className="text-xs text-komaru-textMuted">{bot.rating} Эло</p>
                    </div>
                    {!unlocked && <Lock className="h-5 w-5 shrink-0 text-komaru-textMuted" />}
                    {unlocked && <span className="rounded-full bg-komaru-accent/10 px-2 py-1 text-xs text-komaru-accent">Открыт</span>}
                  </div>
                  {!unlocked && <div className="mt-3">
                    <p className="text-xs text-komaru-textMuted">{remaining > 3 ? `Нужно решить ещё ${remaining} задач` : `Решено ${progress}/3 задач до открытия`}</p>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-komaru-border"><div className="h-full bg-komaru-accent transition-[width]" style={{ width: `${progress * 100 / 3}%` }} /></div>
                  </div>}
                </button>
              )
            })}
          </div>
        </section>

        {/* Empty State */}
        {!selectedBot && !gameState && !gameOver && (
          <div className="card flex flex-col items-center justify-center py-16">
            <div className="w-20 h-20 rounded-full bg-komaru-bg border border-komaru-border flex items-center justify-center mb-6">
              <Bot className="w-10 h-10 text-komaru-accent" />
            </div>
            <h3 className="text-xl font-bold text-komaru-text mb-2">Выбери бота для игры</h3>
            <p className="text-komaru-textMuted text-center max-w-md mb-6">
              Каждый бот имеет уникальный стиль и личность. Нажми на любого, чтобы увидеть его профиль и начать игру!
            </p>
            <p className="text-xs text-komaru-textDim text-center">
              {socket ? 'Подключено к серверу' : 'Подключение...'}
            </p>
          </div>
        )}
      </div>
    )
  }, [gameState, gameOver, selectedBot, socket, handleSelectBot, getRatingInfo, toggleCategory, expandedCategories, CATEGORIES, GRANDMASTER_BOTS, CELEBRITY_BOTS, puzzlesSolved, unlockedExclusiveCount])

  const activeGame = useMemo(() => {
    if (!gameState) return null
    const game = new Chess(normalizeFen(selectedTimeControl.startFen))
    for (const move of localBotEngine.game.history({ verbose: true })) {
      game.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) })
    }
    return game.fen() === gameState ? game : new Chess(gameState)
  }, [gameState, selectedTimeControl.startFen])

  // Active Game View (Full Width during game)
  const ActiveGameView = useMemo(() => {
    if (!gameState && !gameOver) return null
    if (!selectedBot) return null

    const ratingInfo = getRatingInfo(selectedBot.rating)

    return (
      <div className="w-full min-w-0 flex flex-col gap-6">
        {/* Bot Info Bar */}
        <div className="card p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-l-4 border-komaru-accent">
          <div className="flex items-center gap-4">
            <div className="relative w-14 h-14 rounded-full bg-gradient-to-br from-komaru-accent/20 to-komaru-accentDark/20 border-2 border-komaru-accent/30 flex items-center justify-center overflow-hidden">
              <BotAvatar avatar={selectedBot.avatar} size={56} isCelebrity={selectedBot.isCelebrity} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-lg font-bold text-komaru-text">{selectedBot.name}</h3>
                <span className={`text-lg font-bold ${ratingInfo.color}`}>{selectedBot.rating}</span>
                <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${ratingInfo.bg} ${ratingInfo.border} ${ratingInfo.color}`}>
                  {ratingInfo.label}
                </span>
                {thinking && (
                  <span className="flex items-center gap-1 text-sm text-komaru-accent animate-pulse">
                    <Bot className="w-4 h-4" />
                    Думает...
                  </span>
                )}
              </div>
              <p className="text-sm text-komaru-textMuted mt-1">{selectedBot.blurb}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={handleSwitchColor}
              disabled={gameOver || thinking}
              className="btn-outline text-sm"
            >
              <RefreshCw className="w-4 h-4 mr-1" />
              Сменить цвет
            </button>
            <button
              onClick={handleResign}
              disabled={gameOver}
              className="btn-danger text-sm"
            >
              <X className="w-4 h-4 mr-1" />
              Сдаться
            </button>
          </div>
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-6 xl:items-start">
          <ChessBoard
            game={activeGame}
            onMove={handleBoardMove}
            onGameEnd={handleGameEnd}
            timeControl={selectedTimeControl}
            whiteTime={whiteTime}
            blackTime={blackTime}
            onTimeChange={handleTimeChange}
            clockRunning={clockRunning && !thinking}
            onClockRunningChange={handleClockRunningChange}
            orientation={myColor === 'w' ? 'white' : 'black'}
            flipped={myColor === 'b'}
            isOpponentTurn={thinking || (!!activeGame && activeGame.turn() !== myColor)}
            gameDisabled={gameOver}
            showTimerSidebar={true}
            showCoords={true}
          />
        </div>
        <div className="card p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-center gap-4 flex-wrap">
            {gameOver ? (
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                  result === 'draw' ? 'bg-yellow-500/20' : (result === (myColor === 'w' ? 'white' : 'black')) ? 'bg-green-500/20' : 'bg-red-500/20'
                }`}>
                  {result === 'draw' ? (
                    <Star className="w-5 h-5 text-yellow-400" />
                  ) : (result === (myColor === 'w' ? 'white' : 'black')) ? (
                    <Zap className="w-5 h-5 text-green-400" />
                  ) : (
                    <X className="w-5 h-5 text-red-400" />
                  )}
                </div>
                <div>
                  <p className="font-bold text-komaru-text">
                    {result === 'draw' ? 'Ничья!' : (result === (myColor === 'w' ? 'white' : 'black')) ? 'Победа!' : 'Поражение'}
                  </p>
                  <p className="text-sm text-komaru-textMuted">
                    vs {selectedBot.name} ({selectedBot.rating})
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                  clockRunning && myColor === (gameState ? new Chess(gameState).turn() : 'w') && !thinking ? 'bg-komaru-accent/20' : 'bg-komaru-bg'
                }`}>
                  {clockRunning && myColor === (gameState ? new Chess(gameState).turn() : 'w') && !thinking ? (
                    <Zap className="w-5 h-5 text-komaru-accent animate-pulse" />
                  ) : thinking ? (
                    <Bot className="w-5 h-5 text-komaru-accent animate-pulse" />
                  ) : (
                    <Zap className="w-5 h-5 text-komaru-textMuted" />
                  )}
                </div>
                <div>
                  <p className="font-medium text-komaru-text">
                    {thinking ? 'Бот думает...' : myColor === (gameState ? new Chess(gameState).turn() : 'w') ? 'Ваш ход' : 'Ход бота'}
                  </p>
                  <p className="text-sm text-komaru-textMuted">
                    {selectedTimeControl.label} • {selectedTimeControl.increment > 0 ? `+${selectedTimeControl.increment}с` : 'Без добавки'}
                  </p>
                </div>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button onClick={handleNewGame} className="btn-primary flex items-center gap-2">
              <RefreshCw className="w-4 h-4" />
              Новая игра
            </button>
            <button
              onClick={() => { setSelectedBot(null); setGameState(null); setGameOver(false); setQuote(''); }}
              className="btn-outline flex items-center gap-2"
            >
              <Bot className="w-4 h-4" />
              Сменить бота
            </button>
          </div>
        </div>
      </div>
    )
  }, [gameState, gameOver, selectedBot, selectedTimeControl, whiteTime, blackTime, clockRunning, myColor, thinking, botMove, result, getRatingInfo, handleSwitchColor, handleResign, handleNewGame, handleBoardMove, handleTimeChange, handleGameEnd, localBotEngine])

  return (
    <div className="flex h-full w-full max-w-7xl flex-col gap-6 px-4 py-6 mx-auto">
      {gameState || gameOver ? ActiveGameView : (
        <div className="flex min-w-0 flex-col items-stretch gap-6 lg:flex-row">
          <div className={`min-w-0 transition-all duration-300 ${selectedBot ? 'w-full lg:w-2/3' : 'w-full'}`} style={{ transition: 'width .35s cubic-bezier(.22,1,.36,1)' }}>
            {BotSelectionView}
          </div>
          <div className={`min-w-0 transition-all duration-300 ${selectedBot ? 'w-full opacity-100 lg:w-1/3' : 'pointer-events-none hidden opacity-0 lg:block lg:w-0'}`} style={{ transition: 'width .35s cubic-bezier(.22,1,.36,1), opacity .2s ease' }}>
            {RightSidebar}
          </div>
        </div>
      )}

      {/* Notifications */}
      {notifications.length > 0 && (
        <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2 md:static md:flex-row md:items-end md:justify-end md:relative">
          {notifications.map(notif => (
            <div
              key={notif.id}
              className={`animate-in slide-in-from-right duration-300 flex items-center gap-3 px-4 py-3 rounded-xl shadow-xl min-w-[280px] max-w-md ${
                notif.type === 'error' ? 'bg-red-500/20 border border-red-500/30' : 'bg-komaru-card border border-komaru-border'
              }`}
            >
              <span className="flex-1 text-sm text-komaru-text">{notif.message}</span>
              <button onClick={() => handleDismissNotification(notif.id)} className="btn-ghost p-1.5">
                <X className="w-4 h-4 text-komaru-textMuted" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}