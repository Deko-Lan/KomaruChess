import { useState, useCallback, useEffect, useMemo, useRef } from 'react'
import { Puzzle, Zap, Star, RotateCw, SkipForward, X, Check, X as XIcon, Target, Flame, Brain, Trophy as TrophyIcon, CalendarDays, Crown } from 'lucide-react'
import ChessBoard from '../ChessBoard'
import DailyPuzzlePanel from '../puzzles/DailyPuzzlePanel'
import SoloChess from '../puzzles/SoloChess'
import { useAudio } from '../../hooks/useAudio'
import { Chess } from 'chess.js'
import { t as translate } from '../../locales/translations'
import { useAuth } from '../../context/AuthContext'
import { awardKomaruCoins } from '../../utils/komaruWallet'
import { getDailyPuzzleForDate, getLocalDateKey, getRushDurationSeconds, readRushHighScores, survivalRunIsOver, writeRushHighScores } from '../../utils/puzzleModes'
import { EXCLUSIVE_BOTS } from '../../utils/chess'
import { EXCLUSIVE_PIECE_SETS, PUZZLES_PER_REWARD } from '../../utils/pieceSets'
import { EASY_PUZZLES } from '../../utils/easyPuzzles'

// Harder puzzles; the easy ones come first in PUZZLES.
const HARD_PUZZLES = [
  {
    id: 1,
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
    solution: ['Qxf7#'],
    rating: 800,
    themes: ['mate', 'oneMove'],
    title: 'Mate in 1',
  },
  {
    id: 2,
    fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 4 4',
    solution: ['Bxf7+', 'Kxf7', 'Ne5+'],
    rating: 1200,
    themes: ['sacrifice', 'fork'],
    title: 'Knight Fork',
  },
  {
    id: 3,
    fen: 'r2qk2r/ppp2ppp/2npbn2/3Np3/2B1P3/2P2N2/PP3PPP/R1BQ1RK1 w kq - 0 1',
    solution: ['Nxe5', 'Nxe5', 'Nxc7+'],
    rating: 1500,
    themes: ['tactic', 'discoveredAttack'],
    title: 'Discovered Attack',
  },
  {
    id: 4,
    fen: 'r1b2rk1/ppq2ppp/2n2n2/4p3/2BpP3/2P2N2/PP1Q1PPP/R1B2RK1 w - - 0 1',
    solution: ['Bxf7+', 'Kxf7', 'Ng5+'],
    rating: 1800,
    themes: ['sacrifice', 'check'],
    title: 'Bishop Sacrifice',
  },
  {
    id: 5,
    fen: 'r3k2r/ppp2ppp/2npbn2/3q4/3NP3/2P2N2/PP3PPP/R1BQ1RK1 w kq - 0 1',
    solution: ['exd5'],
    rating: 2000,
    themes: ['queen', 'capture'],
    title: 'Winning the Queen',
  },
  {
    id: 6,
    fen: 'r1bq1rk1/ppp2ppp/2np1n2/4p3/2B1P3/2P2N2/PP1Q1PPP/R1B2RK1 w - - 0 1',
    solution: ['Nxe5', 'Nxe5', 'Qxd6'],
    rating: 2200,
    themes: ['tactic', 'capture'],
    title: 'Queen Takes d6',
  },
]

const PUZZLES = [...EASY_PUZZLES, ...HARD_PUZZLES]

const PUZZLE_RUSH_PUZZLES = [
  { id: 101, fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', solution: ['Qxf7#'], rating: 600 },
  { id: 102, fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', solution: ['Nf3'], rating: 400 },
  { id: 103, fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', solution: ['Nf3'], rating: 400 },
  { id: 104, fen: 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', solution: ['exd5'], rating: 800 },
  { id: 105, fen: 'rnbqkb1r/pppppppp/5n2/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 1 2', solution: ['d4'], rating: 600 },
  { id: 106, fen: 'rnbqkbnr/ppp1pppp/8/3p4/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', solution: ['exd5'], rating: 1000 },
  { id: 107, fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', solution: ['Nxe5'], rating: 900 },
  { id: 108, fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', solution: ['Qxf7#'], rating: 800 },
  { id: 109, fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', solution: ['Nf3'], rating: 400 },
  { id: 110, fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', solution: ['Nf3'], rating: 400 },
]

const puzzleProgressKey = (userId) => `komaru_solved_puzzles:${userId || 'guest'}`
// Practice is limited to 5 solved puzzles per local day; the counter is stored with its date (YYYY-MM-DD).
export const DAILY_PUZZLE_LIMIT = 5
const dailyCountKey = (userId) => `komaru_puzzles_daily:${userId || 'guest'}`
function readDailyPuzzleCount(userId) {
  try {
    const stored = JSON.parse(localStorage.getItem(dailyCountKey(userId)) || 'null')
    return stored?.date === getLocalDateKey() && Number.isFinite(stored.count) ? Math.max(0, stored.count) : 0
  } catch { return 0 }
}
function bumpDailyPuzzleCount(userId) {
  const next = readDailyPuzzleCount(userId) + 1
  try { localStorage.setItem(dailyCountKey(userId), JSON.stringify({ date: getLocalDateKey(), count: next })) } catch {}
  return next
}
function formatCountdown(milliseconds) {
  const total = Math.max(0, Math.floor(milliseconds / 1000))
  const pad = (value) => String(value).padStart(2, '0')
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`
}
function DailyLimitPlate({ isRussian, onExpire }) {
  const [remaining, setRemaining] = useState(() => { const now = new Date(); return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now })
  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date()
      const left = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now
      setRemaining(left)
      if (left <= 1000) onExpire?.()
    }, 1000)
    return () => clearInterval(timer)
  }, [onExpire])
  return (
    <div data-testid="daily-limit-plate" role="status" className="rounded-xl border border-komaru-accent/40 bg-komaru-accent/10 p-5 text-center">
      <CalendarDays className="mx-auto h-8 w-8 text-komaru-accent" aria-hidden="true" />
      <p className="mt-2 font-semibold text-komaru-text">{isRussian ? `Дневной лимит (${DAILY_PUZZLE_LIMIT}/${DAILY_PUZZLE_LIMIT} задач) выполнен! Новые задачи откроются завтра` : `Daily limit (${DAILY_PUZZLE_LIMIT}/${DAILY_PUZZLE_LIMIT} puzzles) reached! New puzzles unlock tomorrow`}</p>
      <p className="mt-1 text-sm text-komaru-textMuted">{isRussian ? 'До новых задач:' : 'Until new puzzles:'} <span data-testid="daily-limit-countdown" className="font-mono tabular-nums text-komaru-text">{formatCountdown(remaining)}</span></p>
      <p className="mt-1 text-xs text-komaru-textMuted">{isRussian ? '«Задача дня», рывок и соло-шахматы остаются доступными.' : 'The daily puzzle, Rush and Solo Chess stay available.'}</p>
    </div>
  )
}

const puzzleIndexKey = (userId) => `komaru_puzzle_index:${userId || 'guest'}`
const readPuzzleIndex = (userId) => {
  try {
    const stored = Math.floor(Number(localStorage.getItem(puzzleIndexKey(userId))))
    return Number.isFinite(stored) ? Math.min(PUZZLES.length - 1, Math.max(0, stored)) : 0
  } catch {
    return 0
  }
}
const puzzleCountKey = (userId) => `komaru_puzzles_solved:${userId || 'guest'}`
const readSolvedPuzzleIds = (userId) => {
  try {
    const parsed = JSON.parse(localStorage.getItem(puzzleProgressKey(userId)) || '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}
const readPuzzleCount = (userId, profileCount = 0) => {
  const localCount = Number(localStorage.getItem(puzzleCountKey(userId))) || 0
  return Math.max(0, Math.floor(Number(profileCount) || 0), localCount, readSolvedPuzzleIds(userId).length)
}

export default function PuzzlesView({ user, onNavigate }) {
  const { updateUser, language } = useAuth()
  const lang = language || 'ru'
  const isRussian = lang.startsWith('ru')
  const t = (key, paramsOrLang) => typeof paramsOrLang === 'string'
    ? translate(key, paramsOrLang)
    : translate(key, lang, paramsOrLang || {})
  const [mode, setMode] = useState(() => {
    try {
      const requested = sessionStorage.getItem('komaru_puzzles_mode')
      sessionStorage.removeItem('komaru_puzzles_mode')
      return ['practice', 'daily', 'rush', 'solo'].includes(requested) ? requested : 'practice'
    } catch {
      return 'practice'
    }
  })
  const [currentPuzzleIndex, setCurrentPuzzleIndex] = useState(() => readPuzzleIndex(user?.id))
  const [game, setGame] = useState(() => new Chess(PUZZLES[readPuzzleIndex(user?.id)].fen))
  const [puzzle, setPuzzle] = useState(() => PUZZLES[readPuzzleIndex(user?.id)])
  const [moveIndex, setMoveIndex] = useState(0)
  const [solved, setSolved] = useState(false)
  const [failed, setFailed] = useState(false)
  const [showSolution, setShowSolution] = useState(false)
  const [solutionRevealed, setSolutionRevealed] = useState(false)
  const [attemptsLeft, setAttemptsLeft] = useState(3)
  const [failureNotice, setFailureNotice] = useState('')
  const [solutionArrow, setSolutionArrow] = useState(null)
  const [practiceLastMove, setPracticeLastMove] = useState(null)
  const practiceTimersRef = useRef([])
  const [streak, setStreak] = useState(0)
  const [totalSolved, setTotalSolved] = useState(() => readPuzzleCount(user?.id, user?.puzzlesSolved))
  const [unlockNotice, setUnlockNotice] = useState(null)
  const [dailyCount, setDailyCount] = useState(() => readDailyPuzzleCount(user?.id))
  const [rating, setRating] = useState(1500)
  const [dailyDateKey, setDailyDateKey] = useState(() => getLocalDateKey())

  // Puzzle Rush state
  const [rushMode, setRushMode] = useState('three')
  const [rushLastMode, setRushLastMode] = useState('three')
  const [rushActive, setRushActive] = useState(false)
  const [rushFinished, setRushFinished] = useState(false)
  const [rushTime, setRushTime] = useState(180)
  const [rushScore, setRushScore] = useState(0)
  const [rushStreak, setRushStreak] = useState(0)
  const [rushMistakes, setRushMistakes] = useState(0)
  const [rushNewRecord, setRushNewRecord] = useState(false)
  const [rushHighScores, setRushHighScores] = useState(() => readRushHighScores(user?.id))
  const [rushPuzzleIndex, setRushPuzzleIndex] = useState(0)
  const [rushGame, setRushGame] = useState(null)
  const [rushMoveIndex, setRushMoveIndex] = useState(0)
  const [rushSolved, setRushSolved] = useState(false)

  const { playMove, playCapture, playCheck, playGameEnd, playError, playNotification } = useAudio()
  const userId = user?.id || 'guest'
  const rushDuration = getRushDurationSeconds(rushMode)
  const dailyPuzzle = useMemo(() => getDailyPuzzleForDate(dailyDateKey, PUZZLES), [dailyDateKey])

  const awardPuzzleCoins = useCallback((amount, rewardId) => {
    const { wallet, awarded } = awardKomaruCoins(userId, amount, rewardId, user)
    if (awarded) updateUser({ komaruCoins: wallet.balance, shopInventory: wallet.ownedItems })
    return awarded
  }, [userId, user, updateUser])

  const recordPuzzleSolve = useCallback((puzzleId, rewardId = null) => {
    const ids = readSolvedPuzzleIds(userId)
    if (ids.includes(puzzleId)) return false
    const previousCount = Math.max(readPuzzleCount(userId, user?.puzzlesSolved), totalSolved)
    const nextCount = previousCount + 1
    const nextIds = [...ids, puzzleId]
    localStorage.setItem(puzzleProgressKey(userId), JSON.stringify(nextIds))
    localStorage.setItem(puzzleCountKey(userId), String(nextCount))
    setTotalSolved(nextCount)
    updateUser({ puzzlesSolved: nextCount })
    if (rewardId) awardPuzzleCoins(3, rewardId)

    const previousUnlocked = Math.floor(previousCount / PUZZLES_PER_REWARD)
    const nextUnlocked = Math.floor(nextCount / PUZZLES_PER_REWARD)
    const newlyUnlockedBot = EXCLUSIVE_BOTS[nextUnlocked - 1]
    if (nextUnlocked > previousUnlocked && newlyUnlockedBot) {
      setUnlockNotice({ bot: newlyUnlockedBot, pieceSet: EXCLUSIVE_PIECE_SETS[nextUnlocked - 1] || null, count: nextCount })
    }
    return true
  }, [userId, user?.puzzlesSolved, totalSolved, updateUser, awardPuzzleCoins])

  const finishRush = useCallback((finishedMode, score) => {
    setRushLastMode(finishedMode)
    const previousScores = readRushHighScores(userId)
    const previousBest = previousScores[finishedMode] || 0
    const newRecord = score > previousBest
    if (newRecord) {
      const nextScores = { ...previousScores, [finishedMode]: score }
      writeRushHighScores(userId, nextScores)
      setRushHighScores(nextScores)
      if (previousBest === 0) awardPuzzleCoins(8, `puzzle:highscore:${userId}:${finishedMode}`)
    }
    setRushNewRecord(newRecord)
  }, [userId, awardPuzzleCoins])

  const endRush = useCallback((won = false) => {
    setRushActive(false)
    setRushFinished(true)
    finishRush(rushMode, rushScore)
    playGameEnd(won)
  }, [finishRush, rushMode, rushScore, playGameEnd])

  useEffect(() => {
    const refreshLocalDate = () => {
      const today = getLocalDateKey()
      setDailyDateKey((previous) => previous === today ? previous : today)
    }
    const interval = setInterval(refreshLocalDate, 60_000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    setTotalSolved(readPuzzleCount(user?.id, user?.puzzlesSolved))
    setRushHighScores(readRushHighScores(user?.id))
  }, [user?.id, user?.puzzlesSolved])

  useEffect(() => {
    if (!rushActive || rushMode === 'survival') return
    const interval = setInterval(() => setRushTime((previous) => Math.max(0, previous - 1)), 1000)
    return () => clearInterval(interval)
  }, [rushActive, rushMode])

  useEffect(() => {
    if (rushActive && rushMode !== 'survival' && rushTime === 0) endRush(false)
  }, [rushActive, rushMode, rushTime, endRush])

  // Lock the page scroll while a solving screen (practice / rush) is active.
  useEffect(() => {
    const solving = mode === 'practice' || mode === 'rush'
    document.body.classList.toggle('game-locked', solving)
    return () => document.body.classList.remove('game-locked')
  }, [mode])

  // The practice position survives a page reload (F5): the index is stored per user.
  useEffect(() => {
    try { localStorage.setItem(puzzleIndexKey(user?.id), String(currentPuzzleIndex)) } catch {}
  }, [currentPuzzleIndex, user?.id])

  const currentPracticePuzzle = useMemo(() => PUZZLES[currentPuzzleIndex], [currentPuzzleIndex])
  const currentRushPuzzle = useMemo(() => PUZZLE_RUSH_PUZZLES[rushPuzzleIndex], [rushPuzzleIndex])

  const clearPracticeTimers = useCallback(() => {
    practiceTimersRef.current.forEach(clearTimeout)
    practiceTimersRef.current = []
  }, [])
  useEffect(() => () => { practiceTimersRef.current.forEach(clearTimeout); practiceTimersRef.current = [] }, [])

  const loadPracticePuzzle = useCallback((index) => {
    clearPracticeTimers()
    const p = PUZZLES[index]
    setPuzzle(p)
    setGame(new Chess(p.fen))
    setMoveIndex(0)
    setSolved(false)
    setFailed(false)
    setShowSolution(false)
    setSolutionRevealed(false)
    setAttemptsLeft(3)
    setFailureNotice('')
    setSolutionArrow(null)
    setPracticeLastMove(null)
  }, [clearPracticeTimers])

  const finishPracticeSolved = useCallback(() => {
    setSolved(true)
    setStreak(prev => prev + 1)
    recordPuzzleSolve(puzzle.id, `puzzle:practice:${userId}:${puzzle.id}`)
    setDailyCount(bumpDailyPuzzleCount(userId))
    setRating(prev => prev + 12)
    playGameEnd(true)
    playNotification()
  }, [puzzle, userId, recordPuzzleSolve, playGameEnd, playNotification])

  const loadRushPuzzle = useCallback((index) => {
    const puzzleIndex = (index + PUZZLE_RUSH_PUZZLES.length) % PUZZLE_RUSH_PUZZLES.length
    const p = PUZZLE_RUSH_PUZZLES[puzzleIndex]
    setRushGame(new Chess(p.fen))
    setRushMoveIndex(0)
    setRushSolved(false)
  }, [])

  const handlePracticeMove = useCallback((move) => {
    if (!move || solved || failed || solutionRevealed || attemptsLeft <= 0) return

    const positionBefore = game.fen()
    const newGame = new Chess(positionBefore)
    newGame.move({ from: move.from, to: move.to, promotion: move.promotion })
    const expectedMove = puzzle.solution[moveIndex]

    if (move.san !== expectedMove) {
      playError()
      const remaining = Math.max(0, attemptsLeft - 1)
      setAttemptsLeft(remaining)
      if (remaining > 0) {
        // Show the wrong move briefly, then smoothly roll the position back for another try.
        setGame(newGame)
        setPracticeLastMove({ from: move.from, to: move.to })
        setFailureNotice(isRussian
          ? `Неверный ход — попробуйте ещё раз (осталось ${remaining} ${remaining === 1 ? 'попытка' : 'попытки'})`
          : `Wrong move — try again (${remaining} ${remaining === 1 ? 'attempt' : 'attempts'} left)`)
        const timer = setTimeout(() => {
          setGame(new Chess(positionBefore))
          setPracticeLastMove(null)
        }, 380)
        practiceTimersRef.current.push(timer)
        return
      }
      // Third mistake: roll back, reveal the solution and draw the correct-move arrow.
      setGame(new Chess(positionBefore))
      setPracticeLastMove(null)
      setFailed(true)
      setSolutionRevealed(true)
      setStreak(0)
      setFailureNotice(isRussian
        ? 'Неверный ход — попытки закончились. Правильный ход показан стрелкой на доске.'
        : 'Wrong move — no attempts left. The correct move is shown by the arrow.')
      const expected = new Chess(positionBefore).moves({ verbose: true }).find(candidate => candidate.san === expectedMove)
      setSolutionArrow(expected ? { from: expected.from, to: expected.to, color: '#22C55E' } : null)
      return
    }

    setFailureNotice('')
    if (move.flags.includes('c') || move.flags.includes('e')) playCapture()
    else playMove()
    if (newGame.inCheck()) playCheck()

    let nextMoveIndex = moveIndex + 1
    const playerColor = puzzle.fen.split(' ')[1]
    setPracticeLastMove({ from: move.from, to: move.to })
    setGame(newGame)

    if (nextMoveIndex >= puzzle.solution.length) {
      finishPracticeSolved()
      return
    }

    // Opponent replies only after the player's 220 ms move animation and a 700-1000 ms pause.
    const playReply = (index, currentGame) => {
      const replyGame = new Chess(currentGame.fen())
      let reply
      try { reply = replyGame.move(puzzle.solution[index]) } catch { reply = null }
      if (!reply) return
      setGame(replyGame)
      setPracticeLastMove({ from: reply.from, to: reply.to })
      if (reply.flags.includes('c') || reply.flags.includes('e')) playCapture()
      else playMove()
      if (replyGame.inCheck()) playCheck()
      const following = index + 1
      if (following >= puzzle.solution.length) {
        finishPracticeSolved()
        return
      }
      if (replyGame.turn() !== playerColor) {
        const chainTimer = setTimeout(() => playReply(following, replyGame), 750 + Math.random() * 250)
        practiceTimersRef.current.push(chainTimer)
      } else {
        setMoveIndex(following)
      }
    }

    // Roughly 220 ms slide first, then a human-like pause of 700-1000 ms before the reply.
    const timer = setTimeout(() => playReply(nextMoveIndex, newGame), 220 + 700 + Math.random() * 300)
    practiceTimersRef.current.push(timer)
  }, [game, puzzle, moveIndex, solved, failed, solutionRevealed, attemptsLeft, isRussian, playMove, playCapture, playCheck, playError, finishPracticeSolved])

  const handleRushMove = useCallback((move) => {
    if (!move || rushSolved || !rushActive || !rushGame) return

    const expectedMove = currentRushPuzzle.solution[rushMoveIndex]
    if (move.san !== expectedMove) {
      setRushGame(new Chess(currentRushPuzzle.fen))
      setRushMoveIndex(0)
      setRushSolved(false)
      setRushStreak(0)
      const nextMistakes = rushMistakes + 1
      setRushMistakes(nextMistakes)
      if (rushMode === 'survival') {
        if (survivalRunIsOver(nextMistakes)) endRush(false)
      } else {
        setRushTime((previous) => Math.max(0, previous - 10))
      }
      playError()
      return
    }

    const newGame = new Chess(rushGame.fen())
    newGame.move({ from: move.from, to: move.to, promotion: move.promotion })
    setRushGame(newGame)
    if (move.flags.includes('c') || move.flags.includes('e')) playCapture()
    else playMove()
    if (newGame.inCheck()) playCheck()

    const nextMoveIndex = rushMoveIndex + 1
    setRushMoveIndex(nextMoveIndex)
    if (nextMoveIndex >= currentRushPuzzle.solution.length) {
      setRushSolved(true)
      recordPuzzleSolve(currentRushPuzzle.id, `puzzle:rush:${userId}:${currentRushPuzzle.id}`)
      setRushScore((previous) => previous + 1)
      setRushStreak((previous) => previous + 1)
      playNotification()
      setTimeout(() => {
        const nextIndex = (rushPuzzleIndex + 1) % PUZZLE_RUSH_PUZZLES.length
        setRushPuzzleIndex(nextIndex)
        loadRushPuzzle(nextIndex)
      }, 700)
    }
  }, [rushGame, currentRushPuzzle, rushMoveIndex, rushSolved, rushActive, rushMistakes, rushMode, rushPuzzleIndex, rushScore, userId, endRush, playMove, playCapture, playCheck, playNotification, playError, loadRushPuzzle, recordPuzzleSolve])

  // The next puzzle opens only after solving this one, or after revealing its solution (no reward then).
  const dailyLimitReached = dailyCount >= DAILY_PUZZLE_LIMIT
  useEffect(() => { setDailyCount(readDailyPuzzleCount(user?.id)) }, [dailyDateKey, user?.id])
  const handleNextPuzzle = useCallback(() => {
    if (!(solved || solutionRevealed) || dailyLimitReached) return
    if (currentPuzzleIndex + 1 < PUZZLES.length) {
      setCurrentPuzzleIndex(prev => prev + 1)
      loadPracticePuzzle(currentPuzzleIndex + 1)
    }
  }, [currentPuzzleIndex, loadPracticePuzzle, solved, solutionRevealed, dailyLimitReached])

  const handleRevealSolution = useCallback(() => {
    if (solved) return
    setSolutionRevealed(true)
    setFailed(true)
    setStreak(0)
    const expectedMove = puzzle.solution[moveIndex]
    const expected = game.moves({ verbose: true }).find(candidate => candidate.san === expectedMove)
    setSolutionArrow(expected ? { from: expected.from, to: expected.to, color: '#22C55E' } : null)
  }, [solved, puzzle, moveIndex, game])

  const handleRetryPuzzle = useCallback(() => {
    loadPracticePuzzle(currentPuzzleIndex)
  }, [currentPuzzleIndex, loadPracticePuzzle])

  const handleStartRush = useCallback(() => {
    setRushActive(true)
    setRushFinished(false)
    setRushNewRecord(false)
    setRushTime(rushDuration)
    setRushScore(0)
    setRushStreak(0)
    setRushMistakes(0)
    setRushPuzzleIndex(0)
    loadRushPuzzle(0)
  }, [loadRushPuzzle, rushDuration])

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }
  const rushModeOptions = [
    { id: 'three', label: isRussian ? '3 минуты' : '3 minutes', description: isRussian ? 'Таймер на 3 минуты' : '3-minute countdown' },
    { id: 'five', label: isRussian ? '5 минут' : '5 minutes', description: isRussian ? 'Таймер на 5 минут' : '5-minute countdown' },
    { id: 'survival', label: isRussian ? 'Выживание' : 'Survival', description: isRussian ? 'Три ошибки завершают игру' : 'Three mistakes end the run' },
  ]
  const selectedRushMode = rushModeOptions.find((option) => option.id === rushMode) || rushModeOptions[0]
  const lastRushModeLabel = rushModeOptions.find((option) => option.id === rushLastMode)?.label || rushModeOptions[0].label
  // While a solving screen is active, the decorative header/stats are hidden
  // so the board + panel fill the viewport (no scroll, nothing clipped).
  const solvingMode = mode === 'practice' || mode === 'rush'

  return (
    <div className="flex flex-col h-full w-full max-w-7xl mx-auto px-4 py-6 gap-6">
      {/* Header */}
      {!solvingMode && (
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-komaru-text flex items-center gap-3">
            <Puzzle className="w-7 h-7 text-komaru-accent" />
            {t('puzzles')}
          </h1>
          <p className="text-komaru-textMuted mt-1">{t('sharpenYourTacticalVision')}</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-komaru-bg border border-komaru-border rounded-lg">
            <Brain className="w-4 h-4 text-komaru-accent" />
            <span className="text-sm font-medium text-komaru-text">{t('puzzleRating')}: {rating}</span>
          </div>
        </div>
      </div>
      )}

      {!solvingMode && (
      <div className="card p-4">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-komaru-text">{isRussian ? 'Решено задач:' : 'Puzzles solved:'} <strong>{totalSolved}</strong></span>
          <span data-testid="daily-limit-counter" className="text-komaru-textMuted">{isRussian ? 'Сегодня:' : 'Today:'} <strong className="text-komaru-text">{Math.min(dailyCount, DAILY_PUZZLE_LIMIT)} / {DAILY_PUZZLE_LIMIT}</strong> {isRussian ? 'задач' : 'puzzles'}</span>
        </div>
        <div className="mt-2 flex items-center justify-between gap-3 text-xs text-komaru-textMuted">
          <span data-testid="reward-progress-label">{isRussian ? `Решено ${totalSolved % PUZZLES_PER_REWARD}/${PUZZLES_PER_REWARD} задач до следующей награды (бот + набор фигур)` : `Solved ${totalSolved % PUZZLES_PER_REWARD}/${PUZZLES_PER_REWARD} puzzles until the next reward (bot + piece set)`}</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-komaru-bg" role="progressbar" aria-valuenow={totalSolved % PUZZLES_PER_REWARD} aria-valuemin={0} aria-valuemax={PUZZLES_PER_REWARD} aria-label={isRussian ? 'Прогресс до следующей награды' : 'Progress to the next reward'}>
          <div className="h-full rounded-full bg-komaru-accent transition-[width] duration-300" style={{ width: `${(totalSolved % PUZZLES_PER_REWARD) * 100 / PUZZLES_PER_REWARD}%` }} />
        </div>
      </div>
      )}

      {/* Unlock notification */}
      {unlockNotice && (
        <div className="fixed right-4 top-20 z-50 w-[min(26rem,calc(100vw-2rem))] rounded-xl border border-komaru-accent/40 bg-komaru-card p-4 shadow-xl" role="status">
          <div className="flex items-start gap-3">
            <Star className="mt-1 h-5 w-5 shrink-0 text-komaru-accent" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-komaru-text">{isRussian ? 'Открыт новый эксклюзивный бот:' : 'New exclusive bot unlocked:'} {unlockNotice.bot.name}</p>
              {unlockNotice.pieceSet && <p className="mt-1 text-sm text-komaru-text">{isRussian ? 'И новый набор фигур:' : 'And a new piece set:'} {unlockNotice.pieceSet.label}</p>}
              <p className="mt-1 text-sm text-komaru-textMuted">{isRussian ? 'Решено задач:' : 'Puzzles solved:'} {unlockNotice.count}.</p>
              <button onClick={() => {
                try { sessionStorage.setItem('komaru_unlock_bot', unlockNotice.bot.id) } catch {}
                setUnlockNotice(null)
                onNavigate?.('bots')
              }} className="btn-primary mt-3">{isRussian ? 'Перейти к боту' : 'Go to bot'}</button>
            </div>
            <button onClick={() => setUnlockNotice(null)} className="btn-ghost p-1" aria-label="Закрыть уведомление"><X className="h-4 w-4" /></button>
          </div>
        </div>
      )}

      {/* Mode Selector */}
      <div className="card p-2">
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-5" role="tablist">
          {[
            { id: 'practice', label: t('practice', lang), icon: Target, desc: isRussian ? 'Решайте в своём темпе' : 'Solve at your own pace' },
            { id: 'daily', label: isRussian ? 'Задача дня' : 'Daily puzzle', icon: CalendarDays, desc: isRussian ? 'Новая задача по местной дате' : 'New puzzle by local date' },
            { id: 'rush', label: t('puzzleRush', lang), icon: Flame, desc: isRussian ? '3 минуты, 5 минут или выживание' : '3-minute, 5-minute, or survival' },
            { id: 'solo', label: isRussian ? 'Соло-шахматы' : 'Solo Chess', icon: Crown, desc: isRussian ? 'Оставьте одну фигуру' : 'Leave one piece' },
            { id: 'battle', label: t('puzzleBattle', lang), icon: TrophyIcon, desc: t('raceVsOpponentComingSoon', lang) },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setMode(tab.id)}
              role="tab"
              aria-selected={mode === tab.id}
              className={`flex min-w-0 items-center justify-center gap-2 rounded-lg px-2 py-3 text-left transition-all duration-200 sm:justify-start sm:px-3 ${
                mode === tab.id
                  ? 'bg-komaru-accent text-komaru-bg shadow-lg'
                  : 'text-komaru-textMuted hover:bg-komaru-border hover:text-komaru-text'
              }`}
            >
              <tab.icon className="h-5 w-5 shrink-0" />
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{tab.label}</div>
                <div className="hidden truncate text-xs opacity-80 sm:block">{tab.desc}</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {mode === 'daily' && (
        <DailyPuzzlePanel
          key={`${userId}:${dailyDateKey}`}
          dateKey={dailyDateKey}
          puzzle={dailyPuzzle}
          user={user}
          lang={lang}
          awardCoins={awardPuzzleCoins}
          onSolve={recordPuzzleSolve}
        />
      )}

      {mode === 'solo' && (
        <SoloChess
          user={user}
          lang={lang}
          awardCoins={awardPuzzleCoins}
          onSolve={recordPuzzleSolve}
        />
      )}

      {/* Practice Mode */}
      {mode === 'practice' && (
        <div data-testid="practice-puzzle-layout" className="komaru-game-layout komaru-puzzle-layout flex-1 min-h-0">
          {/* Puzzle Sidebar */}
          <div data-testid="practice-puzzle-panel" className="komaru-game-panel komaru-puzzle-layout__panel">
            <div className="card komaru-game-panel__scroll p-4">
              <h3 className="font-semibold text-komaru-text mb-4 flex items-center gap-2">
                <Target className="w-5 h-5 text-komaru-accent" />
                {t('practiceMode')}
              </h3>
              <div className="space-y-2 mb-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-komaru-textMuted">{t('puzzle')}</span>
                  <span className="font-bold text-komaru-text">{currentPuzzleIndex + 1} / {PUZZLES.length}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  {t('rating')}: <span className="font-bold text-komaru-accent">{currentPracticePuzzle.rating}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  {t('streak')}: <span className="font-bold text-green-400 flex items-center gap-1">
                    <Flame className="w-4 h-4" />
                    {streak}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  {t('solved')}: <span className="font-bold text-komaru-text">{totalSolved}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  {isRussian ? 'Попытки' : 'Attempts'}: <span data-testid="puzzle-attempts" className="font-bold text-komaru-accent">{attemptsLeft} / 3</span>
                </div>
              </div>

              <div className="pt-4 border-t border-komaru-border space-y-1">
                <span className="text-xs text-komaru-textDim block mb-2">{t('themes')}</span>
                <div className="flex flex-wrap gap-1">
                  {currentPracticePuzzle.themes.map(theme => (
                    <span key={theme} className="text-xs px-2 py-1 bg-komaru-bg border border-komaru-border rounded-full text-komaru-textMuted">
                      {theme}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-6 space-y-2">
                <button data-testid="puzzle-show-solution" onClick={handleRevealSolution} disabled={solved || solutionRevealed || dailyLimitReached} className="w-full btn-outline">
                  {isRussian ? 'Подсказка' : 'Hint'}
                </button>
                <button onClick={handleRetryPuzzle} disabled={solved || (attemptsLeft === 3 && !failed && !solutionRevealed)} className="w-full btn-outline">
                  <RotateCw className="w-4 h-4 mr-1" />
                  {t('retry')}
                </button>
                <button data-testid="puzzle-next" onClick={handleNextPuzzle} disabled={!(solved || solutionRevealed) || currentPuzzleIndex >= PUZZLES.length - 1 || dailyLimitReached} className="w-full btn-primary">
                  <SkipForward className="w-4 h-4 mr-1" />
                  {isRussian ? 'Следующая задача' : 'Next puzzle'}
                </button>
                {!(solved || solutionRevealed) && <p className="text-xs text-komaru-textMuted">{isRussian ? 'Решите задачу или нажмите «Показать решение» (без награды), чтобы перейти дальше.' : 'Solve the puzzle, or reveal the solution (no reward), to move on.'}</p>}
              </div>
            </div>
          </div>

          {/* Board Area */}
          <div data-testid="practice-puzzle-board-panel" className="komaru-game-layout__board komaru-puzzle-layout__board flex min-w-0 flex-col gap-4">
            <div className="card p-4">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-komaru-text">{isRussian && currentPracticePuzzle.titleRu ? currentPracticePuzzle.titleRu : currentPracticePuzzle.title}</h3>
                <div className="flex items-center gap-2">
                  {solved && (
                    <span className="flex items-center gap-1 text-green-400 font-medium animate-in zoom-in">
                      <Check className="w-4 h-4" />
                      {t('solved')}
                    </span>
                  )}
                  {failed && (
                    <span className="flex items-center gap-1 text-red-400 font-medium animate-in shake">
                      <XIcon className="w-4 h-4" />
                      {t('tryAgain')}
                    </span>
                  )}
                </div>
              </div>

              {dailyLimitReached && <div className="mb-4"><DailyLimitPlate isRussian={isRussian} onExpire={() => setDailyCount(readDailyPuzzleCount(user?.id))} /></div>}
              <ChessBoard
                showEndEffect={false}
                gameDisabled={dailyLimitReached && !solved}
                game={game}
                onMove={handlePracticeMove}
                onGameEnd={() => {}}
                clockRunning={false}
                orientation={puzzle.fen.split(' ')[1] === 'b' ? 'black' : 'white'}
                flipped={puzzle.fen.split(' ')[1] === 'b'}
                showCoords={true}
                enableSounds={true}
                lastMove={practiceLastMove}
                check={game.inCheck()}
                arrows={solutionArrow ? [solutionArrow] : []}
              />
              {failureNotice && !solved && (
                <p data-testid="puzzle-attempts-notice" role="status" className={`mt-3 rounded-lg border px-3 py-2 text-sm font-medium ${failed ? 'border-red-500/30 bg-red-500/10 text-red-400' : 'border-amber-500/30 bg-amber-500/10 text-amber-300'}`}>
                  {failureNotice}
                </p>
              )}

              {failed && (
                <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-4">
                  <p className="font-medium text-red-400">{isRussian ? 'Решение (правильный ход показан стрелкой):' : 'Solution (the correct move is shown by the arrow):'} <span className="font-mono">{puzzle.solution.slice(moveIndex).join(' ')}</span></p>
                  <button onClick={handleRetryPuzzle} className="mt-2 btn-primary text-sm">{isRussian ? 'Попробовать снова' : 'Try again'}</button>
                </div>
              )}

              {solutionRevealed && !solved && (
                <div data-testid="puzzle-revealed" className="mt-4 rounded-lg border border-komaru-border bg-komaru-bg p-4">
                  <p className="font-medium text-komaru-text">{isRussian ? 'Решение (награда не начисляется):' : 'Solution (no reward):'} <span className="font-mono">{puzzle.solution.join(' ')}</span></p>
                </div>
              )}

              {solved && !showSolution && (
                <div className="mt-4 p-4 bg-green-500/10 border border-green-500/30 rounded-lg">
                  <p className="text-green-400 font-medium">{t('correctSolution')}: <span className="font-mono">{puzzle.solution.join(' ')}</span></p>
                  <button onClick={() => setShowSolution(true)} className="mt-2 btn-outline text-sm">{t('showFullSolution')}</button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Puzzle Rush Mode */}
      {mode === 'rush' && (
        <div className="flex flex-col gap-6">
          <section className="card p-4">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="flex items-center gap-4">
                <div className={`flex h-14 w-14 items-center justify-center rounded-xl ${rushActive ? 'border-2 border-komaru-accent bg-komaru-accent/20 animate-pulse' : 'border border-komaru-border bg-komaru-bg'}`}><Flame className={`h-7 w-7 ${rushActive ? 'text-komaru-accent' : 'text-komaru-textMuted'}`} /></div>
                <div>
                  <h3 className="text-xl font-bold text-komaru-text">{t('puzzleRush', lang)} · {selectedRushMode.label}</h3>
                  <p className="text-sm text-komaru-textMuted">{isRussian ? 'Счёт — решённые задачи. Серия растёт за каждый верный ответ подряд.' : 'Score counts solved puzzles. The streak grows with each consecutive correct answer.'}</p>
                </div>
              </div>
              {rushActive && (
                <div className="flex flex-wrap items-center gap-5">
                  {rushMode !== 'survival' ? (
                    <div className="text-center">
                      <div className={`font-mono text-3xl font-bold ${rushTime <= 30 ? 'text-red-400 animate-pulse' : 'text-komaru-text'}`}>{formatTime(rushTime)}</div>
                      <div className="text-xs text-komaru-textMuted">{isRussian ? 'Осталось' : 'Time left'}</div>
                    </div>
                  ) : (
                    <div className="text-center">
                      <div className="font-mono text-3xl font-bold text-red-400">{rushMistakes}/3</div>
                      <div className="text-xs text-komaru-textMuted">{isRussian ? 'Ошибки' : 'Mistakes'}</div>
                    </div>
                  )}
                  <div className="text-center"><div className="font-mono text-3xl font-bold text-komaru-accent">{rushScore}</div><div className="text-xs text-komaru-textMuted">{isRussian ? 'Решено' : 'Solved'}</div></div>
                  <div className="text-center"><div className="font-mono text-3xl font-bold text-green-400">{rushStreak}</div><div className="text-xs text-komaru-textMuted">{isRussian ? 'Серия' : 'Streak'}</div></div>
                </div>
              )}
            </div>
          </section>

          {!rushActive && (
            <section className="card p-4 md:p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div><h3 className="text-lg font-semibold text-komaru-text">{isRussian ? 'Выберите режим' : 'Choose a mode'}</h3><p className="mt-1 text-sm text-komaru-textMuted">{isRussian ? 'Рекорды сохраняются отдельно для каждого игрока и режима.' : 'High scores are stored separately for each player and mode.'}</p></div>
                <div className="hidden h-12 w-12 items-center justify-center rounded-full bg-komaru-accent/10 sm:flex"><TrophyIcon className="h-6 w-6 text-komaru-accent" /></div>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                {rushModeOptions.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={rushMode === option.id}
                    onClick={() => setRushMode(option.id)}
                    className={`rounded-xl border p-4 text-left transition-colors ${rushMode === option.id ? 'border-komaru-accent bg-komaru-accent/10' : 'border-komaru-border bg-komaru-bg hover:border-komaru-accent/50'}`}
                  >
                    <span className="block font-semibold text-komaru-text">{option.label}</span>
                    <span className="mt-1 block text-sm text-komaru-textMuted">{option.description}</span>
                    <span className="mt-3 block text-sm text-komaru-textMuted">{isRussian ? 'Рекорд' : 'Best'}: <strong className="text-komaru-accent">{rushHighScores[option.id] || 0}</strong></span>
                  </button>
                ))}
              </div>
              <div className="mt-5 flex flex-col gap-4 border-t border-komaru-border pt-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="max-w-2xl text-sm text-komaru-textMuted">{rushMode === 'survival' ? (isRussian ? 'В режиме выживания игра заканчивается после трёх ошибок. Неверный ход сбрасывает серию.' : 'Survival ends after three mistakes. A wrong move resets the streak.') : (isRussian ? 'Неверный ход отнимает 10 секунд и сбрасывает серию.' : 'A wrong move costs 10 seconds and resets the streak.')}</div>
                <button onClick={handleStartRush} className="btn-primary flex shrink-0 items-center justify-center gap-2 px-6 py-3 text-lg"><Flame className="h-5 w-5" />{isRussian ? 'Начать' : 'Start'}</button>
              </div>
            </section>
          )}

          {rushActive && (
            <div data-testid="rush-puzzle-layout" className="komaru-game-layout komaru-puzzle-layout game-screen">
              <aside data-testid="rush-progress-panel" className="komaru-game-panel komaru-puzzle-layout__panel">
                <div className="komaru-game-panel__scroll card p-4">
                <h3 className="mb-4 font-semibold text-komaru-text">{isRussian ? 'Прогресс' : 'Progress'}</h3>
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between"><span className="text-komaru-textMuted">{isRussian ? 'Задач решено' : 'Puzzles solved'}</span><strong className="text-komaru-accent">{rushScore}</strong></div>
                  <div className="flex justify-between"><span className="text-komaru-textMuted">{isRussian ? 'Серия подряд' : 'Solved streak'}</span><strong className="text-green-400">{rushStreak}</strong></div>
                  <div className="flex justify-between"><span className="text-komaru-textMuted">{isRussian ? 'Личный рекорд' : 'Personal best'}</span><strong className="text-komaru-text">{rushHighScores[rushMode] || 0}</strong></div>
                  {rushMode === 'survival' ? (
                    <div className="flex justify-between"><span className="text-komaru-textMuted">{isRussian ? 'Ошибки' : 'Mistakes'}</span><strong className="text-red-400">{rushMistakes}/3</strong></div>
                  ) : (
                    <>
                      <div className="flex justify-between"><span className="text-komaru-textMuted">{isRussian ? 'Осталось времени' : 'Time left'}</span><strong className={`font-mono ${rushTime <= 30 ? 'text-red-400' : 'text-komaru-text'}`}>{formatTime(rushTime)}</strong></div>
                      <div className="h-2 overflow-hidden rounded-full bg-komaru-bg" role="progressbar" aria-valuenow={rushTime} aria-valuemin={0} aria-valuemax={rushDuration} aria-label={isRussian ? 'Оставшееся время' : 'Time remaining'}><div className="h-full bg-komaru-accent transition-[width] duration-300" style={{ width: `${Math.max(0, (rushTime / rushDuration) * 100)}%` }} /></div>
                    </>
                  )}
                </div>
                </div>
              </aside>
              <div data-testid="rush-board-panel" className="komaru-game-layout__board komaru-puzzle-layout__board min-w-0">
                <div className="card p-4">
                  <ChessBoard
                    showEndEffect={false}
                    game={rushGame}
                    onMove={handleRushMove}
                    onGameEnd={() => {}}
                    clockRunning={false}
                    orientation={currentRushPuzzle.fen.split(' ')[1] === 'b' ? 'black' : 'white'}
                    flipped={currentRushPuzzle.fen.split(' ')[1] === 'b'}
                    showCoords
                    enableSounds
                    lastMove={null}
                    check={rushGame?.inCheck()}
                  />
                </div>
              </div>
            </div>
          )}

          {rushFinished && !rushActive && (
            <section className="card p-6 text-center animate-in zoom-in" role="status">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-komaru-accent/10"><TrophyIcon className="h-8 w-8 text-komaru-accent" /></div>
              <h3 className="text-2xl font-bold text-komaru-text">{isRussian ? 'Забег завершён' : 'Run complete'} · {lastRushModeLabel}</h3>
              <p className="mt-2 text-komaru-textMuted">{isRussian ? 'Решено задач' : 'Puzzles solved'}: <strong className="text-komaru-text">{rushScore}</strong>{rushLastMode === 'survival' ? ` · ${isRussian ? 'ошибок' : 'mistakes'}: ${rushMistakes}/3` : ` · ${isRussian ? 'серия' : 'streak'}: ${rushStreak}`}</p>
              <p className="mt-1 text-sm text-komaru-textMuted">{isRussian ? 'Личный рекорд режима' : 'Mode best'}: <strong className="text-komaru-accent">{rushHighScores[rushLastMode] || 0}</strong></p>
              {rushNewRecord && <p className="mt-2 font-semibold text-komaru-accent">{isRussian ? 'Новый личный рекорд!' : 'New personal best!'}</p>}
              <button onClick={handleStartRush} className="btn-primary mx-auto mt-5 flex items-center gap-2"><RotateCw className="h-4 w-4" />{isRussian ? 'Играть снова' : 'Play again'}</button>
            </section>
          )}
        </div>
      )}

      {/* Puzzle Battle Mode (Placeholder) */}
      {mode === 'battle' && (
        <div className="card flex flex-col items-center justify-center py-16">
          <div className="w-24 h-24 rounded-full bg-komaru-bg border border-komaru-border flex items-center justify-center mb-6">
            <TrophyIcon className="w-12 h-12 text-komaru-accent" />
          </div>
          <h3 className="text-2xl font-bold text-komaru-text mb-2">{t('puzzleBattle')}</h3>
          <p className="text-komaru-textMuted text-center max-w-md mb-6">
            {t('raceVsOpponentComingSoon')}
          </p>
          <button className="btn-outline" disabled>
            <Zap className="w-4 h-4 mr-1" />
            {t('findOpponent')}
          </button>
        </div>
      )}
    </div>
  )
}