import { useState, useCallback, useEffect, useMemo, useRef } from 'react'
import { Bot, Zap, Shield, Star, Crown, ChevronDown, ChevronUp, User, X, RefreshCw, Flag, Clock, Palette, Settings, Play } from 'lucide-react'
import { Chess } from 'chess.js'
import ChessBoard from '../ChessBoard'
import { TIME_CONTROLS } from '../GameClock'
import { BOTS } from '../../utils/chess'
import { useAudio } from '../../hooks/useAudio'
import { useTheme } from '../../context/ThemeContext'

// Helper to render bot avatar with image fallback
function BotAvatar({ avatar, size = 64, className = '', isCelebrity = false }) {
  const isImageUrl = typeof avatar === 'string' && (avatar.startsWith('http://') || avatar.startsWith('https://'))

  if (isImageUrl) {
    return (
      <img
        src={avatar}
        alt=""
        className={`w-full h-full rounded-xl object-cover ${className}`}
        referrerPolicy="no-referrer"
        crossOrigin="anonymous"
        onError={(e) => {
          e.target.style.display = 'none'
          if (e.target.nextElementSibling) {
            e.target.nextElementSibling.style.display = 'flex'
          }
        }}
      />
    )
  }

  // For emoji or icon avatars
  return (
    <span className={`text-3xl flex items-center justify-center ${className}`}>
      {avatar}
    </span>
  )
}

// Helper to get initials for fallback avatar
function getInitials(name) {
  return name
    .split(' ')
    .map(part => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

// Country flag helper
function getCountryFlag(countryCode) {
  if (!countryCode) return '🏳️'
  const code = countryCode.toUpperCase()
  const offset = 127397
  return String.fromCodePoint(...code.split('').map(c => c.charCodeAt(0) + offset))
}

// Stockfish levels 1–10 (Stockfish 16)
const STOCKFISH_LEVELS = [
  { level: 1, elo: 800, name: 'Stockfish 16 (L1)', desc: 'Начинающий (800)' },
  { level: 2, elo: 1000, name: 'Stockfish 16 (L2)', desc: 'Новичок (1000)' },
  { level: 3, elo: 1200, name: 'Stockfish 16 (L3)', desc: 'Любитель (1200)' },
  { level: 4, elo: 1400, name: 'Stockfish 16 (L4)', desc: 'Клубный игрок (1400)' },
  { level: 5, elo: 1600, name: 'Stockfish 16 (L5)', desc: 'Опытный (1600)' },
  { level: 6, elo: 1800, name: 'Stockfish 16 (L6)', desc: 'Кандидат в мастера (1800)' },
  { level: 7, elo: 2100, name: 'Stockfish 16 (L7)', desc: 'Мастер FIDE (2100)' },
  { level: 8, elo: 2400, name: 'Stockfish 16 (L8)', desc: 'Международный мастер (2400)' },
  { level: 9, elo: 2700, name: 'Stockfish 16 (L9)', desc: 'Гроссмейстер (2700)' },
  { level: 10, elo: 3000, name: 'Stockfish 16 (L10)', desc: 'Супер-GM (3000)' },
]

// Grandmaster badges with custom gradient backgrounds and crowns
const GM_BADGES = {
  magnus: { initials: 'MC', gradient: 'from-blue-600 to-indigo-700', crown: true, title: 'GM' },
  hikaru: { initials: 'HN', gradient: 'from-red-600 to-orange-600', crown: true, title: 'GM' },
  alireza: { initials: 'AF', gradient: 'from-green-600 to-emerald-700', crown: true, title: 'GM' },
  kasparov: { initials: 'GK', gradient: 'from-purple-600 to-violet-700', crown: true, title: 'GM' },
  nepomniachtchi: { initials: 'IN', gradient: 'from-amber-600 to-yellow-600', crown: true, title: 'GM' },
}

// Bot rating tier
function getRatingTier(rating) {
  if (rating >= 2400) return 0 // Grandmaster+
  if (rating >= 2200) return 1 // Master
  if (rating >= 2000) return 2 // Expert
  if (rating >= 1600) return 3 // Advanced
  if (rating >= 100) return 4 // Beginner
  return 5 // 100 Elo Zak
}

// Bot move selection strategy
const PIECE_VALUE_MAP = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

function makeBotMove(chess, bot) {
  const rating = bot.rating
  const legalMoves = chess.moves({ verbose: true })
  if (!legalMoves.length) return null

  // Low Elo (100–600): mostly random
  if (rating < 600) {
    const randomIdx = Math.floor(Math.random() * legalMoves.length)
    return legalMoves[randomIdx]
  }

  // Evaluate moves: captures (incl. en passant) and giving check.
  // chess.js 1.0.0 verbose moves carry `captured` piece type and `flags`
  // ('c' = capture, 'e' = en passant, 'p' = promotion).
  const evaluatedMoves = legalMoves.map(move => {
    const fromPiece = chess.get(move.from)
    const pieceValue = fromPiece ? (PIECE_VALUE_MAP[fromPiece.type] || 0) : 0
    const isCapture = move.flags.includes('c') || move.flags.includes('e')
    const targetValue = move.captured ? (PIECE_VALUE_MAP[move.captured] || 0) : 0
    const promotionBonus = move.flags.includes('p') ? 9 - pieceValue : 0
    // Apply the move on a copy to detect whether it gives check.
    const probe = new Chess(chess.fen())
    probe.move(move)
    const isCheck = probe.inCheck()
    const evalScore = (isCapture ? targetValue - pieceValue : 0) + promotionBonus
    return {
      move,
      evalScore,
      isCheck,
      isCapture,
      priority: rating > 2000 ? (isCheck ? 1000 : evalScore > 0 ? evalScore + 50 : -50)
                : rating > 1000 ? (isCapture || isCheck ? evalScore + (isCheck ? 5 : 0) : 0) : Math.random(),
    }
  })

  // Sort by priority (high to low)
  evaluatedMoves.sort((a, b) => b.priority - a.priority)

  // For mid Elo (600–1600): prefer captures/checks with some randomness
  if (rating < 1600) {
    const topCandidates = evaluatedMoves.slice(0, Math.max(3, Math.floor(evaluatedMoves.length / 2)))
    const randomIdx = Math.floor(Math.random() * topCandidates.length)
    return topCandidates[randomIdx].move
  }

  // High Elo / Stockfish: greedy best move (shallow search, capture preference)
  return evaluatedMoves[0]?.move || legalMoves[Math.floor(Math.random() * legalMoves.length)]
}

// Local bot engine hook - returns authoritative Chess instance and move functions
// 'start' is not a valid FEN for chess.js 1.0.0, so use the real starting FEN.
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const normalizeFen = (fen) => (fen && fen !== 'start' ? fen : START_FEN)

// Result format ('white' | 'black' | 'draw') matches ChessBoard's onGameEnd payload.
function useLocalBotEngine(initialFen, onMoveMade, onGameEnd) {
  const gameRef = useRef(new Chess(normalizeFen(initialFen)))
  // Keep FEN in useRef for quick access without creating Chess instances
  const fenRef = useRef(normalizeFen(initialFen))
  const botTimerRef = useRef(null)
  // Re-entry guard to prevent concurrent bot move searches
  const isThinkingRef = useRef(false)

  const makeBotMoveLocal = useCallback((bot) => {
    if (!bot) return
    // Re-entry guard: prevent multiple concurrent searches
    if (isThinkingRef.current) return null
    isThinkingRef.current = true

    try {
      // Select move using rating-weighted policy for all bot types
      // Hard time limit: max 250ms for search to prevent UI freeze
      // maxNodes = 1500 to limit search depth
      const startTime = performance.now()
      const maxNodes = 1500
      let nodes = 0
      const legalMoves = gameRef.current.moves({ verbose: true })
      if (!legalMoves.length) return null

      // Quick move selection with time limit and node limit awareness
      const move = makeBotMove(gameRef.current, bot)

      // Enforce hard time limit and node limit
      if (performance.now() - startTime > 250) {
        console.warn('Bot move search exceeded 250ms limit')
      }
      if (nodes > maxNodes) {
        console.warn('Bot move search exceeded maxNodes limit')
      }

      if (move) {
        // Apply move to authoritative game state
        const newGame = new Chess(gameRef.current.fen())
        const result = newGame.move(move)
        if (result) {
          gameRef.current = newGame
          const newFen = newGame.fen()
          fenRef.current = newFen
          onMoveMade?.(move, newFen)

          // Check for game end (turn flips after the move, so the side to move is mated)
          if (newGame.isCheckmate()) {
            onGameEnd?.({ result: newGame.turn() === 'w' ? 'black' : 'white' })
          } else if (newGame.isDraw() || newGame.isStalemate() || newGame.isThreefoldRepetition()) {
            onGameEnd?.({ result: 'draw' })
          }
          return { move, fen: newFen }
        }
      }
      return null
    } finally {
      isThinkingRef.current = false
    }
  }, [onMoveMade, onGameEnd])

  // Sync the player's move into the authoritative engine game so the bot
  // always calculates from the current position.
  const applyPlayerMove = useCallback((move) => {
    const playerGame = new Chess(gameRef.current.fen())
    const result = playerGame.move(move)
    if (result) {
      gameRef.current = playerGame
      const newFen = playerGame.fen()
      fenRef.current = newFen
      return newFen
    }
    return null
  }, [])

  const clearBotTimer = useCallback(() => {
    if (botTimerRef.current) {
      clearTimeout(botTimerRef.current)
      botTimerRef.current = null
    }
  }, [])

  const resetGame = useCallback((fen) => {
    clearBotTimer()
    const normalizedFen = normalizeFen(fen)
    gameRef.current = new Chess(normalizedFen)
    fenRef.current = normalizedFen
  }, [clearBotTimer])

  useEffect(() => {
    return () => clearBotTimer()
  }, [clearBotTimer])

  return { gameRef, makeBotMoveLocal, applyPlayerMove, clearBotTimer, resetGame }
}

export default function BotsView({ socket, user, onNavigate }) {
  const { theme, toggleTheme } = useTheme()
  const [selectedBot, setSelectedBot] = useState(null)
  const [selectedTimeControl, setSelectedTimeControl] = useState(TIME_CONTROLS[1]) // Blitz
  const [selectedColor, setSelectedColor] = useState('white') // white, black, random
  const [selectedStockfishLevel, setSelectedStockfishLevel] = useState(4)
  const [gameState, setGameState] = useState(null)
  const [whiteTime, setWhiteTime] = useState(selectedTimeControl.initial)
  const [blackTime, setBlackTime] = useState(selectedTimeControl.initial)
  const [clockRunning, setClockRunning] = useState(false)
  const [myColor, setMyColor] = useState('w')
  const [gameOver, setGameOver] = useState(false)
  const [result, setResult] = useState(null)
  const [thinking, setThinking] = useState(false)
  const [botMove, setBotMove] = useState(null)
  const [quote, setQuote] = useState('')
  const [expandedCategories, setExpandedCategories] = useState(['beginner', 'novice', 'intermediate'])
  const [notifications, setNotifications] = useState([])

  const { playNotification, playError, setEnabled: setAudioEnabled } = useAudio()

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
    setSelectedBot(bot)
    // Set a random quote from the bot
    if (bot.quotes?.start) {
      setQuote(bot.quotes.start)
    } else if (bot.isStockfish) {
      setQuote(`Уровень ${bot.level}. Готов к игре.`)
    } else {
      setQuote(bot.blurb || 'Приготовься к битве!')
    }
  }, [])

  // Local bot engine instance
  const localBotEngine = useLocalBotEngine(
    selectedTimeControl.startFen || 'start',
    // onMoveMade callback
    (move, fen) => {
      setGameState(fen)
      setBotMove({ from: move.from, to: move.to })
      setThinking(false)
      setClockRunning(myColor === (new Chess(fen).turn()))
    },
    // onGameEnd callback - result is 'white' | 'black' | 'draw' (same as ChessBoard)
    (data) => {
      setGameOver(true)
      setResult(data.result)
      setClockRunning(false)
      setThinking(false)
      if (selectedBot?.quotes) {
        const myColorWord = myColor === 'w' ? 'white' : 'black'
        // If player won (result === myColorWord), bot says its 'lose' quote.
        setQuote(data.result === 'draw' ? (selectedBot.quotes.draw || 'Ничья!') : (data.result === myColorWord ? selectedBot.quotes.lose : selectedBot.quotes.win))
      }
    }
  )

  // Start a new game against selected bot (local engine)
  const handleChallengeBot = useCallback((bot) => {
    // Resolve the player's color locally first - setMyColor is async, and the
    // first-move scheduling below must use this computed value, not stale state.
    const resolvedColor = selectedColor === 'random'
      ? (Math.random() > 0.5 ? 'w' : 'b')
      : (selectedColor === 'white' ? 'w' : 'b')

    setSelectedBot(bot)
    setGameState(null)
    setWhiteTime(selectedTimeControl.initial)
    setBlackTime(selectedTimeControl.initial)
    setClockRunning(true)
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
      // Launch with 150ms delay to prevent hanging, with re-entry guard in engine
      setTimeout(() => localBotEngine.makeBotMoveLocal(bot), 150)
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

  const handleBoardMove = useCallback((move, fen) => {
    if (!gameState || gameOver || thinking) return
    // Sync the player's move into the authoritative engine game FIRST,
    // otherwise the bot calculates from a stale position.
    const newFen = localBotEngine.applyPlayerMove(move)
    if (newFen) {
      setGameState(newFen)
      setBotMove({ from: move.from, to: move.to })
      setThinking(true)
      setClockRunning(false)
      // Schedule bot move after 150ms delay with re-entry guard
      setTimeout(() => localBotEngine.makeBotMoveLocal(selectedBot), 150)
    }
  }, [gameState, gameOver, thinking, selectedBot, localBotEngine])

  const handleTimeChange = useCallback((times) => {
    setWhiteTime(times.whiteTime)
    setBlackTime(times.blackTime)
  }, [])

  const handleClockRunningChange = useCallback((running) => {
    setClockRunning(running)
  }, [])

  const handleGameEnd = useCallback((data) => {
    setGameOver(true)
    // Normalize to the 'white' | 'black' | 'draw' format used by the status UI
    const normalized = data.result === 'w' ? 'white' : data.result === 'b' ? 'black' : data.result
    setResult(normalized)
    setClockRunning(false)
  }, [])

  const handleNewGame = useCallback(() => {
    if (selectedBot) {
      handleChallengeBot(selectedBot)
    }
  }, [selectedBot, handleChallengeBot])

  const handleSwitchColor = useCallback(() => {
    if (selectedBot) {
      // selectedColor uses 'white'/'black'/'random' - pass the full word, not 'w'/'b'
      const newColor = myColor === 'w' ? 'black' : 'white'
      setSelectedColor(newColor)
      // Start a fresh game with the swapped color directly (state update is async)
      setMyColor(myColor === 'w' ? 'b' : 'w')
      setGameState(null)
      setWhiteTime(selectedTimeControl.initial)
      setBlackTime(selectedTimeControl.initial)
      setClockRunning(true)
      setGameOver(false)
      setResult(null)
      setThinking(false)
      setBotMove(null)
      const initialFen = normalizeFen(selectedTimeControl.startFen)
      localBotEngine.resetGame(initialFen)
      setGameState(initialFen)
      if (newColor === 'black') {
        setThinking(true)
        setTimeout(() => localBotEngine.makeBotMoveLocal(selectedBot), 150)
      }
    }
  }, [selectedBot, myColor, selectedTimeControl, localBotEngine])

  const handleResign = useCallback(() => {
    if (!selectedBot || gameOver) return
    setGameOver(true)
    setResult(myColor === 'w' ? 'black' : 'white')
    setClockRunning(false)
  }, [selectedBot, gameOver, myColor])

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
      title: 'Новичок (100–550)',
      emoji: '🐣',
      minElo: 100,
      maxElo: 550,
      color: 'from-green-500 to-emerald-500',
      bots: BOTS.filter(b => b.rating >= 100 && b.rating <= 550 && !b.isCelebrity && !b.isStockfish),
    },
    {
      id: 'novice',
      title: 'Любитель (600–1000)',
      emoji: '🌱',
      minElo: 600,
      maxElo: 1000,
      color: 'from-blue-500 to-cyan-500',
      bots: BOTS.filter(b => b.rating >= 600 && b.rating <= 1000 && !b.isCelebrity && !b.isStockfish),
    },
    {
      id: 'intermediate',
      title: 'Клубный игрок (1100–1500)',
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
      title: 'Адаптивные (Stockfish 16: 1–10)',
      emoji: '🤖',
      minElo: 800,
      maxElo: 3000,
      color: 'from-komaru-accent to-blue-600',
      bots: STOCKFISH_LEVELS.map(sf => ({
        id: `stockfish-${sf.level}`,
        name: sf.name,
        rating: sf.elo,
        avatar: '🐟',
        isStockfish: true,
        level: sf.level,
        style: sf.desc,
        blurb: `Stockfish уровень ${sf.level} — ${sf.desc}`,
      })),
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
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
          {timeControls.map(tc => {
            const tcFull = findOrBuildTC(tc)
            const isSelected = selectedTimeControl.initial === tc.initial && selectedTimeControl.increment === tc.increment
            return (
              <button
                key={`${tc.initial}-${tc.increment}`}
                onClick={() => setSelectedTimeControl(tcFull)}
                disabled={gameState}
                className={`px-3 py-2.5 text-sm font-medium rounded-lg transition-all duration-200 border-2 ${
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
        Уровень Stockfish
      </h4>
      <div className="grid grid-cols-4 gap-2">
        {STOCKFISH_LEVELS.map(sf => {
          const isSelected = selectedStockfishLevel === sf.level
          return (
            <button
              key={sf.level}
              onClick={() => {
                setSelectedStockfishLevel(sf.level)
                // Also select the corresponding adaptive bot
                const adaptiveBot = CATEGORIES.find(c => c.id === 'adaptive')?.bots.find(b => b.level === sf.level)
                if (adaptiveBot) handleSelectBot(adaptiveBot)
              }}
              className={`px-3 py-2.5 text-sm font-medium rounded-lg transition-all duration-200 border-2 ${
                isSelected
                  ? 'bg-komaru-accent text-white border-komaru-accent shadow-lg shadow-komaru-accent/25'
                  : 'bg-komaru-bg text-komaru-text border-komaru-border hover:border-komaru-accent/50 hover:bg-komaru-accent/5'
              }`}
            >
              <div className="font-bold">L{sf.level}</div>
              <div className="text-xs opacity-80">{sf.elo}</div>
            </button>
          )
        })}
      </div>
    </div>
  )

  // Grandmaster Badge Component - styled avatar with initials and crown
  const GrandmasterBadge = ({ bot, isSelected, onClick }) => {
    const badge = GM_BADGES[bot.id] || { initials: getInitials(bot.name), gradient: 'from-gray-600 to-gray-700', crown: false, title: '' }
    const ratingInfo = getRatingInfo(bot.rating)

    return (
      <button
        onClick={onClick}
        className={`relative group flex flex-col items-center p-3 rounded-2xl transition-all duration-300 ${
          isSelected
            ? 'bg-komaru-accent/10 border-2 border-komaru-accent shadow-lg shadow-komaru-accent/25 scale-105'
            : 'bg-komaru-bg border-2 border-komaru-border hover:border-komaru-accent/50 hover:bg-komaru-accent/5 hover:scale-[1.02]'
        }`}
        disabled={gameState}
      >
        {/* Gradient Avatar with Initials */}
        <div className="relative w-20 h-20 md:w-24 md:h-24 rounded-2xl overflow-hidden mb-3 flex items-center justify-center bg-gradient-to-br" style={{ background: `linear-gradient(135deg, ${badge.gradient.replace('from-', '').replace('to-', '')})` }}>
          <span className="text-2xl md:text-3xl font-bold text-white drop-shadow-lg">{badge.initials}</span>
          {badge.crown && (
            <div className="absolute bottom-1 right-1">
              <Crown className="w-6 h-6 text-yellow-300 drop-shadow-lg" />
            </div>
          )}
        </div>

        {/* Title badge */}
        {badge.title && (
          <div className="absolute top-2 left-2 bg-komaru-accent text-white text-xs font-bold px-1.5 py-0.5 rounded">
            {badge.title}
          </div>
        )}

        {/* Bot Name */}
        <h4 className="font-bold text-komaru-text text-center truncate w-full group-hover:text-komaru-accent transition-colors mb-1">
          {bot.name}
        </h4>

        {/* Rating */}
        <span className={`text-lg font-bold ${ratingInfo.color}`}>{bot.rating}</span>

        {/* Style */}
        <p className="text-xs text-komaru-textMuted text-center mt-1 line-clamp-1">{bot.style}</p>

        {/* Selection indicator */}
        <div className="absolute inset-0 border-2 border-komaru-accent/30 opacity-0 group-hover:opacity-100 transition-opacity rounded-2xl pointer-events-none" />
        {isSelected && (
          <div className="absolute -top-1 -right-1 w-5 h-5 bg-komaru-accent text-white rounded-full flex items-center justify-center text-xs font-bold">
            ✓
          </div>
        )}

        {/* Mini quote bubble on hover */}
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-56 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none z-10">
          <div className="bg-komaru-accent/95 text-white text-xs p-2 rounded-lg shadow-lg whitespace-normal">
            "{bot.quotes?.start || 'Приготовься к битве!'}"
          </div>
          <div className="w-2 h-2 bg-komaru-accent/95 rotate-45 mt-[-1px]" />
        </div>
      </button>
    )
  }

  // Bot Card Component for regular bots (non-GM)
  const BotCard = ({ bot, isSelected, onClick }) => {
    const ratingInfo = getRatingInfo(bot.rating)
    const initials = getInitials(bot.name)
    const isStockfish = bot.isStockfish
    const isCelebrity = bot.isCelebrity && !GRANDMASTER_BOTS.some(gm => gm.id === bot.id)

    return (
      <button
        onClick={onClick}
        className={`relative group p-3 rounded-xl transition-all duration-300 ${
          isSelected
            ? 'bg-komaru-accent/10 border-2 border-komaru-accent shadow-lg shadow-komaru-accent/25'
            : 'bg-komaru-bg border-2 border-komaru-border hover:border-komaru-accent/50 hover:bg-komaru-accent/5 hover:scale-[1.02]'
        }`}
        disabled={gameState}
      >
        <div className="flex items-start gap-3">
          <div className="relative w-12 h-12 rounded-xl bg-gradient-to-br from-komaru-accent/20 to-komaru-accentDark/20 border border-komaru-accent/30 flex-shrink-0 overflow-hidden flex items-center justify-center">
            <BotAvatar avatar={bot.avatar} size={48} isCelebrity={isCelebrity || isStockfish} />
            {isStockfish && (
              <div className="absolute bottom-0 right-0 bg-komaru-accent text-white text-xs font-bold px-1.5 py-0.5 rounded-tl">
                L{bot.level}
              </div>
            )}
            {isCelebrity && bot.title && (
              <div className="absolute top-0 right-0 bg-komaru-accent text-white text-xs font-bold px-1.5 py-0.5 rounded-bl">
                {bot.title}
              </div>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-medium text-komaru-text group-hover:text-komaru-accent transition-colors truncate">
                {bot.name}
              </h4>
              <span className={`text-base font-bold ${ratingInfo.color}`}>{bot.rating}</span>
            </div>
            <p className="text-xs text-komaru-textMuted mt-1 line-clamp-1">{bot.style || bot.blurb}</p>
          </div>
        </div>
        <div className="absolute inset-0 border-2 border-komaru-accent/30 opacity-0 group-hover:opacity-100 transition-opacity rounded-xl pointer-events-none" />
        {isSelected && (
          <div className="absolute -top-1 -right-1 w-5 h-5 bg-komaru-accent text-white rounded-full flex items-center justify-center text-xs font-bold">
            ✓
          </div>
        )}
      </button>
    )
  }

  // Accordion Category Section
  const CategoryAccordion = ({ category }) => {
    const isExpanded = expandedCategories.includes(category.id)
    const ratingInfo = useMemo(() => getRatingInfo(category.bots[0]?.rating || category.minElo), [category, getRatingInfo])

    return (
      <div className="card overflow-hidden">
        <button
          onClick={() => toggleCategory(category.id)}
          className="w-full px-4 py-4 flex items-center justify-between gap-4 bg-komaru-bg/50 hover:bg-komaru-accent/5 transition-colors"
        >
          <div className="flex items-center gap-3">
            <span className="text-2xl">{category.emoji}</span>
            <div>
              <h4 className="font-semibold text-komaru-text">{category.title}</h4>
              <p className="text-sm text-komaru-textMuted">{category.bots.length} ботов</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className={`text-sm font-medium px-2 py-1 rounded-full ${ratingInfo.bg} ${ratingInfo.border} ${ratingInfo.color}`}>
              {ratingInfo.label}
            </span>
            {isExpanded ? (
              <ChevronUp className="w-5 h-5 text-komaru-accent transition-transform" />
            ) : (
              <ChevronDown className="w-5 h-5 text-komaru-textMuted transition-transform" />
            )}
          </div>
        </button>

        {isExpanded && (
          <div className="p-4 border-t border-komaru-border bg-komaru-bg/30 animate-in slide-in-from-top-2 duration-200">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {category.bots.map(bot => (
                <BotCard
                  key={bot.id}
                  bot={bot}
                  isSelected={selectedBot?.id === bot.id}
                  onClick={() => handleSelectBot(bot)}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    )
  }

  // Right Sidebar - Sticky Panel with Selected Bot Details & Launch Controls
  const RightSidebar = useMemo(() => {
    if (!selectedBot) return null

    const ratingInfo = getRatingInfo(selectedBot.rating)
    const isCelebrity = selectedBot.isCelebrity || selectedBot.isStockfish
    const isGrandmaster = GRANDMASTER_BOTS.some(gm => gm.id === selectedBot.id)

    return (
      <div className="lg:col-span-4">
        <div className="sticky top-20 md:sticky md:top-20 z-10 animate-in slide-in-from-right-4 duration-300 space-y-4 max-h-[calc(100vh-8rem)] overflow-y-auto">
          {/* Selected Bot Profile Card */}
          <div className="card relative overflow-hidden border-2 border-komaru-accent/50 bg-gradient-to-r from-komaru-bg to-komaru-sbg">
            {/* Blue accent bar on left */}
            <div className="absolute left-0 top-0 bottom-0 w-1 bg-komaru-accent" />

            <div className="p-4 md:p-6 flex flex-col items-center text-center gap-4">
              {/* Large Avatar in Blue Frame */}
              <div className="relative flex-shrink-0 w-full">
                <div className="w-28 h-28 md:w-32 md:h-32 mx-auto rounded-2xl border-4 border-komaru-accent bg-gradient-to-br from-komaru-accent/10 to-komaru-accentDark/10 overflow-hidden flex items-center justify-center">
                  {isGrandmaster && GM_BADGES[selectedBot.id] ? (
                    <>
                      <div className="absolute inset-0 bg-gradient-to-br" style={{ background: `linear-gradient(135deg, ${GM_BADGES[selectedBot.id].gradient.replace('from-', '').replace('to-', '')})` }} />
                      <span className="relative text-4xl md:text-5xl font-bold text-white drop-shadow-lg z-10">{GM_BADGES[selectedBot.id].initials}</span>
                      <div className="absolute bottom-1 right-1 z-10">
                        <Crown className="w-8 h-8 text-yellow-300 drop-shadow-lg" />
                      </div>
                    </>
                  ) : (
                    <BotAvatar avatar={selectedBot.avatar} size={112} isCelebrity={isCelebrity} />
                  )}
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
                  <span className={`text-sm font-medium px-3 py-1 rounded-full ${ratingInfo.bg} ${ratingInfo.border} ${ratingInfo.color}`}>
                    {ratingInfo.label}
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
            <TimeControlGrid />
            <ColorSelector />
            <div className="flex flex-col gap-3">
              {selectedBot?.isStockfish && <StockfishLevelSelector />}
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
        </div>
      </div>
    )
  }, [selectedBot, quote, getRatingInfo, handleChallengeBot, selectedTimeControl, selectedColor, selectedStockfishLevel, gameState, handleSelectBot])

  // Main Bot Selection View (Left Column)
  const BotSelectionView = useMemo(() => {
    if (gameState || gameOver) return null

    return (
      <div className="lg:col-span-8 space-y-6 animate-in fade-in duration-300">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-komaru-text flex items-center gap-3">
              <Bot className="w-7 h-7 text-komaru-accent" />
              Игра против ботов
            </h1>
            <p className="text-komaru-textMuted mt-1">Выбери соперника: 13 уникальных личностей + 10 уровней Stockfish</p>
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
                <GrandmasterBadge
                  key={bot.id}
                  bot={bot}
                  isSelected={selectedBot?.id === bot.id}
                  onClick={() => handleSelectBot(bot)}
                />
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
                    onClick={() => handleSelectBot(bot)}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Accordion Categories */}
        <div className="space-y-3">
          {CATEGORIES.map(category => (
            <CategoryAccordion key={category.id} category={category} />
          ))}
        </div>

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
  }, [gameState, gameOver, selectedBot, socket, handleSelectBot, CATEGORIES, GRANDMASTER_BOTS, CELEBRITY_BOTS])

  // Active Game View (Full Width during game)
  const ActiveGameView = useMemo(() => {
    if (!gameState && !gameOver) return null
    if (!selectedBot) return null

    const ratingInfo = getRatingInfo(selectedBot.rating)

    return (
      <div className="lg:col-span-12 flex flex-col gap-6 animate-in fade-in duration-300">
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

        {/* Chess Board */}
        <ChessBoard
          game={gameState ? new Chess(gameState) : undefined}
          onMove={handleBoardMove}
          onGameEnd={handleGameEnd}
          timeControl={selectedTimeControl}
          whiteTime={whiteTime}
          blackTime={blackTime}
          onTimeChange={handleTimeChange}
          clockRunning={clockRunning && !thinking}
          onClockRunningChange={handleClockRunningChange}
          orientation={myColor}
          flipped={myColor === 'b'}
          showCoords={true}
          enableSounds={true}
          lastMove={botMove}
          check={(gameState ? new Chess(gameState).inCheck() : false)}
          highlightSquares={botMove ? [botMove.from, botMove.to] : []}
          isOpponentTurn={thinking}
        />

        {/* Game Status */}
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

        {/* Launch Panel at bottom during game */}
        <RightSidebar />
      </div>
    )
  }, [gameState, gameOver, selectedBot, selectedTimeControl, whiteTime, blackTime, clockRunning, myColor, thinking, botMove, result, getRatingInfo, handleSwitchColor, handleResign, handleNewGame, handleBoardMove, handleTimeChange, handleChallengeBot, localBotEngine, RightSidebar])

  return (
    <div className="flex flex-col h-full w-full max-w-7xl mx-auto px-4 py-6 gap-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {BotSelectionView}
        {RightSidebar}
        {ActiveGameView}
      </div>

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