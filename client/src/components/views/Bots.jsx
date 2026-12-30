import { memo, useState, useCallback, useEffect, useMemo, useRef } from 'react'
import { Bot, Zap, Shield, Star, Crown, ChevronDown, ChevronUp, X, RefreshCw, Clock, Palette, Play, Lock, BookOpen, Eye, MessageCircle, Target, Lightbulb, ArrowRight, FileText, Flag, ArrowLeft } from 'lucide-react'
import { Chess } from 'chess.js'
import BulletIcon from '../BulletIcon'
import { createChessGame, validateChessFen } from '../../utils/chessVariant.js'
// Chess960 starting positions are generated locally (see generateChess960StartPosition).
import ChessBoard from '../ChessBoard'
import { BOTS, EXCLUSIVE_BOTS, getMoveQualityClass } from '../../utils/chess'
import { searchBotMove } from '../../utils/botSearch.js'
import { useAuth } from '../../context/AuthContext'
import { getPieceProgress, recordPieceBotWin } from '../../utils/pieceProgress.js'
import { awardKomaruCoins } from '../../utils/komaruWallet.js'
import { useLocalBotEngine } from '../../hooks/useLocalBotEngine'
import CountryFlag from '../CountryFlag'
import BotPortrait from '../BotPortrait'
import GameResultStats from '../GameResultStats'
import MoveBadge from '../MoveBadge'
import { useAudio } from '../../hooks/useAudio'
import { useGameStats } from '../../hooks/useGameStats.js'
import { matchOpening } from '../../utils/openingBook.js'
import { buildPgn } from '../../utils/gameStats.js'
import { saveArchiveEntry, updateArchiveEntry, openGameInAnalysis } from '../../utils/playerHistory.js'

const readCrowns = (key) => {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '{}')
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}
// Coins for beating a bot: 5 below 1200 Elo, then 5..15 scaled by the bot's rating (1200..2882).
export const getBotWinCoins = (rating) => (rating >= 1200 ? Math.min(15, Math.max(5, Math.round(5 + (10 * (Math.min(rating, 2882) - 1200)) / (2882 - 1200)))) : 5)
// 3 crowns for a game without undo/hints, 2 for one help request, 1 for two or more.
export const getCrownsForHelp = (helpCount) => (helpCount <= 0 ? 3 : helpCount === 1 ? 2 : 1)

function CrownRow({ count, className = '' }) {
  if (!count) return null
  return (
    <span data-testid="bot-crowns" data-crowns={count} title={`Корон: ${count}`} className={`inline-flex items-center gap-0.5 ${className}`}>
      {Array.from({ length: count }, (_, index) => <Crown key={index} className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-hidden="true" />)}
    </span>
  )
}

function PanelAction({ icon: Icon, tip, onClick, disabled = false, tone = 'default', testId }) {
  return (
    <div className="group relative">
      <button type="button" aria-label={tip} data-testid={testId} onClick={onClick} disabled={disabled} className={`flex h-14 w-full items-center justify-center rounded-xl border-2 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${tone === 'danger' ? 'border-red-500/40 bg-red-500/10 text-[#f8fafc] hover:bg-white/10' : 'border-komaru-border bg-komaru-bg text-komaru-text hover:border-komaru-accent/60'}`}>
        <Icon className="h-7 w-7" aria-hidden="true" />
      </button>
      <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white opacity-0 shadow-xl ring-1 ring-white/10 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
        {tip}
        <span aria-hidden="true" className="absolute left-1/2 top-full -mt-1 h-2 w-2 -translate-x-1/2 rotate-45 bg-slate-900" />
      </span>
    </div>
  )
}

const normalizeFen = (fen) => (fen && fen !== 'start' ? fen : new Chess().fen())

// Generate a random Chess960 (Fischer Random) starting position locally.
// Bishops go on opposite-colored squares, then queen, two knights, and the
// remaining squares are filled with rook-king-rook so the king stays between rooks.
function generateChess960StartPosition() {
  const board = Array(8).fill(null)
  const pick = list => list[Math.floor(Math.random() * list.length)]
  const emptySquares = () => board.map((piece, index) => (piece === null ? index : -1)).filter(index => index >= 0)
  board[pick([0, 2, 4, 6])] = 'b'
  board[pick([1, 3, 5, 7])] = 'b'
  board[pick(emptySquares())] = 'q'
  board[pick(emptySquares())] = 'n'
  board[pick(emptySquares())] = 'n'
  const [left, middle, right] = emptySquares().sort((a, b) => a - b)
  board[left] = 'r'
  board[middle] = 'k'
  board[right] = 'r'
  const black = board.join('')
  return `${black}/pppppppp/8/8/8/8/PPPPPPPP/${black.toUpperCase()} w - - 0 1`
}
const getBadgeDestination = (move, chess960) => {
  if (!move || !chess960 || !(move.flags?.includes('k') || move.flags?.includes('q'))) return move?.to
  const rank = move.color === 'w' ? '1' : '8'
  return `${move.flags.includes('k') ? 'g' : 'c'}${rank}`
}

const TIME_CONTROL_GROUPS = [
  { title: 'Пуля', icon: 'bullet', controls: [
    { id: 'bullet-1-0', short: '1+0', label: '1+0', initial: 60, increment: 0 },
    { id: 'bullet-2-1', short: '2+1', label: '2+1', initial: 120, increment: 1 },
  ] },
  { title: 'Блиц', icon: 'clock', controls: [
    { id: 'blitz-3-0', short: '3+0', label: '3+0', initial: 180, increment: 0 },
    { id: 'blitz-3-2', short: '3+2', label: '3+2', initial: 180, increment: 2 },
    { id: 'blitz-5-0', short: '5+0', label: '5+0', initial: 300, increment: 0 },
    { id: 'blitz-5-3', short: '5+3', label: '5+3', initial: 300, increment: 3 },
  ] },
  { title: 'Рапид', icon: 'clock', controls: [
    { id: 'rapid-10-0', short: '10+0', label: '10+0', initial: 600, increment: 0 },
    { id: 'rapid-10-5', short: '10+5', label: '10+5', initial: 600, increment: 5 },
    { id: 'rapid-15-10', short: '15+10', label: '15+10', initial: 900, increment: 10 },
  ] },
  { title: 'Классика', icon: 'clock', controls: [
    { id: 'classical-30-0', short: '30+0', label: '30+0', initial: 1800, increment: 0 },
  ] },
  { title: 'Без часов', icon: 'clock', controls: [
    { id: 'untimed', short: '∞', label: 'Без времени', initial: 0, increment: 0 },
  ] },
]
const DEFAULT_TIME_CONTROL = TIME_CONTROL_GROUPS[1].controls[0]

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

// Every bot has its own illustrated portrait (see BotPortrait).
function BotAvatar({ bot, className = '' }) {
  return (
    <div className={`relative h-full w-full overflow-hidden rounded-xl ${className}`}>
      <BotPortrait bot={bot} />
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

function getThreatArrows(game, chess960) {
  const fields = game.fen().split(' ')
  const threatColor = fields[1] === 'w' ? 'b' : 'w'
  fields[1] = threatColor
  fields[3] = '-'
  return createChessGame(fields.join(' '), { chess960 })
    .moves({ verbose: true })
    .filter(move => move.captured)
    .slice(0, 4)
    .map(move => ({ from: move.from, to: move.to, color: '#F43F5E' }))
}

const MOVE_QUALITY_LABELS = {
  book: 'Теоретический ход',
  brilliant: 'Блестящий ход',
  excellent: 'Отличный ход',
  best: 'Лучший ход',
  good: 'Хороший ход',
  inaccuracy: 'Неточность',
  mistake: 'Ошибка',
  blunder: 'Зевок',
}

const BotCard = memo(function BotCard({ bot, isSelected, onSelect, getRatingInfo, isGrandmaster, crowns = 0 }) {
  const ratingInfo = getRatingInfo(bot.rating)
  const isStockfish = bot.isStockfish
  const isCelebrity = bot.isCelebrity && !isGrandmaster
  return (
    <button onClick={() => onSelect(bot)} className={`bot-select-card relative group rounded-xl border-2 p-3 transition-colors duration-200 ${isSelected ? 'border-komaru-accent bg-komaru-accent/10 shadow-lg shadow-komaru-accent/25' : 'border-komaru-border bg-komaru-bg hover:border-komaru-accent/50 hover:bg-komaru-accent/5'}`}>
      <div className="flex items-start gap-3">
        <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-komaru-accent/30 bg-komaru-bg">
          <BotAvatar bot={bot} />
          {isStockfish && <span className="absolute bottom-0 right-0 rounded-tl bg-komaru-accent px-1 text-xs font-bold text-white">L{bot.level}</span>}
          {isCelebrity && bot.title && <span className="absolute right-0 top-0 rounded-bl bg-komaru-accent px-1 text-xs font-bold text-white">{bot.title}</span>}
        </div>
        <div className="min-w-0 flex-1 text-left">
          <div className="flex items-center gap-2">
            <h4 className="truncate font-medium text-komaru-text">{bot.name}</h4>
            <span className={`text-base font-bold ${ratingInfo.color}`}>{bot.rating}</span>
            {bot.country && <CountryFlag code={bot.country} className="h-3 w-[18px]" />}
          </div>
          <p className="mt-1 line-clamp-1 text-xs text-komaru-textMuted">{bot.style || bot.blurb}</p>
          {crowns > 0 && <CrownRow count={crowns} className="mt-1" />}
        </div>
      </div>
      {isSelected && <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-komaru-accent text-xs font-bold text-white">✓</span>}
    </button>
  )
})

const CategoryAccordion = memo(function CategoryAccordion({ category, isExpanded, onToggle, selectedBotId, onSelect, getRatingInfo, crownsByBot }) {
  const ratingInfo = getRatingInfo(category.bots[0]?.rating || category.minElo)
  return (
    <div className="card overflow-hidden">
      <button onClick={() => onToggle(category.id)} className="w-full px-4 py-4 flex items-center justify-between gap-4 bg-komaru-bg/50 hover:bg-komaru-accent/5 transition-colors">
        <div className="flex items-center gap-3"><span className="text-xl">{category.emoji}</span><div><h4 className="font-semibold text-komaru-text">{category.title}</h4><p className="text-sm text-komaru-textMuted">{category.bots.length} ботов</p></div></div>
        <div className="flex items-center gap-3"><span className={`text-sm font-medium px-2 py-1 rounded-full ${ratingInfo.bg} ${ratingInfo.border} ${ratingInfo.color}`}>{ratingInfo.label}</span>{isExpanded ? <ChevronUp className="h-5 w-5 text-komaru-text" /> : <ChevronDown className="h-5 w-5 text-komaru-textMuted" />}</div>
      </button>
      {isExpanded && <div className="p-4 border-t border-komaru-border bg-komaru-bg/30"><div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {category.bots.map(bot => <BotCard key={bot.id} bot={bot} crowns={crownsByBot?.[bot.id] || 0} isSelected={selectedBotId === bot.id} onSelect={onSelect} getRatingInfo={getRatingInfo} isGrandmaster={false} />)}
      </div></div>}
    </div>
  )
})

const GrandmasterBadge = memo(function GrandmasterBadge({ bot, isSelected, onSelect, getRatingInfo, crowns = 0 }) {
  const ratingInfo = getRatingInfo(bot.rating)
  return (
    <button onClick={() => onSelect(bot)} className={`bot-select-card relative group flex flex-col items-center rounded-2xl border-2 p-3 transition-colors ${isSelected ? 'border-komaru-accent bg-komaru-accent/10 shadow-lg shadow-komaru-accent/25' : 'border-komaru-border bg-komaru-bg hover:border-komaru-accent/50 hover:bg-komaru-accent/5'}`}>
      <div className="relative mb-3 h-20 w-20 overflow-hidden rounded-2xl border border-komaru-accent/40 md:h-24 md:w-24"><BotAvatar bot={bot} />{bot.rating >= 2700 && <Crown className="absolute bottom-1 right-1 h-5 w-5 text-komaru-text drop-shadow" />}</div>
      {bot.title && <div className="absolute left-2 top-2 rounded bg-komaru-accent px-1.5 py-0.5 text-xs font-bold text-white">{bot.title}</div>}
      <h4 className="mb-1 w-full truncate text-center font-bold text-komaru-text">{bot.name}</h4>
      <span className="flex items-center gap-1.5"><span className={`text-lg font-bold ${ratingInfo.color}`}>{bot.rating}</span>{bot.country && <CountryFlag code={bot.country} className="h-3.5 w-5" />}</span>
      <p className="mt-1 line-clamp-1 text-center text-xs text-komaru-textMuted">{bot.style}</p>
      {crowns > 0 && <CrownRow count={crowns} className="mt-1" />}
      {isSelected && <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-komaru-accent text-xs font-bold text-white">✓</span>}
      <div className="pointer-events-none absolute inset-0 rounded-xl border-2 border-komaru-accent/30 opacity-0 transition-opacity group-hover:opacity-100" />
      <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 w-56 -translate-x-1/2 opacity-0 transition-opacity group-hover:opacity-100"><div className="rounded-lg bg-komaru-accent/95 p-2 text-xs text-white">“{bot.quotes?.start || bot.blurb}”</div></div>
    </button>
  )
})

export default function BotsView({ socket, user, onNavigate }) {
  const { updateUser } = useAuth()
  const [selectedBot, setSelectedBot] = useState(() => BOTS[0] || null)
  const [selectedTimeControl, setSelectedTimeControl] = useState(DEFAULT_TIME_CONTROL)
  const selectedRatingMode = getRatingMode(selectedTimeControl)
  const [timeControlsExpanded, setTimeControlsExpanded] = useState(false)
  const [assistExpanded, setAssistExpanded] = useState(false)
  const [selectedColor, setSelectedColor] = useState('white') // white, black, random
  const [gameMode, setGameMode] = useState('classic')
  const [chess960Fen, setChess960Fen] = useState(generateChess960StartPosition)
  const [customFen, setCustomFen] = useState('')
  const [modeExpanded, setModeExpanded] = useState(false)
  const [assistSettings, setAssistSettings] = useState({ chat: true, evaluation: true, threats: false, hints: false, moveLabels: true })
  const [selectedStockfishLevel, setSelectedStockfishLevel] = useState(4)
  const customFenValidation = useMemo(() => validateChessFen(customFen), [customFen])
  const selectedStartFen = useMemo(() => {
    if (gameMode === 'chess960') return chess960Fen
    if (gameMode === 'fen') return customFenValidation.valid ? customFenValidation.fen : new Chess().fen()
    return normalizeFen(selectedTimeControl.startFen)
  }, [gameMode, chess960Fen, customFenValidation, selectedTimeControl.startFen])
  const canStartGame = !!selectedBot && (gameMode !== 'fen' || customFenValidation.valid)
  const [puzzlesSolved, setPuzzlesSolved] = useState(() => {
    try {
      return Math.max(Number(user?.puzzlesSolved) || 0, Number(localStorage.getItem(`komaru_puzzles_solved:${user?.id || 'guest'}`)) || 0)
    } catch {
      return Math.max(0, Number(user?.puzzlesSolved) || 0)
    }
  })
  const unlockedExclusiveCount = Math.min(EXCLUSIVE_BOTS.length, Math.floor(puzzlesSolved / 5))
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
  const [evaluation, setEvaluation] = useState(null)
  const [hintArrows, setHintArrows] = useState([])
  const [threatArrows, setThreatArrows] = useState([])
  const [moveQuality, setMoveQuality] = useState(null)
  const [moveComments, setMoveComments] = useState([])
  const evaluateMoveRef = useRef(null)
  const sanLogRef = useRef([])
  const { playGameStart } = useAudio()
  const assistUsedRef = useRef({ undos: 0, hints: 0 })
  const [assistCount, setAssistCount] = useState(0)
  const [manualHint, setManualHint] = useState([])
  const crownsKey = `komaru_bot_crowns_v1:${user?.id || 'guest'}`
  const [crownsByBot, setCrownsByBot] = useState(() => readCrowns(crownsKey))
  const [lastCrowns, setLastCrowns] = useState(0)
  useEffect(() => { setCrownsByBot(readCrowns(crownsKey)) }, [crownsKey])
  const archiveInfoRef = useRef({ generation: -1, id: null })
  const [endgameReason, setEndgameReason] = useState(null)
  const [showEndgameModal, setShowEndgameModal] = useState(false)
  const gameGenerationRef = useRef(0)
  const [quote, setQuote] = useState('')
  const [expandedCategories, setExpandedCategories] = useState(['beginner', 'novice', 'intermediate', 'advanced', 'master', 'adaptive'])
  const [notifications, setNotifications] = useState([])

  const recordBotOutcome = useCallback((outcome) => {
    const rawResult = typeof outcome === 'string' ? outcome : outcome?.result
    if (!selectedBot || !rawResult || botOutcomeRecordedRef.current) return
    const isDraw = rawResult === 'draw' || rawResult === '1/2-1/2'
    const winner = rawResult === 'white' || rawResult === 'w' ? 'w' : rawResult === 'black' || rawResult === 'b' ? 'b' : null
    if (!isDraw && !winner) return
    botOutcomeRecordedRef.current = true
    const won = !isDraw && winner === myColorRef.current
    if (won) {
      const earned = getCrownsForHelp(assistUsedRef.current.undos + assistUsedRef.current.hints)
      setLastCrowns(earned)
      setCrownsByBot(previous => {
        const next = { ...previous, [selectedBot.id]: Math.max(Number(previous[selectedBot.id]) || 0, earned) }
        try { localStorage.setItem(crownsKey, JSON.stringify(next)) } catch {}
        return next
      })
    } else setLastCrowns(0)
    const progress = won ? recordPieceBotWin(user, selectedBot.rating) : getPieceProgress(user)
    const coinReward = won
      ? awardKomaruCoins(user?.id || 'guest', getBotWinCoins(selectedBot.rating), `bot-win:${gameGenerationRef.current}:${selectedBot.id}`, user || {})
      : null
    const stats = user?.stats || {}
    updateUser({
      ...(coinReward?.awarded ? { komaruCoins: coinReward.wallet.balance, shopInventory: coinReward.wallet.ownedItems } : {}),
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
  }, [selectedBot, updateUser, user, crownsKey])

  useEffect(() => {
    const stored = Number(localStorage.getItem(`komaru_puzzles_solved:${user?.id || 'guest'}`)) || 0
    setPuzzlesSolved(Math.max(Number(user?.puzzlesSolved) || 0, stored))
  }, [user?.id, user?.puzzlesSolved])

  useEffect(() => {
    try {
      const requestedMode = sessionStorage.getItem('komaru_bot_mode')
      sessionStorage.removeItem('komaru_bot_mode')
      if (requestedMode === 'chess960') setGameMode('chess960')
    } catch {}
  }, [])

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

  // Asks the worker for the quality verdict and Russian commentary of one played move.
  const requestMoveReport = useCallback((beforeFen, move, byBot) => {
    if (!beforeFen || !move) return
    const chess960 = gameMode === 'chess960'
    const generation = gameGenerationRef.current
    const square = getBadgeDestination(move, chess960)
    const moveNumber = Number(String(beforeFen).split(' ')[5]) || 1
    if (String(beforeFen).split(' ')[0] === new Chess().fen().split(' ')[0] && moveNumber === 1 && move.color === 'w') sanLogRef.current = []
    sanLogRef.current = [...sanLogRef.current, move.san]
    const plyCount = sanLogRef.current.length
    const book = gameMode === 'classic' ? matchOpening(sanLogRef.current) : null
    evaluateMoveRef.current?.({ beforeFen, san: move.san, from: move.from, to: move.to, promotion: move.promotion })?.then(report => {
      if (!report || generation !== gameGenerationRef.current) return
      let quality = report.quality
      let comment = report.comment
      if (book) {
        quality = 'book'
        comment = `Теоретический ход (Книга): ${book.name}.`
      } else if ((quality === 'brilliant' || quality === 'great') && plyCount <= 12) {
        quality = 'best' // quiet opening moves are never "brilliant"
      }
      setMoveQuality({ san: report.san, square, quality, loss: report.loss, comment, bestSan: report.bestSan })
      setMoveComments(list => [{ id: `${generation}-${moveNumber}-${move.color}`, san: report.san, moveNumber, color: move.color, byBot, quality, loss: report.loss, comment }, ...list.filter(item => item.id !== `${generation}-${moveNumber}-${move.color}`)].slice(0, 60))
    })
  }, [gameMode])

  // Local bot engine instance
  const localBotEngine = useLocalBotEngine(
    selectedStartFen,
    // onMoveMade callback
    (move, fen, searchResult, beforeFen) => {
      setGameState(fen)
      if (!move) {
        setBotMove(null)
        setMoveQuality(null)
        setMoveComments([])
        return
      }
      setBotMove({ from: move.from, to: move.to })
      if (searchResult && Number.isFinite(searchResult.score)) {
        const whiteScore = (move.color === 'w' ? searchResult.score : -searchResult.score) / 100
        setEvaluation({ score: whiteScore, depth: searchResult.depth, nodes: searchResult.nodes })
      }
      if (assistSettings.moveLabels && beforeFen) requestMoveReport(beforeFen, move, true)
      else setMoveQuality(null)
      const movedColor = createChessGame(fen, { chess960: gameMode === 'chess960' }).turn() === 'w' ? 'b' : 'w'
      if (movedColor !== myColorRef.current && selectedTimeControl.increment > 0) {
        if (movedColor === 'w') setWhiteTime(previous => previous + selectedTimeControl.increment)
        else setBlackTime(previous => previous + selectedTimeControl.increment)
      }
      setThinking(false)
      setClockRunning(selectedTimeControl.initial > 0 && myColorRef.current === createChessGame(fen, { chess960: gameMode === 'chess960' }).turn())
    },
    // onGameEnd callback - result is 'white' | 'black' | 'draw' (same as ChessBoard)
    (data) => {
      recordBotOutcome(data.result)
      setGameOver(true)
      const resultValue = data.result === 'w' ? 'white' : data.result === 'b' ? 'black' : ['draw', '1/2-1/2'].includes(data.result) ? 'draw' : data.result
      setResult(resultValue)
      setEndgameReason(data.reason || (resultValue === 'draw' ? 'draw' : 'checkmate'))
      setShowEndgameModal(true)
      setClockRunning(false)
      setThinking(false)
      if (selectedBot?.quotes) {
        const myColorWord = myColor === 'w' ? 'white' : 'black'
        setQuote(resultValue === 'draw' ? (selectedBot.quotes.draw || 'Ничья!') : (resultValue === myColorWord ? selectedBot.quotes.lose : selectedBot.quotes.win))
      }
    },
    { chess960: gameMode === 'chess960' }
  )
  evaluateMoveRef.current = localBotEngine.evaluateMove
  const cancelPendingBotMove = localBotEngine.cancelBotMove

  // Start a new game against selected bot (local engine)
  const handleChallengeBot = useCallback((bot) => {
    if (gameMode === 'fen' && !customFenValidation.valid) return
    gameGenerationRef.current += 1
    
    botOutcomeRecordedRef.current = false
    assistUsedRef.current = { undos: 0, hints: 0 }
    setAssistCount(0)
    setManualHint([])
    setLastCrowns(0)
    playGameStart()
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
    setEndgameReason(null)
    setShowEndgameModal(false)
    setEvaluation(null)
    setHintArrows([])
    setThreatArrows([])
    setMoveQuality(null)
    setThinking(false)
    setBotMove(null)
    setQuote('')

    // Reset game state for local engine
    const initialFen = selectedStartFen
    localBotEngine.resetGame(initialFen)
    setGameState(initialFen)

    // Schedule first bot move if bot plays white (player has black) - 150ms delay
    if (bot && resolvedColor === 'b') {
      setThinking(true)
      localBotEngine.makeBotMoveLocal(bot, selectedTimeControl)
    }

  }, [selectedColor, selectedTimeControl, localBotEngine, gameMode, customFenValidation, selectedStartFen])

  // Handle local bot game events - game end is handled in the engine callback
  // This effect just updates quote on game start
  useEffect(() => {
    if (!selectedBot) return
    if (selectedBot.quotes?.start) {
      setQuote(selectedBot.quotes.start)
    }
  }, [selectedBot])

  const handleBoardMove = useCallback((move, fen, clockTimes, restoredHistory, restoredStartFen) => {
    if (!move) {
      if (!selectedBot || !fen) return
      gameGenerationRef.current += 1
      cancelPendingBotMove()
      botOutcomeRecordedRef.current = false
      setGameState(fen)
      setGameOver(false)
      setResult(null)
      setEndgameReason(null)
      setShowEndgameModal(false)
      setEvaluation(null)
      setHintArrows([])
      setThreatArrows([])
      setMoveQuality(null)
      setThinking(false)
      setClockRunning(false)
      setBotMove(null)
      if (fen === (restoredStartFen || selectedStartFen)) {
        setWhiteTime(selectedTimeControl.initial)
        setBlackTime(selectedTimeControl.initial)
      }
      localBotEngine.resetGame(restoredStartFen || selectedStartFen, restoredHistory || [])
      if (createChessGame(fen, { chess960: gameMode === 'chess960' }).turn() !== myColorRef.current) {
        setThinking(true)
        localBotEngine.makeBotMoveLocal(selectedBot, selectedTimeControl)
      }
      return
    }
    if (!gameState || gameOver || thinking) return
    const beforeGame = createChessGame(gameState, { chess960: gameMode === 'chess960' })
    const generation = gameGenerationRef.current
    const newFen = localBotEngine.applyPlayerMove(move)
    if (newFen) {
      setMoveQuality(null)
      setGameState(newFen)
      if (clockTimes) {
        setWhiteTime(clockTimes.whiteTime)
        setBlackTime(clockTimes.blackTime)
      }
      setBotMove({ from: move.from, to: move.to })
      setHintArrows([])
      const updatedGame = createChessGame(newFen, { chess960: gameMode === 'chess960' })
      if (assistSettings.moveLabels) requestMoveReport(gameState, move, false)
      if (updatedGame.isGameOver()) {
        const finalResult = updatedGame.isCheckmate() ? (updatedGame.turn() === 'w' ? 'b' : 'w') : '1/2-1/2'
        recordBotOutcome(finalResult)
        setGameOver(true)
        setEndgameReason(updatedGame.isCheckmate() ? 'checkmate' : updatedGame.isStalemate() ? 'stalemate' : 'draw')
        setShowEndgameModal(true)
        setResult(finalResult === 'w' ? 'white' : finalResult === 'b' ? 'black' : 'draw')
        setThinking(false)
        setClockRunning(false)
        return
      }
      setThinking(true)
      setClockRunning(false)
      localBotEngine.makeBotMoveLocal(selectedBot, selectedTimeControl)
    }
  }, [gameState, gameOver, thinking, selectedBot, localBotEngine, recordBotOutcome, gameMode, assistSettings.moveLabels, cancelPendingBotMove, selectedStartFen, selectedTimeControl.initial, requestMoveReport])

  const handleTimeChange = useCallback((times) => {
    setWhiteTime(times.whiteTime)
    setBlackTime(times.blackTime)
  }, [])

  const handleClockRunningChange = useCallback((running) => {
    setClockRunning(selectedTimeControl.initial > 0 && running)
  }, [selectedTimeControl.initial])

  const handleGameEnd = useCallback((data) => {
    setGameOver(true)
    const rawResult = typeof data === 'string' ? data : data.result
    recordBotOutcome(rawResult)
    const normalized = rawResult === 'w' ? 'white' : rawResult === 'b' ? 'black' : ['draw', '1/2-1/2'].includes(rawResult) ? 'draw' : rawResult
    setResult(normalized)
    setEndgameReason(typeof data === 'string' ? (normalized === 'draw' ? 'draw' : 'checkmate') : data.reason || (normalized === 'draw' ? 'draw' : 'checkmate'))
    setShowEndgameModal(true)
    setClockRunning(false)
  }, [recordBotOutcome])

  const handleNewGame = useCallback(() => {
    if (selectedBot) {
      handleChallengeBot(selectedBot)
    }
  }, [selectedBot, handleChallengeBot])

  const handleOpenAnalysis = useCallback(() => {
    const reportGame = createChessGame(selectedStartFen, { chess960: gameMode === 'chess960' })
    for (const move of localBotEngine.game.history({ verbose: true })) {
      reportGame.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) })
    }
    reportGame.setHeader?.('Event', 'KomaruChess bot game')
    if (gameMode === 'chess960' || selectedStartFen !== new Chess().fen()) {
      reportGame.setHeader?.('SetUp', '1')
      reportGame.setHeader?.('FEN', selectedStartFen)
    }
    if (gameMode === 'chess960') reportGame.setHeader?.('Variant', 'Chess960')
    sessionStorage.setItem('komaru_analysis_pgn', reportGame.pgn())
    sessionStorage.setItem('komaru_analysis_fen', reportGame.fen())
    sessionStorage.setItem('komaru_analysis_start_fen', selectedStartFen)
    sessionStorage.setItem('komaru_analysis_chess960', String(gameMode === 'chess960'))
    setShowEndgameModal(false)
    onNavigate?.('analysis')
  }, [selectedStartFen, gameMode, localBotEngine.game, onNavigate])

  const handleChooseNewBot = useCallback(() => {
    gameGenerationRef.current += 1
    cancelPendingBotMove()
    setShowEndgameModal(false)
    setGameState(null)
    setGameOver(false)
    setResult(null)
    setEndgameReason(null)
    setEvaluation(null)
    setHintArrows([])
    setThreatArrows([])
    setMoveQuality(null)
    setMoveComments([])
    setSelectedBot(BOTS[0] || null)
    setQuote('')
  }, [cancelPendingBotMove])

  const handleSwitchColor = useCallback(() => {
    if (selectedBot) {
      gameGenerationRef.current += 1
        botOutcomeRecordedRef.current = false
      assistUsedRef.current = { undos: 0, hints: 0 }
      setAssistCount(0)
      setManualHint([])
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
      setEndgameReason(null)
      setShowEndgameModal(false)
      setEvaluation(null)
      setHintArrows([])
      setThreatArrows([])
      setMoveQuality(null)
      setThinking(false)
      setBotMove(null)
      const initialFen = selectedStartFen
      localBotEngine.resetGame(initialFen)
      setGameState(initialFen)
      if (newColor === 'black') {
        setThinking(true)
        localBotEngine.makeBotMoveLocal(selectedBot, selectedTimeControl)
      }
    }
  }, [selectedBot, myColor, selectedTimeControl, localBotEngine, selectedStartFen])

  const handleResign = useCallback(() => {
    if (!selectedBot || gameOver) return
    cancelPendingBotMove()
    recordBotOutcome(myColor === 'w' ? 'b' : 'w')
    setGameOver(true)
    setEndgameReason('resignation')
    setShowEndgameModal(true)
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

  // Grouped time controls use one compact accordion and a vector bullet icon.
  const TimeControlGrid = () => (
    <div className="card p-3" data-testid="bot-time-controls">
      <button type="button" data-testid="bot-time-controls-toggle" aria-expanded={timeControlsExpanded} onClick={() => setTimeControlsExpanded(value => !value)} className="flex w-full items-center justify-between gap-3 text-left">
        <span className="flex min-w-0 items-center gap-2 font-semibold text-komaru-text"><Clock className="h-5 w-5 shrink-0 text-komaru-text" /><span>Контроль времени</span></span>
        <span className="flex shrink-0 items-center gap-2 text-sm text-komaru-textMuted"><span>{selectedTimeControl.id === 'untimed' ? 'Без таймера' : selectedTimeControl.short}</span>{timeControlsExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</span>
      </button>
      <div className={`grid transition-[grid-template-rows,opacity] duration-200 ${timeControlsExpanded ? 'mt-3 grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
        <div className="overflow-hidden">
          <div className="space-y-3">
            {TIME_CONTROL_GROUPS.map(group => {
              const GroupIcon = group.icon === 'bullet' ? BulletIcon : Clock
              return (
                <section key={group.title}>
                  <h5 className="mb-1.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-komaru-textMuted">
                    <GroupIcon className="h-4 w-4 text-komaru-text" />
                    {group.title}
                  </h5>
                  <div className="grid grid-cols-2 gap-2">
                    {group.controls.map(control => {
                      const isSelected = selectedTimeControl.id === control.id
                      return (
                        <button
                          key={control.id}
                          type="button"
                          data-testid={`time-control-${control.id}`}
                          aria-pressed={isSelected}
                          onClick={() => { setSelectedTimeControl(control); setTimeControlsExpanded(false) }}
                          disabled={!!gameState}
                          className={`rounded-lg border px-3 py-2 text-sm font-semibold transition-colors ${isSelected
                            ? 'border-komaru-accent bg-komaru-accent text-white shadow-md shadow-komaru-accent/20'
                            : 'border-komaru-border bg-komaru-bg text-komaru-text hover:border-komaru-accent/50 hover:bg-komaru-accent/5'
                          } disabled:cursor-not-allowed disabled:opacity-50`}
                        >
                          {control.short}
                        </button>
                      )
                    })}
                  </div>
                </section>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )

  // Color Selector icons: white king, two-tone king (random), black king.
  const WhiteKingIcon = () => (
    <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" aria-hidden="true">
      <path d="M12 6c0-.8.4-1.5 1-2s1-1.2 1-2c0-1-.4-2-1-2-.6 0-1.2.4-1.6 1-.4.6-.4 1.4-.4 2 0 .6 0 1.2.2 1.8l-1 .2c-.2 0-.4 0-.6.2s-.2.4-.2.6c0 .2 0 .4.2.6.2.2.4.2.6.2l1 .2c.2-.6.2-1.2.2-1.8 0-.6 0-1.4-.4-2-.4-.6-.4-1.4-.4-2 0-.6-.4-1.2-1-2s-1-1.2-1-2c-.6 0-1 .4-1 1s-.4 1.2-1 2c-.4 0-.8.4-1.2 1s-.4 1-.4 2c0 .6 0 1.2.2 1.8l-1 .2c-.2 0-.4 0-.6.2s-.2.4-.2.6c0 .2 0 .4.2.6.2.2.4.2.6.2l1 .2c.2-.6.2-1.2.2-1.8 0-.6 0-1.4-.4-2-.4-.6-.4-1.4-.4-2 0-.6-.4-1.2-1-2-.6 0-1 .4-1 1s-.4 1.2-1 2c-.4 0-.8.4-1.2 1-.4.6-.4 1.4-.4 2 0 .6 0 1.2.2 1.8l-1 .2c-.2 0-.4 0-.6.2s-.2.4-.2.6c0 .2 0 .4.2.6.2.2.4.2.6.2l1 .2c0-.6.2-1.2.2-1.8s0-1.4-.4-2c-.4-.6-.4-1.4-.4-2 0-.6-.4-1.2-1-2C3 7 2 6.6 2 6s1-1 1-2c-.6 0-1 .4-1 1 0 .6 0 1.2.2 1.8l-1 .2c-.2 0-.4 0-.6.2s-.2.4-.2.6c0 .2 0 .4.2.6.2.2.4.2.6.2l1 .2c0-.6.2-1.2.2-1.8s0-1.4-.4-2c-.4-.6-.4-1.4-.4-2s-.4-1-1-2c-.6 0-1 .4-1 1s-.4 1-1 2c0 .6 0 1.2.2 1.8l-1 .2c-.2 0-.4 0-.6.2s-.2.4-.2.6c0 .2 0 .4.2.6.2.2.4.2.6.2l1 .2c0-.6.2-1.2.2-1.8s0-1.4-.4-2c-.4-.6-.4-1.4-.4-2s-.4-1-1-2c-.6 0-1 .4-1 1 0 .6 0 1.2.2 1.8l-1 .2c-.2 0-.4 0-.6.2s-.2.4-.2.6c0 .2 0 .4.2.6.2.2.4.2.6.2l1 .2c0-.6.2-1.2.2-1.8s0-1.4-.4-2c-.4-.6-.4-1.4-.4-2s-.4-1-1-2c-.6 0-1 .4-1 1 0 .6 0 1.2.2 1.8l-1 .2c-.2 0-.4 0-.6.2s-.2.4-.2.6c0 .2 0 .4.2.6.2.2.4.2.6.2l1 .2c0-.6.2-1.2.2-1.8s0-1.4-.4-2c-.4-.6-.4-1.4-.4-2s-.4-1-1-2c-.6 0-1 .4-1 1 0 .6 0 1.2.2 1.8l-1 .2c-.2 0-.4 0-.6.2s-.2.4-.2.6c0 .2 0 .4.2.6.2.2.4.2.6.2l1 .2c0-.6.2-1.2.2-1.8s0-1.4-.4-2c-.4-.6-.4-1.4-.4-2s-.4-1-1-2c-.6 0-1 .4-1 1 0 .6 0 1.2.2 1.8l-1 .2c-.2 0-.4 0-.6.2s-.2.4-.2.6c0 .2 0 .4.2.6.2.2.4.2.6.2z" fill="#ffffff" stroke="#0f172a" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
  const BlackKingIcon = () => (
    <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" aria-hidden="true">
      <path d="M12 6c0-.8.4-1.5 1-2s1-1.2 1-2c0-1-.4-2-1-2-.6 0-1.2.4-1.6 1-.4.6-.4 1.4-.4 2 0 .6 0 1.2.2 1.8l-1 .2c-.2 0-.4 0-.6.2s-.2.4-.2.6c0 .2 0 .4.2.6.2.2.4.2.6.2l1 .2c.2-.6.2-1.2.2-1.8 0-.6 0-1.4-.4-2-.4-.6-.4-1.4-.4-2 0-.6-.4-1.2-1-2s-1-1.2-1-2c-.6 0-1 .4-1 1s-.4 1.2-1 2c-.4 0-.8.4-1.2 1s-.4 1-.4 2c0 .6 0 1.2.2 1.8l-1 .2c-.2 0-.4 0-.6.2s-.2.4-.2.6c0 .2 0 .4.2.6.2.2.4.2.6.2l1 .2c.2-.6.2-1.2.2-1.8 0-.6 0-1.4-.4-2-.4-.6-.4-1.4-.4-2 0-.6-.4-1.2-1-2-.6 0-1 .4-1 1s-.4 1.2-1 2c-.4 0-.8.4-1.2 1-.4.6-.4 1.4-.4 2 0 .6 0 1.2.2 1.8l-1 .2c-.2 0-.4 0-.6.2s-.2.4-.2.6c0 .2 0 .4.2.6.2.2.4.2.6.2l1 .2c0-.6.2-1.2.2-1.8s0-1.4-.4-2c-.4-.6-.4-1.4-.4-2s-.4-1-1-2c-.6 0-1 .4-1 1s-.4 1-1 2c0 .6 0 1.2.2 1.8l-1 .2c-.2 0-.4 0-.6.2s-.2.4-.2.6c0 .2 0 .4.2.6.2.2.4.2.6.2l1 .2c0-.6.2-1.2.2-1.8s0-1.4-.4-2c-.4-.6-.4-1.4-.4-2s-.4-1-1-2c-.6 0-1 .4-1 1 0 .6 0 1.2.2 1.8l-1 .2c-.2 0-.4 0-.6.2s-.2.4-.2.6c0 .2 0 .4.2.6.2.2.4.2.6.2l1 .2c0-.6.2-1.2.2-1.8s0-1.4-.4-2c-.4-.6-.4-1.4-.4-2s-.4-1-1-2c-.6 0-1 .4-1 1s-.4 1-1 2c0 .6 0 1.2.2 1.8l-1 .2c-.2 0-.4 0-.6.2s-.2.4-.2.6c0 .2 0 .4.2.6.2.2.4.2.6.2l1 .2c0-.6.2-1.2.2-1.8s0-1.4-.4-2c-.4-.6-.4-1.4-.4-2s-.4-1-1-2c-.6 0-1 .4-1 1s-.4 1-1 2c0 .6 0 1.2.2 1.8l-1 .2c-.2 0-.4 0-.6.2s-.2.4-.2.6c0 .2 0 .4.2.6.2.2.4.2.6.2l1 .2c0-.6.2-1.2.2-1.8s0-1.4-.4-2c-.4-.6-.4-1.4-.4-2s-.4-1-1-2c-.6 0-1 .4-1 1s-.4 1-1 2c0 .6 0 1.2.2 1.8l-1 .2c-.2 0-.4 0-.6.2s-.2.4-.2.6c0 .2 0 .4.2.6.2.2.4.2.6.2z" fill="#090d16" stroke="#e2e8f0" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
  const MixedKingIcon = () => (
    <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" aria-hidden="true">
      <path d="M12 6c0-.8.4-1.5 1-2s1-1.2 1-2c0-1-.4-2-1-2-.6 0-1.2.4-1.6 1-.4.6-.4 1.4-.4 2 0 .6 0 1.2.2 1.8l-1 .2c-.2 0-.4 0-.6.2s-.2.4-.2.6c0 .2 0 .4.2.6.2.2.4.2.6.2l1 .2c.2-.6.2-1.2.2-1.8 0-.6 0-1.4-.4-2-.4-.6-.4-1.4-.4-2 0-.6-.4-1.2-1-2s-1-1.2-1-2c-.6 0-1 .4-1 1s-.4 1.2-1 2c-.4 0-.8.4-1.2 1s-.4 1-.4 2c0 .6 0 1.2.2 1.8l-1 .2c-.2 0-.4 0-.6.2s-.2.4-.2.6c0 .2 0 .4.2.6.2.2.4.2.6.2l1 .2c.2-.6.2-1.2.2-1.8 0-.6 0-1.4-.4-2-.4-.6-.4-1.4-.4-2 0-.6-.4-1.2-1-2s-1-1.2-1-2c-.6 0-1 .4-1 1s-.4 1.2-1 2c-.4 0-.8.4-1.2 1-.4.6-.4 1.4-.4 2 0 .6 0 1.2.2 1.8l-1 .2c-.2 0-.4 0-.6.2s-.2.4-.2.6c0 .2 0 .4.2.6.2.2.4.2.6.2z" fill="#ffffff" stroke="#0f172a" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="12" y="6" width="12" height="12" fill="#111827" stroke="#94a3b8" strokeWidth="1.8" />
    </svg>
  )

  // Color Selector
  const ColorSelector = () => (
    <div className="card p-4">
      <h4 className="font-semibold text-komaru-text flex items-center gap-2 mb-3">
        <Palette className="w-5 h-5 text-komaru-text" />
        Цвет фигур
      </h4>
      <div className="flex gap-2">
        {[
          { value: 'white', label: 'Белые', icon: <WhiteKingIcon /> },
          { value: 'random', label: 'Случайно', icon: <MixedKingIcon /> },
          { value: 'black', label: 'Чёрные', icon: <BlackKingIcon /> },
        ].map(c => (
          <button
            key={c.value}
            type="button"
            data-testid={`bot-color-${c.value}`}
            onClick={() => setSelectedColor(c.value)}
            className={`flex-1 flex flex-col items-center gap-1.5 px-3 py-3 rounded-lg border-2 transition-all duration-200 ${
              selectedColor === c.value
                ? 'bg-komaru-accent text-white border-komaru-accent shadow-lg shadow-komaru-accent/25'
                : 'bg-komaru-bg text-komaru-text border-komaru-border hover:border-komaru-accent/50 hover:bg-komaru-accent/5'
            }`}
          >
            {c.icon}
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
        <Bot className="w-5 h-5 text-komaru-text" />
        Движок Stockfish
      </h4>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-komaru-textMuted">Уровень {selectedStockfishLevel}</span>
          <span className="rounded-lg bg-komaru-accent/10 px-3 py-1 font-bold text-komaru-text">{STOCKFISH_LEVELS[selectedStockfishLevel - 1].elo} Эло</span>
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

  const GameModeSelector = () => (
    <div className="card p-4">
      <button type="button" data-testid="bot-mode-toggle" onClick={() => setModeExpanded(value => !value)} aria-expanded={modeExpanded} className="flex w-full items-center justify-between gap-3 text-left">
        <span className="flex items-center gap-2 font-semibold text-komaru-text"><BookOpen className="h-5 w-5 text-komaru-text" />Режим игры</span>
        {modeExpanded ? <ChevronUp className="h-5 w-5 text-komaru-text" /> : <ChevronDown className="h-5 w-5 text-komaru-textMuted" />}
      </button>
      <div className={`grid transition-[grid-template-rows,opacity] duration-300 ${modeExpanded ? 'mt-3 grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
        <div className="overflow-hidden">
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Режим игры">
              {[
                { id: 'classic', label: 'Классика' },
                { id: 'chess960', label: 'Chess960' },
                { id: 'fen', label: 'Свой FEN' },
              ].map(mode => (
                <button key={mode.id} type="button" data-testid={`bot-mode-${mode.id}`} role="radio" aria-checked={gameMode === mode.id} onClick={() => setGameMode(mode.id)} className={`rounded-lg border px-2 py-2 text-xs font-semibold transition-colors ${gameMode === mode.id ? 'border-komaru-accent bg-komaru-accent text-white' : 'border-komaru-border bg-komaru-bg text-komaru-text hover:border-komaru-accent/50'}`}>
                  {mode.label}
                </button>
              ))}
            </div>
            {gameMode === 'chess960' && (
              <div className="space-y-2">
                <p className="text-xs text-komaru-textMuted">Случайная стартовая расстановка Фишера.</p>
                <button type="button" onClick={() => setChess960Fen(generateChess960StartPosition())} className="btn-outline flex w-full items-center justify-center gap-2 text-sm"><RefreshCw className="h-4 w-4" />Новая расстановка</button>
              </div>
            )}
            {gameMode === 'fen' && (
              <div className="space-y-2">
                <label htmlFor="bot-custom-fen" className="text-xs font-medium text-komaru-textMuted">Позиция в формате FEN</label>
                <textarea id="bot-custom-fen" data-testid="bot-custom-fen" value={customFen} onChange={event => setCustomFen(event.target.value)} rows={2} placeholder="Введите полный FEN" className="w-full resize-y rounded-lg border border-komaru-border bg-komaru-bg px-3 py-2 font-mono text-xs text-komaru-text outline-none focus:border-komaru-accent" />
                {customFen.trim() && <p role="status" className={`text-xs ${customFenValidation.valid ? 'text-emerald-400' : 'text-red-400'}`}>{customFenValidation.valid ? 'FEN корректен' : customFenValidation.error}</p>}
              </div>
            )}
            <p className="break-all rounded-lg bg-komaru-bg/70 px-2 py-1.5 font-mono text-[10px] text-komaru-textDim" title={selectedStartFen}>{selectedStartFen}</p>
          </div>
        </div>
      </div>
    </div>
  )

  const AssistanceSelector = () => {
    const options = [
      { key: 'chat', title: 'Чат с ботом', description: 'Показывать реплики соперника', icon: MessageCircle },
      { key: 'evaluation', title: 'Оценка позиции', description: 'Полоса оценки рядом с доской', icon: Eye },
      { key: 'threats', title: 'Стрелки угроз', description: 'Показывать угрозы соперника', icon: Target },
      { key: 'hints', title: 'Стрелки подсказок', description: 'Показывать лучший доступный ход', icon: Lightbulb },
      { key: 'moveLabels', title: 'Качество ходов', description: 'Помечать неточности и сильные ходы', icon: ArrowRight },
    ]
    return (
      <div className="card p-3" data-testid="bot-assistance">
        <button type="button" data-testid="bot-assist-toggle" aria-expanded={assistExpanded} onClick={() => setAssistExpanded(value => !value)} className="flex w-full items-center justify-between gap-3 text-left">
          <span className="flex min-w-0 items-center gap-2 font-semibold text-komaru-text"><Lightbulb className="h-5 w-5 shrink-0 text-komaru-text" /><span>Помощь в партии</span></span>
          {assistExpanded ? <ChevronUp className="h-4 w-4 text-komaru-text" /> : <ChevronDown className="h-4 w-4 text-komaru-textMuted" />}
        </button>
        <div className={`grid transition-[grid-template-rows,opacity] duration-200 ${assistExpanded ? 'mt-3 grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
          <div className="overflow-hidden">
            <div className="space-y-2">
          {options.map(option => {
            const OptionIcon = option.icon
            const enabled = assistSettings[option.key]
            return (
              <div key={option.key} className="flex items-center gap-3 rounded-lg bg-komaru-bg/60 px-3 py-2">
                <OptionIcon className="h-4 w-4 shrink-0 text-komaru-text" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-komaru-text">{option.title}</p>
                  <p className="text-[11px] leading-snug text-komaru-textMuted">{option.description}</p>
                </div>
                <button type="button" data-testid={`bot-assist-${option.key}`} role="switch" aria-checked={enabled} aria-label={option.title} onClick={() => setAssistSettings(current => ({ ...current, [option.key]: !current[option.key] }))} className={`relative h-6 w-11 shrink-0 overflow-hidden rounded-full transition-colors ${enabled ? 'bg-green-500' : 'bg-komaru-border'}`}>
                  <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 ${enabled ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
              </div>
            )
          })}
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Right Sidebar - Sticky Panel with Selected Bot Details & Launch Controls
  const RightSidebar = useMemo(() => {
    if (!selectedBot || gameState || gameOver) return null

    const ratingInfo = getRatingInfo(selectedBot.rating)
    const isCelebrity = selectedBot.isCelebrity || selectedBot.isStockfish
    const isGrandmaster = GRANDMASTER_BOTS.some(gm => gm.id === selectedBot.id)

    return (
      <aside data-testid="bot-setup-panel" className="komaru-game-panel">
        <div className="komaru-game-panel__scroll min-h-0 w-full flex-1 space-y-4 pb-3">
          {/* Selected Bot Profile Card */}
          <div className="card relative overflow-hidden border-2 border-komaru-accent/50 bg-gradient-to-r from-komaru-bg to-komaru-sbg">
            <div className="absolute left-0 top-0 bottom-0 w-1 bg-komaru-accent" />
            <button onClick={() => { setSelectedBot(null); setQuote('') }} className="absolute right-3 top-3 z-20 rounded-md p-2 text-2xl leading-none transition-opacity hover:opacity-70" style={{ color: '#ffffff' }} aria-label="Закрыть настройки бота">×</button>

            <div className="p-4 md:p-6 flex flex-col items-center text-center gap-4">
              {/* Large Avatar in Blue Frame */}
              <div className="relative flex-shrink-0 w-full">
                <div className="w-28 h-28 md:w-32 md:h-32 mx-auto rounded-2xl border-4 border-komaru-accent bg-gradient-to-br from-komaru-accent/10 to-komaru-accentDark/10 overflow-hidden flex items-center justify-center">
                  <BotAvatar bot={selectedBot} />
                  {isGrandmaster && <Crown className="absolute bottom-1 right-1 z-10 h-8 w-8 text-komaru-text drop-shadow-lg" />}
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
                    <span className="flex items-center gap-1 text-sm text-komaru-text bg-komaru-accent/10 px-3 py-1 rounded-full border border-komaru-accent/20">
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
              {GameModeSelector()}
              {AssistanceSelector()}
            </div>
          </div>
        </div>
        {/* Launch button lives outside the scrolling area, so it is never clipped */}
        <div className="komaru-game-panel__footer flex-none border-t border-komaru-border bg-komaru-sbg px-4 py-3 md:px-6">
          <button
            type="button"
            data-testid="bot-start"
            onClick={() => handleChallengeBot(selectedBot)}
            disabled={!canStartGame || !!gameState}
            className="flex w-full items-center justify-center gap-3 rounded-xl bg-komaru-accent py-4 text-lg font-bold text-white shadow-lg shadow-komaru-accent/30 transition-all duration-200 hover:scale-[1.02] hover:bg-komaru-accentDark active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100 md:py-5 md:text-xl"
          >
            <Play className="h-6 w-6" />
            <span>ИГРАТЬ</span>
            <Zap className="h-6 w-6" />
          </button>
        </div>
      </aside>
    )
  }, [selectedBot, quote, getRatingInfo, handleChallengeBot, selectedTimeControl, selectedColor, selectedStockfishLevel, gameState, gameOver, handleSelectBot, localBotEngine, gameMode, chess960Fen, customFen, customFenValidation, modeExpanded, timeControlsExpanded, assistExpanded, assistSettings, selectedStartFen, canStartGame])

  const setupPreviewGame = useMemo(() => createChessGame(selectedStartFen, { chess960: gameMode === 'chess960' }), [selectedStartFen, gameMode])

  // Main Bot Selection View (Left Column)
  const BotSelectionView = useMemo(() => {
    if (gameState || gameOver) return null

    return (
      <div className="w-full min-w-0 space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-komaru-text flex items-center gap-3">
              <Bot className="w-7 h-7 text-komaru-text" />
              Игра против ботов
            </h1>
            <p className="text-komaru-textMuted mt-1">Выберите соперника: мастера, стримеры и 20 уровней движка</p>
          </div>
          <div className="hidden sm:flex items-center gap-2 px-4 py-2 bg-komaru-bg border border-komaru-border rounded-lg">
            <Shield className="w-4 h-4 text-komaru-text" />
            <span className="text-sm font-medium text-komaru-text">Нерейтинговые • Без изменений Эло</span>
          </div>
        </div>

        {selectedBot && (
          <section className="card space-y-4 p-4 md:p-6" data-testid="bot-setup-board">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-komaru-text">Предпросмотр партии</h2>
                <p className="text-sm text-komaru-textMuted">{selectedBot.name} · {selectedTimeControl.label} · {gameMode === 'chess960' ? 'Chess960' : gameMode === 'fen' ? 'Свой FEN' : 'Классика'}</p>
              </div>
              <button type="button" onClick={() => setSelectedBot(null)} className="btn-outline text-sm">Выбрать другого бота</button>
            </div>
            <div className="pointer-events-none flex justify-center">
              <ChessBoard
                game={setupPreviewGame}
                initialFen={selectedStartFen}
                chess960={gameMode === 'chess960'}
                gameDisabled
                timeControl={selectedTimeControl}
                whiteTime={selectedTimeControl.initial}
                blackTime={selectedTimeControl.initial}
                clockRunning={false}
                orientation={selectedColor === 'black' ? 'black' : 'white'}
                flipped={selectedColor === 'black'}
                showTimerSidebar={false}
                enableSounds={false}
                showCoords
              />
            </div>
          </section>
        )}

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
                <GrandmasterBadge key={bot.id} bot={bot} crowns={crownsByBot?.[bot.id] || 0} isSelected={selectedBot?.id === bot.id} onSelect={handleSelectBot} getRatingInfo={getRatingInfo} />
              ))}
            </div>
          </div>
        </div>

        {/* Other Celebrities Section */}
        {(CELEBRITY_BOTS.length > GRANDMASTER_BOTS.length) && (
          <div className="card overflow-hidden">
            <div className="p-4 border-b border-komaru-border">
              <h3 className="text-lg font-semibold text-komaru-text flex items-center gap-2">
                <Star className="w-5 h-5 text-komaru-text" />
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
            <CategoryAccordion key={category.id} crownsByBot={crownsByBot} category={category} isExpanded={expandedCategories.includes(category.id)} onToggle={toggleCategory} selectedBotId={selectedBot?.id} onSelect={handleSelectBot} getRatingInfo={getRatingInfo} />
          ))}
        </div>

        <section className="card space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-semibold text-komaru-text">Эксклюзивные боты за задачи</h3>
              <p className="text-sm text-komaru-textMuted">Каждые 5 решённых задач открывают одного следующего бота и один следующий набор фигур.</p>
            </div>
            <span className="rounded-full bg-komaru-accent/10 px-3 py-1 text-sm font-semibold text-komaru-text">{unlockedExclusiveCount}/{EXCLUSIVE_BOTS.length}</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {EXCLUSIVE_BOTS.map(bot => {
              const unlocked = bot.unlockAt <= puzzlesSolved
              const remaining = Math.max(0, bot.unlockAt - puzzlesSolved)
              const progress = unlocked ? 5 : remaining <= 5 ? 5 - remaining : 0
              return (
                <button key={bot.id} disabled={!unlocked} onClick={() => handleSelectBot(bot)} className={`bot-select-card relative rounded-xl border p-4 text-left transition-colors ${unlocked ? 'border-komaru-accent/50 bg-komaru-bg hover:border-komaru-accent' : 'cursor-not-allowed border-komaru-border bg-komaru-bg/60'}`}>
                  <div className="flex items-center gap-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-komaru-accent/30"><BotAvatar bot={bot} /></div>
                    <div className="min-w-0 flex-1">
                      <h4 className="truncate font-semibold text-komaru-text">{bot.name}</h4>
                      <p className="text-xs text-komaru-textMuted">{bot.rating} Эло</p>
                    </div>
                    {!unlocked && <Lock className="h-5 w-5 shrink-0 text-komaru-textMuted" />}
                    {unlocked && <span className="rounded-full bg-komaru-accent/10 px-2 py-1 text-xs text-komaru-text">Открыт</span>}
                  </div>
                  {!unlocked && <div className="mt-3">
                    <p className="text-xs text-komaru-textMuted">{remaining > 5 ? `Нужно решить ещё ${remaining} задач` : `Решено ${progress}/5 задач до следующей награды`}</p>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-komaru-border"><div className="h-full bg-komaru-accent transition-[width]" style={{ width: `${progress * 100 / 5}%` }} /></div>
                  </div>}
                </button>
              )
            })}
          </div>
        </section>

      </div>
    )
  }, [gameState, gameOver, selectedBot, socket, handleSelectBot, getRatingInfo, toggleCategory, expandedCategories, CATEGORIES, GRANDMASTER_BOTS, CELEBRITY_BOTS, puzzlesSolved, unlockedExclusiveCount, selectedTimeControl, gameMode, setupPreviewGame, selectedColor, crownsByBot])

  const activeGame = useMemo(() => {
    if (!gameState) return null
    const game = createChessGame(selectedStartFen, { chess960: gameMode === 'chess960' })
    for (const move of localBotEngine.game.history({ verbose: true })) {
      game.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) })
    }
    return game.fen() === gameState ? game : createChessGame(gameState, { chess960: gameMode === 'chess960' })
  }, [gameState, selectedStartFen, gameMode, localBotEngine.game])

  const startMoveNumber = Number(selectedStartFen.split(' ')[5]) || 1
  const startPlyOffset = selectedStartFen.split(' ')[1] === 'b' ? 1 : 0
  const plyOfEntry = useCallback((item) => (item.moveNumber - startMoveNumber) * 2 + (item.color === 'w' ? 0 : 1) - startPlyOffset, [startMoveNumber, startPlyOffset])
  const openingName = useMemo(() => {
    if (gameMode !== 'classic' || !activeGame) return ''
    const sans = activeGame.history()
    let name = ''
    for (let count = 1; count <= Math.min(sans.length, 12); count += 1) {
      const found = matchOpening(sans.slice(0, count))
      if (!found) break
      name = found.name
    }
    return name
  }, [activeGame, gameMode])
  const qualityByPly = useMemo(() => {
    const map = {}
    for (const item of moveComments) map[plyOfEntry(item)] = item.quality
    return map
  }, [moveComments, plyOfEntry])

  useEffect(() => { setManualHint([]) }, [gameState, gameOver])

  // "Отменить": takes back the bot's reply and the player's own move (or just the player's move while the bot is thinking).
  const handleUndo = useCallback(() => {
    if (!activeGame || gameOver) return
    const sans = localBotEngine.game.history()
    const remove = activeGame.turn() === myColor ? 2 : 1
    if (sans.length < remove) return
    const keep = sans.slice(0, sans.length - remove)
    const replay = createChessGame(selectedStartFen, { chess960: gameMode === 'chess960' })
    try { for (const san of keep) replay.move(san) } catch { return }
    assistUsedRef.current.undos += 1
    setAssistCount(assistUsedRef.current.undos + assistUsedRef.current.hints)
    sanLogRef.current = keep
    setMoveComments(list => list.filter(item => plyOfEntry(item) < keep.length))
    setManualHint([])
    handleBoardMove(null, replay.fen(), null, keep, selectedStartFen)
  }, [activeGame, gameOver, localBotEngine, myColor, selectedStartFen, gameMode, plyOfEntry, handleBoardMove])

  // "Показать подсказку": one engine move arrow for the player; every press counts against the crowns.
  const handleHint = useCallback(() => {
    if (!activeGame || gameOver || thinking || activeGame.turn() !== myColor || manualHint.length) return
    const found = searchBotMove(activeGame, selectedBot, { maxDepth: 5, maxNodes: 120_000, maxTimeMs: 140, noiseCp: 0, randomMoves: false, disableOpeningBook: true, chess960: gameMode === 'chess960' })
    if (!found?.move) return
    assistUsedRef.current.hints += 1
    setAssistCount(assistUsedRef.current.undos + assistUsedRef.current.hints)
    setManualHint([{ from: found.move.from, to: found.move.to, color: '#22C55E' }])
  }, [activeGame, gameOver, thinking, myColor, manualHint, selectedBot, gameMode])

  const finishedSanMoves = useMemo(() => (showEndgameModal && gameOver ? localBotEngine.game.history() : []), [showEndgameModal, gameOver, localBotEngine.game])
  const isDefaultStart = selectedStartFen === new Chess().fen()
  const gameStats = useGameStats({
    active: showEndgameModal && gameOver && gameMode !== 'chess960',
    startFen: isDefaultStart ? null : selectedStartFen,
    sanMoves: finishedSanMoves,
    evaluate: (payload) => (evaluateMoveRef.current ? evaluateMoveRef.current(payload) : Promise.resolve(null)),
    resetKey: `${gameGenerationRef.current}:${finishedSanMoves.length}`,
  })

  // Archive the finished game, then add the accuracy once the move statistics are ready.
  useEffect(() => {
    if (!(showEndgameModal && gameOver) || archiveInfoRef.current.generation === gameGenerationRef.current) return
    const sanMoves = localBotEngine.game.history()
    if (!sanMoves.length) return
    let pgn = ''
    try { pgn = buildPgn({ startFen: isDefaultStart ? null : selectedStartFen, sanMoves, white: myColor === 'w' ? (user?.username || 'Вы') : selectedBot?.name, black: myColor === 'b' ? (user?.username || 'Вы') : selectedBot?.name }) } catch { pgn = '' }
    const id = `bot-${Date.now()}`
    archiveInfoRef.current = { generation: gameGenerationRef.current, id }
    saveArchiveEntry(user?.id || 'guest', {
      id, date: Date.now(), kind: 'bot', opponent: selectedBot?.name, opponentRating: selectedBot?.rating,
      outcome: result === 'draw' ? 'draw' : result === (myColor === 'w' ? 'white' : 'black') ? 'win' : 'loss',
      accuracy: null, timeControl: selectedTimeControl.label, startFen: isDefaultStart ? null : selectedStartFen, chess960: gameMode === 'chess960', pgn,
    })
  }, [showEndgameModal, gameOver])

  useEffect(() => {
    if (!gameStats.stats || !archiveInfoRef.current.id) return
    updateArchiveEntry(user?.id || 'guest', archiveInfoRef.current.id, { accuracy: gameStats.stats[myColor]?.accuracy ?? null })
  }, [gameStats.stats])

  useEffect(() => {
    if (!gameState || gameOver || !selectedBot || !activeGame) {
      setHintArrows([])
      setThreatArrows([])
      return
    }
    if (thinking || activeGame.turn() !== myColor) {
      setHintArrows([])
      setThreatArrows([])
      return
    }

    const chess960 = gameMode === 'chess960'
    if (assistSettings.evaluation || assistSettings.hints || assistSettings.moveLabels) {
      const result = searchBotMove(activeGame, selectedBot, { maxDepth: 5, maxNodes: 120_000, maxTimeMs: 90, noiseCp: 0, randomMoves: false, disableOpeningBook: true, chess960 })
      const whiteScore = (activeGame.turn() === 'w' ? result.score : -result.score) / 100
      setEvaluation({ score: whiteScore, depth: result.depth, nodes: result.nodes })
      
      
      setHintArrows(assistSettings.hints && result.move ? [{ from: result.move.from, to: result.move.to, color: '#22C55E' }] : [])
    } else {
      setEvaluation(null)
        setHintArrows([])
    }
    setThreatArrows(assistSettings.threats ? getThreatArrows(activeGame, chess960) : [])
  }, [gameState, gameOver, selectedBot, activeGame, thinking, myColor, gameMode, assistSettings.evaluation, assistSettings.hints, assistSettings.threats, assistSettings.moveLabels])

  // Active Game View (Full Width during game)
  const ActiveGameView = useMemo(() => {
    if (!gameState && !gameOver) return null
    if (!selectedBot) return null

    const ratingInfo = getRatingInfo(selectedBot.rating)

    const moveHistory = activeGame?.history() || []
    const playerToMove = activeGame?.turn() === myColor
    return (
      <div data-testid="active-bot-game" className="komaru-game-layout--game w-full game-screen">
        <section className="komaru-game-layout__board min-w-0 space-y-4">
        {/* Bot info bar: fixed slots so the board never jumps when the "thinking" status appears */}
        <div className="card flex min-h-[84px] flex-wrap items-center justify-between gap-x-4 gap-y-2 border-l-4 border-komaru-accent p-3" data-testid="bot-info-bar">
          <div className="flex min-w-0 items-center gap-3">
            <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full border-2 border-komaru-accent/40">
              <BotAvatar bot={selectedBot} className="rounded-full" />
            </div>
            <div className="min-w-0">
              <div className="flex min-w-0 items-center gap-2 whitespace-nowrap">
                <h3 className="truncate text-lg font-bold text-komaru-text">{selectedBot.name}</h3>
                <span className={`shrink-0 text-lg font-bold ${ratingInfo.color}`}>({selectedBot.rating})</span>
                {selectedBot.country && <CountryFlag code={selectedBot.country} className="h-4 w-6" />}
                <span data-testid="bot-thinking" aria-hidden={!thinking} className={`hidden w-28 shrink-0 items-center gap-1 text-sm text-komaru-text sm:flex ${thinking ? 'animate-pulse' : 'invisible'}`}>
                  <Bot className="h-4 w-4" />
                  Думает...
                </span>
              </div>
              <p className="truncate text-sm text-komaru-textMuted">{selectedBot.blurb}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button onClick={handleSwitchColor} disabled={gameOver || thinking} className="btn-outline text-sm"><RefreshCw className="mr-1 h-4 w-4" />Сменить цвет</button>
          </div>
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-6 xl:items-start">
          <ChessBoard
            game={activeGame}
            initialFen={selectedStartFen}
            onMove={handleBoardMove}
            onGameEnd={handleGameEnd}
            endState={gameOver && result ? { result, reason: endgameReason } : null}
            timeControl={selectedTimeControl}
            whiteTime={whiteTime}
            blackTime={blackTime}
            onTimeChange={handleTimeChange}
            clockRunning={clockRunning && !thinking}
            onClockRunningChange={handleClockRunningChange}
            orientation={myColor === 'w' ? 'white' : 'black'}
            flipped={myColor === 'b'}
            whiteName={myColor === 'w' ? (user?.username || 'Вы') : selectedBot.name}
            blackName={myColor === 'b' ? (user?.username || 'Вы') : selectedBot.name}
            whiteAvatar={myColor === 'w' ? user?.avatar : <BotPortrait bot={selectedBot} />}
            blackAvatar={myColor === 'b' ? user?.avatar : <BotPortrait bot={selectedBot} />}
            whiteFlag={myColor === 'w' ? user?.country : selectedBot.country}
            blackFlag={myColor === 'b' ? user?.country : selectedBot.country}
            whiteRating={myColor === 'w' ? user?.rating?.[selectedRatingMode] : selectedBot.rating}
            blackRating={myColor === 'b' ? user?.rating?.[selectedRatingMode] : selectedBot.rating}
            isOpponentTurn={thinking || (!!activeGame && activeGame.turn() !== myColor)}
            gameDisabled={gameOver}
            showTimerSidebar={selectedTimeControl.initial > 0}
            showCoords={true}
            chess960={gameMode === 'chess960'}
            evaluation={evaluation}
            showEvalBar={assistSettings.evaluation}
            threatArrows={assistSettings.threats ? threatArrows : []}
            hintArrows={[...(assistSettings.hints ? hintArrows : []), ...manualHint]}
            moveQualityBadge={assistSettings.moveLabels ? moveQuality : null}
          />
        </div>
        </section>
        <aside data-testid="active-bot-panel" className="komaru-game-panel gap-3">
          <div className="card flex shrink-0 items-start gap-3 p-3" data-testid="bot-coach-header">
            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-full border-2 border-komaru-accent/40"><BotPortrait bot={selectedBot} /></div>
            <div data-testid="bot-chat" className="relative min-w-0 flex-1 rounded-2xl rounded-tl-sm bg-white px-4 py-3 text-sm leading-snug text-slate-900 shadow-md">
              <span aria-hidden="true" className="absolute -left-1.5 top-4 h-3 w-3 rotate-45 bg-white" />
              <p className="break-words">{(assistSettings.chat && quote) || (thinking ? 'Думаю над ответом…' : playerToMove ? 'Твой ход!' : 'Жду хода.')}</p>
              {assistSettings.moveLabels && moveQuality?.comment && (
                <div className="mt-2 flex items-start gap-2 border-t border-slate-200 pt-2 text-xs text-slate-600">
                  <MoveBadge quality={moveQuality.quality} size={18} />
                  <p data-testid="bot-move-comment" className="min-w-0 break-words">{moveQuality.comment}</p>
                </div>
              )}
            </div>
          </div>
          <div className="komaru-game-panel__scroll min-h-0 flex-1 space-y-3">
            {assistSettings.evaluation && evaluation && (
              <div className="card flex items-center justify-between gap-3 p-3" data-testid="bot-evaluation">
                <div><p className="text-xs font-semibold uppercase tracking-wide text-komaru-textMuted">Оценка позиции</p><p className="mt-0.5 text-lg font-bold text-komaru-text">{evaluation.score >= 0 ? '+' : ''}{evaluation.score.toFixed(1)}</p></div>
                <span className="rounded-full bg-komaru-bg px-3 py-1 text-xs text-komaru-textMuted">Глубина {evaluation.depth || 0}</span>
              </div>
            )}
            <div className="card p-3" data-testid="bot-move-list">
              <div className="mb-2 flex items-start justify-between gap-3">
                <h4 className="shrink-0 font-semibold text-komaru-text">Ходы</h4>
                <span data-testid="bot-opening-name" className="min-w-0 text-right text-xs font-medium text-komaru-text">{openingName || (gameMode === 'classic' ? 'Дебют ещё не определён' : 'Нестандартная позиция')}</span>
              </div>
              {moveHistory.length ? (
                <div ref={(node) => { if (node) node.scrollTop = node.scrollHeight }} className="scrollbar-thin max-h-72 space-y-0.5 overflow-y-auto pr-1 lg:max-h-[28rem]">
                  {Array.from({ length: Math.ceil(moveHistory.length / 2) }, (_, pairIndex) => (
                    <div key={pairIndex} className="grid grid-cols-[2rem_1fr_1fr] items-center gap-1 rounded px-2 py-1 text-sm even:bg-komaru-bg/60">
                      <span className="text-komaru-textMuted">{pairIndex + 1}.</span>
                      {[0, 1].map(side => {
                        const ply = pairIndex * 2 + side
                        const san = moveHistory[ply]
                        return <span key={side} className="flex items-center gap-1.5 font-mono text-komaru-text">{san}{san && qualityByPly[ply] && <MoveBadge quality={qualityByPly[ply]} size={16} />}</span>
                      })}
                    </div>
                  ))}
                </div>
              ) : <p className="text-sm text-komaru-textMuted">Партия ещё не началась.</p>}
            </div>
          </div>
          <div className="card shrink-0 p-3" data-testid="bot-controls">
            {gameOver ? (
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className={`flex h-10 w-10 items-center justify-center rounded-full ${result === 'draw' ? 'bg-yellow-500/20' : result === (myColor === 'w' ? 'white' : 'black') ? 'bg-green-500/20' : 'bg-red-500/20'}`}>
                    {result === 'draw' ? <Star className="h-5 w-5 text-yellow-400" /> : result === (myColor === 'w' ? 'white' : 'black') ? <Zap className="h-5 w-5 text-green-400" /> : <X className="h-5 w-5 text-red-400" />}
                  </div>
                  <div>
                    <p className="font-bold text-komaru-text">{result === 'draw' ? 'Ничья!' : result === (myColor === 'w' ? 'white' : 'black') ? 'Победа!' : 'Поражение'}</p>
                    <p className="text-sm text-komaru-textMuted">vs {selectedBot.name} ({selectedBot.rating})</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={handleNewGame} className="btn-primary flex items-center justify-center gap-2"><RefreshCw className="h-4 w-4" />Новая игра</button>
                  <button onClick={handleChooseNewBot} className="btn-outline flex items-center justify-center gap-2"><Bot className="h-4 w-4" />Сменить бота</button>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-3">
                  <PanelAction icon={Flag} tip="Сдаться" tone="danger" onClick={handleResign} testId="bot-resign" />
                  <PanelAction icon={ArrowLeft} tip="Отменить" onClick={handleUndo} disabled={moveHistory.length < (playerToMove ? 2 : 1)} testId="bot-undo" />
                  <PanelAction icon={Lightbulb} tip="Показать подсказку" onClick={handleHint} disabled={!playerToMove || thinking || manualHint.length > 0} testId="bot-hint" />
                </div>
                <p data-testid="bot-crown-info" className="mt-2 flex items-center justify-center gap-1.5 text-xs text-komaru-textMuted">
                  Награда за победу: <CrownRow count={getCrownsForHelp(assistCount)} />{assistCount > 0 ? ` · помощь: ${assistCount}` : ''}
                </p>
              </>
            )}
          </div>
        </aside>
      </div>
    )
  }, [gameState, gameOver, selectedBot, selectedTimeControl, whiteTime, blackTime, clockRunning, myColor, thinking, botMove, result, getRatingInfo, handleSwitchColor, handleResign, handleNewGame, handleChooseNewBot, handleBoardMove, handleTimeChange, handleGameEnd, localBotEngine, quote, assistSettings, gameMode, selectedStartFen, activeGame, moveQuality, moveComments, evaluation, hintArrows, threatArrows, user, manualHint, assistCount, openingName, qualityByPly, handleUndo, handleHint])

  return (
    <div className="flex h-full w-full max-w-7xl flex-col gap-6 px-4 py-6 mx-auto">
      {gameState || gameOver ? ActiveGameView : (
        <div className={`grid min-w-0 items-start gap-6 ${selectedBot ? 'lg:grid-cols-[minmax(0,54fr)_minmax(0,46fr)]' : 'lg:grid-cols-1'}`}>
          <div className="min-w-0">{BotSelectionView}</div>
          {selectedBot && <div className="min-w-0 self-stretch">{RightSidebar}</div>}
        </div>
      )}

      {showEndgameModal && gameOver && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm komaru-endgame-backdrop" role="dialog" aria-modal="true" aria-labelledby="bot-endgame-title" data-testid="endgame-modal">
          <div className="card w-full max-w-lg space-y-5 border border-komaru-border p-6 shadow-2xl komaru-endgame-card">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-komaru-textMuted">{({ checkmate: 'Мат', stalemate: 'Пат', draw: 'Ничья', repetition: 'Повторение позиции', timeout: 'Время вышло', resignation: 'Сдача' })[endgameReason] || 'Партия завершена'}</p>
                <h2 id="bot-endgame-title" className="mt-1 text-2xl font-bold text-komaru-text">{result === 'draw' ? 'Ничья' : result === (myColor === 'w' ? 'white' : 'black') ? 'Победа!' : 'Поражение'}</h2>
                <p className="mt-1 text-sm text-komaru-textMuted">{selectedBot?.name} · {selectedTimeControl.label}</p>
              </div>
              <button type="button" onClick={() => setShowEndgameModal(false)} className="btn-ghost p-2" aria-label="Закрыть итог партии"><X className="h-5 w-5" /></button>
            </div>
            {assistSettings.chat && quote && <p className="rounded-xl bg-komaru-bg px-4 py-3 text-sm italic text-komaru-text">«{quote}»</p>}
            {lastCrowns > 0 && <div data-testid="earned-crowns" className="flex items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-sm font-semibold text-amber-300">Награда: <CrownRow count={lastCrowns} /></div>}
            {gameMode !== 'chess960' && <GameResultStats stats={gameStats.stats} progress={gameStats.progress} total={gameStats.total} playerColor={myColor} playerName={user?.username || 'Вы'} opponentName={selectedBot?.name || 'Бот'} />}
            <div className="grid gap-2 sm:grid-cols-3">
              <button type="button" data-testid="endgame-report" onClick={handleOpenAnalysis} className="btn-outline flex items-center justify-center gap-2 text-sm"><FileText className="h-4 w-4" />Отчёт о партии</button>
              <button type="button" data-testid="endgame-rematch" onClick={handleNewGame} className="btn-primary flex items-center justify-center gap-2 text-sm"><RefreshCw className="h-4 w-4" />Реванш</button>
              <button type="button" data-testid="endgame-new-bot" onClick={handleChooseNewBot} className="btn-outline flex items-center justify-center gap-2 text-sm"><Bot className="h-4 w-4" />Новый бот</button>
            </div>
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