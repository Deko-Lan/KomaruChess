import { useState, useCallback, useEffect, useMemo, useRef } from 'react'
import { Zap, Users, Clock, Search, X, RefreshCw, Bell, Shield, Star, UserPlus, MessageSquare, Link, Bot, GraduationCap, Trophy, Shuffle, Flame, Infinity as InfinityIcon, CalendarDays, FileText, Home, Puzzle } from 'lucide-react'
import CountryFlag from '../CountryFlag'
import GameResultStats from '../GameResultStats'
import { useGameStats } from '../../hooks/useGameStats.js'
import { useMoveEvaluator } from '../../hooks/useMoveEvaluator.js'
import { buildPgn } from '../../utils/gameStats.js'
import { touchDayStreak, getGameArchive, saveArchiveEntry, updateArchiveEntry, openGameInAnalysis } from '../../utils/playerHistory.js'
import ChessBoard from '../ChessBoard'
import BulletIcon from '../BulletIcon'
import { TIME_CONTROLS } from '../GameClock'
import { useAudio } from '../../hooks/useAudio'
import { Chess } from 'chess.js'
import { t, DEFAULT_LANGUAGE } from '../../locales/translations'
import { useAuth } from '../../context/AuthContext'
import { awardKomaruCoins } from '../../utils/komaruWallet.js'
import StreakFlame from '../StreakFlame'
import { getSavedPieceSet, getPieceAssetUrl } from '../../utils/pieceSets.js'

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

// Clipboard copy that also works on plain-HTTP pages and in older browsers.
async function copyTextToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const area = document.createElement('textarea')
      area.value = text
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      const copied = document.execCommand('copy')
      area.remove()
      return copied
    } catch {
      return false
    }
  }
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

const CORRESPONDENCE_CONTROLS = [
  { id: 'correspondence-1d', labelKey: 'correspondence1Day', initial: 86400, increment: 0, category: 'correspondence' },
  { id: 'correspondence-3d', labelKey: 'correspondence3Days', initial: 259200, increment: 0, category: 'correspondence' },
  { id: 'correspondence-7d', labelKey: 'correspondence7Days', initial: 604800, increment: 0, category: 'correspondence' },
]

const makeControl = (id, category, minutes, increment) => ({ id, category, minutes, initial: minutes * 60, increment, label: increment ? `${minutes}+${increment}` : `${minutes} мин.` })

// Chess.com-style grouping of time controls.
const TIME_CONTROL_GROUPS = [
  { id: 'untimed', ru: 'Без таймера', en: 'No timer', color: 'text-komaru-textMuted', controls: [{ id: 'untimed', untimed: true, label: '∞', initial: 999999, increment: 0, category: 'classical' }] },
  { id: 'bullet', labelKey: 'bullet', color: 'text-red-500', controls: [makeControl('bullet-1', 'bullet', 1, 0), makeControl('bullet-1-1', 'bullet', 1, 1), makeControl('bullet-2-1', 'bullet', 2, 1)] },
  { id: 'blitz', labelKey: 'blitz', color: 'text-orange-500', controls: [makeControl('blitz-3', 'blitz', 3, 0), makeControl('blitz-3-2', 'blitz', 3, 2), makeControl('blitz-5', 'blitz', 5, 0), makeControl('blitz-5-5', 'blitz', 5, 5)] },
  { id: 'rapid', labelKey: 'rapid', color: 'text-green-600', controls: [makeControl('rapid-10', 'rapid', 10, 0), makeControl('rapid-10-5', 'rapid', 10, 5), makeControl('rapid-15-10', 'rapid', 15, 10), makeControl('rapid-20', 'rapid', 20, 0), makeControl('rapid-30', 'classical', 30, 0), makeControl('rapid-60', 'classical', 60, 0)] },
  { id: 'daily', ru: 'Заочные', en: 'Daily', color: 'text-sky-500', controls: CORRESPONDENCE_CONTROLS },
]
const OPEN_GROUPS = TIME_CONTROL_GROUPS.filter(group => group.id !== 'daily')
const DAILY_GROUPS = TIME_CONTROL_GROUPS.filter(group => group.id === 'daily')
const QUICK_START_CONTROLS = OPEN_GROUPS.flatMap(group => group.controls)
const DEFAULT_CONTROL = QUICK_START_CONTROLS.find(control => control.id === 'blitz-5')

const DATE_FORMAT = { day: 'numeric', month: 'short' }

// Decorative but real-looking starting position preview used on the Play hero.
function PlayBoardPreview() {
  const [pieceSet] = useState(() => getSavedPieceSet())
  const [hover, setHover] = useState(null)
  const pieces = useMemo(() => {
    const back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r']
    const map = {}
    for (let file = 0; file < 8; file += 1) {
      map[`${file},0`] = `b${back[file].toUpperCase()}`
      map[`${file},1`] = 'bP'
      map[`${file},6`] = 'wP'
      map[`${file},7`] = `w${back[file].toUpperCase()}`
    }
    return map
  }, [])
  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
  return (
    <div className="komaru-board-preview" aria-hidden="true">
      <div className="grid h-full w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-2xl border-4 border-slate-950/60 shadow-2xl">
        {Array.from({ length: 64 }, (_, index) => {
          const file = index % 8
          const rank = Math.floor(index / 8)
          const dark = (file + rank) % 2 === 1
          const key = `${file},${rank}`
          const piece = pieces[key]
          const isLit = hover === key
          return (
            <div
              key={key}
              onMouseEnter={() => setHover(key)}
              onMouseLeave={() => setHover(current => (current === key ? null : current))}
              className="relative flex aspect-square items-center justify-center transition-colors duration-150"
              style={{
                backgroundColor: dark ? 'var(--komaru-board-dark, #0284C7)' : 'var(--komaru-board-light, #E0F2FE)',
                boxShadow: isLit ? 'inset 0 0 0 999px rgba(255,255,255,0.12)' : undefined,
              }}
            >
              {piece && (
                <img
                  src={getPieceAssetUrl(pieceSet, piece)}
                  alt=""
                  draggable="false"
                  className="pointer-events-none h-[86%] w-[86%] select-none object-contain drop-shadow-[0_2px_2px_rgba(0,0,0,0.35)] transition-transform duration-200"
                  style={{ transform: isLit ? 'scale(1.06)' : undefined }}
                />
              )}
              {rank === 7 && <span className="pointer-events-none absolute bottom-0.5 right-1 text-[9px] font-bold opacity-60" style={{ color: dark ? 'var(--komaru-board-light, #E0F2FE)' : 'var(--komaru-board-dark, #0284C7)' }}>{files[file]}</span>}
              {file === 0 && <span className="pointer-events-none absolute left-1 top-0.5 text-[9px] font-bold opacity-60" style={{ color: dark ? 'var(--komaru-board-light, #E0F2FE)' : 'var(--komaru-board-dark, #0284C7)' }}>{8 - rank}</span>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function PlayHome({ user, lang, streak, archive, cards, onReport, onDailyPuzzle }) {
  const isRu = lang === 'ru'
  const hot = streak >= 3
  const outcomeChip = {
    win: { label: isRu ? 'Победа' : 'Win', cls: 'bg-green-500/15 text-green-400' },
    loss: { label: isRu ? 'Поражение' : 'Loss', cls: 'bg-red-500/15 text-red-400' },
    draw: { label: isRu ? 'Ничья' : 'Draw', cls: 'bg-yellow-500/15 text-yellow-400' },
  }
  return (
    <div data-testid="play-home" className="space-y-6">
      {/* Profile + streak header */}
      <div className="card flex flex-wrap items-center justify-between gap-4 p-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-komaru-border bg-komaru-accent/15 text-lg font-bold text-komaru-accent">
            {String(user?.username || '?').slice(0, 1).toUpperCase()}
            {typeof user?.avatar === 'string' && user.avatar && <img src={user.avatar} alt="" className="absolute inset-0 h-full w-full object-cover" onError={event => { event.currentTarget.remove() }} />}
          </span>
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2 whitespace-nowrap text-lg font-bold text-komaru-text">
              <span className="truncate">{user?.username || (isRu ? 'Гость' : 'Guest')}</span>
              {user?.country && <CountryFlag code={user.country} className="h-4 w-6" />}
            </div>
            <p className="text-xs text-komaru-textMuted">{isRu ? 'Добро пожаловать в KomaruChess' : 'Welcome to KomaruChess'}</p>
          </div>
        </div>
        <div
          data-testid="day-streak"
          data-streak={streak}
          data-hot={hot}
          title={isRu ? 'Серия дней подряд' : 'Daily streak'}
          className={`flex items-center gap-2.5 rounded-2xl border px-4 py-2 text-sm font-bold ${hot ? 'border-orange-400/60 bg-orange-500/15 text-orange-400 shadow-[0_0_18px_rgba(251,146,60,0.35)]' : 'border-komaru-border bg-komaru-bg text-komaru-textMuted'}`}
        >
          {streak >= 3 ? <StreakFlame days={streak} /> : <Flame className={`h-5 w-5 ${hot ? 'animate-pulse text-orange-400' : ''}`} fill={hot ? 'currentColor' : 'none'} />}
          <span className="flex flex-col leading-tight">
            <span className="text-base">{streak}</span>
            <span className="text-[11px] font-medium opacity-80">{isRu ? (streak % 10 === 1 && streak % 100 !== 11 ? 'день подряд' : streak % 10 >= 2 && streak % 10 <= 4 && (streak % 100 < 12 || streak % 100 > 14) ? 'дня подряд' : 'дней подряд') : (streak === 1 ? 'day streak' : 'days streak')}</span>
          </span>
        </div>
      </div>

      {/* Hero: live board preview + mode cards */}
      <div className="komaru-play-home">
        <section className="komaru-play-home__preview card flex flex-col gap-5 p-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-komaru-accent">KomaruChess</p>
            <h1 className="komaru-play-hero-title mt-2 text-komaru-text">{isRu ? 'Играйте в шахматы. Онлайн и с ботами.' : 'Play chess. Online and vs bots.'}</h1>
            <p className="mt-2 text-sm text-komaru-textMuted">{isRu ? 'Крупная доска, честная оценка ходов, боты на любой уровень и живые партии с друзьями.' : 'A large board, honest move review, bots for every level and live games with friends.'}</p>
          </div>
          <PlayBoardPreview />
        </section>

        <section className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {cards.map(card => {
              const CardIcon = card.icon
              return (
                <button
                  key={card.id}
                  type="button"
                  data-testid={`play-mode-${card.id}`}
                  onClick={card.onClick}
                  className="komaru-mode-card group relative flex items-center gap-4 p-5 text-left"
                >
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-komaru-accent/15 text-komaru-accent transition-transform duration-200 group-hover:scale-105"><CardIcon className="h-7 w-7" /></span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 text-lg font-bold text-komaru-text">{card.title}{card.soon && <span className="rounded-full bg-komaru-accent/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-komaru-accent">{isRu ? 'скоро' : 'soon'}</span>}</span>
                    <span className="mt-0.5 block text-sm text-komaru-textMuted">{card.description}</span>
                  </span>
                </button>
              )
            })}
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_17rem]">
            <section data-testid="game-archive" className="card overflow-hidden">
              <div className="border-b border-komaru-border p-4"><h2 className="font-semibold text-komaru-text">{isRu ? 'Архив партий' : 'Game archive'}</h2></div>
              {archive.length ? (
                <ul className="divide-y divide-komaru-border/60">
                  {archive.slice(0, 8).map(item => {
                    const chip = outcomeChip[item.outcome] || outcomeChip.draw
                    return (
                      <li key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${chip.cls}`}>{chip.label}</span>
                        <span className="min-w-0 flex-1 truncate font-medium text-komaru-text">{item.opponent || (isRu ? 'Соперник' : 'Opponent')}{item.opponentRating ? ` (${item.opponentRating})` : ''}</span>
                        <span className="text-komaru-textMuted">{isRu ? 'Точность' : 'Accuracy'}: {item.accuracy != null ? `${Number(item.accuracy).toFixed(1)}%` : '—'}</span>
                        <span className="text-komaru-textMuted">{new Date(item.date).toLocaleDateString(lang, DATE_FORMAT)}</span>
                        <button type="button" disabled={!item.pgn} onClick={() => onReport(item)} className="btn-outline px-3 py-1.5 text-xs"><FileText className="mr-1 inline h-3.5 w-3.5" />{isRu ? 'Отчёт' : 'Report'}</button>
                      </li>
                    )
                  })}
                </ul>
              ) : <p className="p-6 text-center text-sm text-komaru-textMuted">{isRu ? 'Здесь появятся ваши сыгранные партии с точностью и отчётом.' : 'Your finished games will appear here.'}</p>}
            </section>
            <section data-testid="daily-puzzle-card" className="card flex flex-col justify-between gap-4 p-5">
              <div>
                <h2 className="flex items-center gap-2 font-semibold text-komaru-text"><CalendarDays className="h-5 w-5 text-komaru-accent" />{isRu ? 'Задача дня' : 'Daily puzzle'}</h2>
                <p className="mt-2 text-sm text-komaru-textMuted">{isRu ? 'Новая тактическая задача каждый день. Решите её, чтобы продлить серию.' : 'A new tactic every day.'}</p>
              </div>
              <button type="button" onClick={onDailyPuzzle} className="btn-primary flex items-center justify-center gap-2"><Puzzle className="h-4 w-4" />{isRu ? 'Решить' : 'Solve'}</button>
            </section>
          </div>
        </section>
      </div>
    </div>
  )
}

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
      return requestedTab === 'friend' ? 'friend' : 'home'
    } catch {
      return 'home'
    }
  })
  const [selectedTimeControl, setSelectedTimeControl] = useState(DEFAULT_CONTROL)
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

  // Lock the page scroll while an online game is running.
  useEffect(() => {
    document.body.classList.toggle('game-locked', !!gameId)
    return () => document.body.classList.remove('game-locked')
  }, [gameId])
  const [whiteTime, setWhiteTime] = useState(selectedTimeControl.initial)
  const [blackTime, setBlackTime] = useState(selectedTimeControl.initial)
  const [clockRunning, setClockRunning] = useState(false)
  const [myColor, setMyColor] = useState('w')
  const [endReason, setEndReason] = useState(null)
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
  const [streak] = useState(() => touchDayStreak(user?.id || 'guest'))
  const [archive, setArchive] = useState(() => getGameArchive(user?.id || 'guest'))
  const [showResult, setShowResult] = useState(false)
  const [rematchSent, setRematchSent] = useState(false)
  const archiveInfoRef = useRef({ gameId: null, id: null })
  const evaluateMove = useMoveEvaluator()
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
  const getTimeControlsForTab = (tab) => (tab === 'correspondence' ? CORRESPONDENCE_CONTROLS : QUICK_START_CONTROLS)
  const getDefaultControl = (tab) => (tab === 'correspondence' ? CORRESPONDENCE_CONTROLS[0] : DEFAULT_CONTROL)

  const getTimeControlLabel = (control) => {
    if (control.untimed) return lang === 'ru' ? 'Без таймера' : 'No timer'
    if (control.labelKey) return t(control.labelKey, lang)
    if (control.minutes && !control.increment) return `${control.minutes} ${lang === 'ru' ? 'мин.' : 'min'}`
    return control.label
  }

  // When tab changes, reset to first time control of that tab
  useEffect(() => {
    setSelectedTimeControl(getDefaultControl(selectedTab))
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
      setEndReason(data.reason || null)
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
      copyTextToClipboard(url).then(copied => {
        const russian = (languageRef.current || 'ru') === 'ru'
        const message = copied
          ? (russian ? 'Ссылка скопирована в буфер обмена!' : 'Link copied to the clipboard!')
          : (russian ? 'Ссылка создана. Скопируйте её из поля ниже.' : 'Link created. Copy it from the field below.')
        setNotifications(previous => [...previous, { id: Date.now(), type: 'info', message }])
      })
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

  const notifyOffline = useCallback(() => {
    const message = lang === 'ru'
      ? 'Нет соединения с сервером. Проверьте подключение и попробуйте снова.'
      : 'No server connection. Check your connection and try again.'
    setNotifications(prev => [...prev, { id: Date.now(), type: 'error', message }])
  }, [lang])

  const handleSearch = useCallback(() => {
    if (searching) return
    if (!socket?.connected) {
      notifyOffline()
      return
    }
    setSearching(true)
    socket.emit('findMatch', { timeControl: selectedTimeControl })
  }, [socket, searching, selectedTimeControl, notifyOffline])

  const handleCreateFriendInvite = useCallback(() => {
    if (!selectedTimeControl) return
    if (!socket?.connected) {
      notifyOffline()
      return
    }
    setInviteUrl('')
    socket.emit('challenge:create', { timeControl: selectedTimeControl })
  }, [socket, selectedTimeControl, notifyOffline])

  const handleCancelSearch = useCallback(() => {
    if (!searching) return
    if (socket?.connected) socket.emit('cancelSearch', lang)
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
    setEndReason(data.reason || null)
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

  const showHome = selectedTab === 'home' && !gameId && !searching
  const isRu = lang === 'ru'
  const handleDailyPuzzle = () => {
    try { sessionStorage.setItem('komaru_puzzles_mode', 'daily') } catch {}
    onNavigate?.('puzzles')
  }
  const handleArchiveReport = (item) => {
    openGameInAnalysis({ pgn: item.pgn, startFen: item.startFen, chess960: item.chess960 })
    onNavigate?.('analysis')
  }
  const homeCards = [
    { id: 'online', icon: Zap, title: isRu ? 'Играть по сети' : 'Play online', description: isRu ? 'Быстрый подбор соперника по рейтингу' : 'Quick match by rating', onClick: () => setSelectedTab('quick') },
    { id: 'bots', icon: Bot, title: isRu ? 'Боты' : 'Bots', description: isRu ? 'Боты от новичка до гроссмейстера и Stockfish' : 'From beginner to grandmaster and Stockfish', onClick: () => onNavigate?.('bots') },
    { id: 'coach', icon: GraduationCap, title: isRu ? 'Играть с тренером' : 'Play with a coach', description: isRu ? 'Партия с подсказками и разбором ходов' : 'A game with hints and move reviews', onClick: () => {
      try { sessionStorage.setItem('komaru_learn_module', 'coach') } catch {}
      onNavigate?.('learn')
      window.dispatchEvent(new CustomEvent('komaru:learn-module', { detail: 'coach' }))
    } },
    { id: 'friend', icon: UserPlus, title: isRu ? 'Играть с другом' : 'Play a friend', description: isRu ? 'Создайте ссылку-приглашение' : 'Create an invite link', onClick: () => setSelectedTab('friend') },
    { id: 'tournaments', icon: Trophy, title: isRu ? 'Турниры' : 'Tournaments', soon: true, description: isRu ? 'Открытые вызовы в зале ожидания, турниры скоро' : 'Open challenges now, tournaments soon', onClick: () => {
      setSelectedTab('lobby')
      addNotification?.({ type: 'info', message: isRu ? 'Турниры скоро появятся. Пока можно принять открытый вызов.' : 'Tournaments are coming soon.' })
    } },
    { id: 'variants', icon: Shuffle, title: isRu ? 'Варианты шахмат' : 'Chess variants', description: isRu ? 'Шахматы Фишера (Chess960) и своя позиция' : 'Chess960 and custom positions', onClick: () => {
      try { sessionStorage.setItem('komaru_bot_mode', 'chess960') } catch {}
      onNavigate?.('bots')
    } },
  ]

  // Result dialog, move statistics and archive for finished online games.
  const finishedMoves = useMemo(() => (showResult && gameOver ? gameMoves : []), [showResult, gameOver, gameMoves])
  const gameStats = useGameStats({ active: showResult && gameOver && !!finishedMoves.length, startFen: null, sanMoves: finishedMoves, evaluate: evaluateMove, resetKey: `${gameId}:${finishedMoves.length}` })
  useEffect(() => {
    if (!gameOver || !gameId) return
    setShowResult(true)
    setRematchSent(false)
    if (archiveInfoRef.current.gameId === gameId || !gameMoves.length) return
    let pgn = ''
    try { pgn = buildPgn({ startFen: null, sanMoves: gameMoves, white: myColor === 'w' ? (user?.username || 'Вы') : (opponent?.name || 'Соперник'), black: myColor === 'b' ? (user?.username || 'Вы') : (opponent?.name || 'Соперник') }) } catch { pgn = '' }
    const id = `online-${gameId}`
    archiveInfoRef.current = { gameId, id }
    setArchive(saveArchiveEntry(user?.id || 'guest', { id, date: Date.now(), kind: 'online', opponent: opponent?.name, opponentRating: opponentRatingForControl, outcome: result === 'draw' ? 'draw' : result === myColor ? 'win' : 'loss', accuracy: null, timeControl: selectedTimeControl.label, startFen: null, chess960: false, pgn }))
  }, [gameOver, gameId])
  useEffect(() => {
    if (!gameStats.stats || !archiveInfoRef.current.id) return
    updateArchiveEntry(user?.id || 'guest', archiveInfoRef.current.id, { accuracy: gameStats.stats[myColor]?.accuracy ?? null })
    setArchive(getGameArchive(user?.id || 'guest'))
  }, [gameStats.stats])
  useEffect(() => { if (!gameId) setShowResult(false) }, [gameId])
  const pendingRematch = notifications.find(item => item.type === 'rematch')
  const handleResultRematch = () => {
    if (pendingRematch) { handleAcceptRematch(pendingRematch); return }
    setRematchSent(true)
    handleRematch()
  }
  const handleResultReport = () => {
    let pgn = ''
    try { pgn = buildPgn({ startFen: null, sanMoves: gameMoves }) } catch { pgn = '' }
    if (!pgn) return
    openGameInAnalysis({ pgn })
    setShowResult(false)
    onNavigate?.('analysis')
  }
  const handleResultNewGame = () => { setShowResult(false); setGameId(null); setOpponent(null); setSelectedTab('quick') }

  return (
    <div data-testid="play-view" className="flex flex-col h-full w-full max-w-7xl mx-auto px-4 py-6 gap-6 min-h-[calc(100vh-64px)]">
      {showHome && <PlayHome user={user} lang={lang} streak={streak} archive={archive} cards={homeCards} onReport={handleArchiveReport} onDailyPuzzle={handleDailyPuzzle} />}

      {/* Header */}
      {!showHome && (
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
      )}

      {/* Time Control Section with Tabs and grouped time controls */}
      {!gameId && !showHome && (
      <div className="card">
        {/* Tabs: Quick Start, Lobby, Play with Friend */}
        <div className="flex gap-1 mb-4 border-b border-komaru-border">
          {[
            { id: 'home', label: lang === 'ru' ? 'Главная' : 'Home', icon: Home },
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
                  setSelectedTimeControl(getDefaultControl(tab.id))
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

        {selectedTab !== 'lobby' && (
          <div className="space-y-4" data-testid="play-time-groups">
            {(selectedTab === 'correspondence' ? DAILY_GROUPS : OPEN_GROUPS).map(group => (
              <div key={group.id}>
                <div className="mb-2 flex items-center gap-2">
                  {group.id === 'bullet' ? <BulletIcon className={`h-4 w-4 ${group.color}`} /> : group.id === 'untimed' ? <InfinityIcon className={`h-4 w-4 ${group.color}`} /> : group.id === 'daily' ? <CalendarDays className={`h-4 w-4 ${group.color}`} /> : group.id === 'blitz' ? <Zap className={`h-4 w-4 ${group.color}`} /> : <Clock className={`h-4 w-4 ${group.color}`} />}
                  <span className={`text-xs font-semibold uppercase tracking-wider ${group.color}`}>{group.labelKey ? t(group.labelKey, lang) : (lang === 'ru' ? group.ru : group.en)}</span>
                  <div className="h-px flex-1 bg-komaru-border" />
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                  {group.controls.map(tc => (
                    <button
                      key={tc.id}
                      data-testid={`play-time-control-${tc.id}`}
                      onClick={() => !searching && !gameId && setSelectedTimeControl(tc)}
                      disabled={searching || gameId}
                      className={`rounded-lg border px-3 py-3 text-center text-base font-bold transition-all duration-200 ${selectedTimeControl.id === tc.id ? 'border-komaru-accent bg-komaru-accent/10 text-komaru-accent' : 'border-komaru-border bg-komaru-bg text-komaru-text hover:border-komaru-accent/50'} ${(searching || gameId) ? 'cursor-not-allowed opacity-50' : ''}`}
                    >
                      {getTimeControlLabel(tc)}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {selectedTab === 'lobby' && !searching && !gameId && (
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-komaru-border p-4">
            <div><h2 className="font-semibold text-komaru-text">{t('openChallenges', lang)}</h2><p className="text-xs text-komaru-textMuted">{t('acceptToStartGame', lang)}</p></div>
            <div className="flex flex-wrap items-center gap-2">
              <select data-testid="lobby-control" value={selectedTimeControl.id} onChange={event => setSelectedTimeControl(QUICK_START_CONTROLS.find(control => control.id === event.target.value) || DEFAULT_CONTROL)} className="input-field w-auto py-2 text-sm">
                {QUICK_START_CONTROLS.map(control => <option key={control.id} value={control.id}>{getTimeControlLabel(control)}</option>)}
              </select>
              <button data-testid="lobby-create" className="btn-primary px-3 py-2 text-sm" onClick={handleCreateFriendInvite}>{lang === 'ru' ? 'Создать вызов' : 'Create challenge'}</button>
              <button className="btn-outline px-3 py-2 text-sm" onClick={() => { if (!socket?.connected) { notifyOffline(); return } socket.emit('challenge:list') }}>{t('refreshList', lang)}</button>
            </div>
          </div>
          {openChallenges.length ? (
            <div className="overflow-x-auto"><table className="w-full min-w-[34rem] text-left"><thead><tr className="border-b border-komaru-border text-xs uppercase text-komaru-textMuted"><th className="p-3">{t('playerLabel', lang)}</th><th className="p-3">{t('timeControlLabel', lang)}</th><th className="p-3">{t('createdLabel', lang)}</th><th className="p-3 text-right">{t('actionLabel', lang)}</th></tr></thead><tbody>{openChallenges.map(challenge => <tr key={challenge.inviteId} className="border-b border-komaru-border/60"><td className="p-3 text-komaru-text">{challenge.username}</td><td className="p-3 font-mono text-komaru-textMuted">{challenge.timeControl?.label || '—'}</td><td className="p-3 text-sm text-komaru-textMuted">{new Date(challenge.createdAt).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })}</td><td className="p-3 text-right"><button className="btn-primary px-3 py-2 text-sm" onClick={() => { if (!socket?.connected) { notifyOffline(); return } socket.emit('challenge:join', { inviteId: challenge.inviteId }) }}>{t('accept', lang)}</button></td></tr>)}</tbody></table></div>
          ) : <p data-testid="lobby-empty" className="p-6 text-center text-sm text-komaru-textMuted">{t('noOpenChallenges', lang)}</p>}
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
        <div className="komaru-game-layout--game game-screen" data-testid="play-active-layout">
          <section data-testid="play-board-panel" className="komaru-game-layout__board">
            <ChessBoard
              game={activeGame || undefined}
              onMove={handleBoardMove}
              onGameEnd={handleGameEnd}
              endState={gameOver && result ? { result: result === 'w' ? 'white' : result === 'b' ? 'black' : 'draw', reason: /resign/i.test(endReason || '') ? 'resignation' : /time/i.test(endReason || '') ? 'timeout' : endReason === 'checkmate' || activeGame?.isCheckmate?.() ? 'checkmate' : 'resignation' } : null}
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
      ) : (selectedTab === 'home' || selectedTab === 'lobby') ? null : (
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
              className="btn-primary flex-1 flex items-center justify-center gap-2 py-4 text-lg font-semibold"
            >
              <Zap className="w-5 h-5" />
              {t('findGameLabel', lang, { label: getTimeControlLabel(selectedTimeControl) })}
            </button>
            {['friend', 'correspondence'].includes(selectedTab) && (
              <button onClick={handleCreateFriendInvite} className="btn-outline flex-1 flex items-center justify-center gap-2 py-4 font-semibold">
                <Link className="w-5 h-5" /> {t('createInvite', lang)}
              </button>
            )}
          </div>
          {inviteUrl && ['friend', 'correspondence'].includes(selectedTab) && <input readOnly value={inviteUrl} onClick={(event) => event.currentTarget.select()} className="input-field max-w-lg mt-3" aria-label={t('createInvite', lang)} />}
          <p className="text-xs text-komaru-textDim mt-4 text-center">
            {socket ? t('connectedToServer', lang) : t('connecting', lang)}
          </p>
        </div>
      )}

      {showResult && gameOver && gameId && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm komaru-endgame-backdrop" role="dialog" aria-modal="true" aria-labelledby="online-endgame-title" data-testid="endgame-modal">
          <div className="card w-full max-w-lg space-y-5 border border-komaru-border p-6 shadow-2xl komaru-endgame-card">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="online-endgame-title" className="text-2xl font-bold text-komaru-text">{result === 'draw' ? 'Ничья' : result === myColor ? 'Победа!' : 'Поражение'}</h2>
                <p className="mt-1 text-sm text-komaru-textMuted">{opponent?.name || 'Соперник'} · {getTimeControlLabel(selectedTimeControl)}</p>
              </div>
              <button type="button" onClick={() => setShowResult(false)} className="btn-ghost p-2" aria-label="Закрыть итог партии"><X className="h-5 w-5" /></button>
            </div>
            <GameResultStats stats={gameStats.stats} progress={gameStats.progress} total={gameStats.total} playerColor={myColor} playerName={user?.username || 'Вы'} opponentName={opponent?.name || 'Соперник'} />
            <div className="grid gap-2 sm:grid-cols-3">
              <button type="button" data-testid="endgame-rematch" onClick={handleResultRematch} disabled={rematchSent && !pendingRematch} className="btn-primary flex items-center justify-center gap-2 text-sm"><RefreshCw className="h-4 w-4" />{pendingRematch ? 'Принять реванш' : rematchSent ? 'Запрос отправлен' : 'Реванш'}</button>
              <button type="button" data-testid="endgame-new-game" onClick={handleResultNewGame} className="btn-outline flex items-center justify-center gap-2 text-sm"><Search className="h-4 w-4" />Новая игра</button>
              <button type="button" data-testid="endgame-report" onClick={handleResultReport} disabled={!gameMoves.length} className="btn-outline flex items-center justify-center gap-2 text-sm"><FileText className="h-4 w-4" />Отчёт о партии</button>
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