import { useState, useCallback, useEffect, useMemo } from 'react'
import { Puzzle, Zap, Trophy, Star, Heart, RotateCw, SkipForward, X, Check, X as XIcon, Clock, Target, Flame, Brain, Trophy as TrophyIcon } from 'lucide-react'
import ChessBoard from '../ChessBoard'
import { useAudio } from '../../hooks/useAudio'
import { Chess } from 'chess.js'
import { t } from '../../locales/translations'
import { useAuth } from '../../context/AuthContext'
import { EXCLUSIVE_BOTS } from '../../utils/chess'

// Mock puzzle data
const PUZZLES = [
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

export default function PuzzlesView({ socket, user, onNavigate }) {
  const { updateUser } = useAuth()
  const [mode, setMode] = useState('practice') // 'practice', 'rush', 'battle'
  const [currentPuzzleIndex, setCurrentPuzzleIndex] = useState(0)
  const [game, setGame] = useState(() => new Chess(PUZZLES[0].fen))
  const [puzzle, setPuzzle] = useState(PUZZLES[0])
  const [moveIndex, setMoveIndex] = useState(0)
  const [solved, setSolved] = useState(false)
  const [failed, setFailed] = useState(false)
  const [showSolution, setShowSolution] = useState(false)
  const [streak, setStreak] = useState(0)
  const [solvedPuzzleIds, setSolvedPuzzleIds] = useState(() => readSolvedPuzzleIds(user?.id))
  const [totalSolved, setTotalSolved] = useState(() => readPuzzleCount(user?.id, user?.puzzlesSolved))
  const [unlockNotice, setUnlockNotice] = useState(null)
  const [rating, setRating] = useState(1500)

  // Puzzle Rush state
  const [rushActive, setRushActive] = useState(false)
  const [rushTime, setRushTime] = useState(180) // 3 minutes
  const [rushScore, setRushScore] = useState(0)
  const [rushPuzzleIndex, setRushPuzzleIndex] = useState(0)
  const [rushGame, setRushGame] = useState(null)
  const [rushMoveIndex, setRushMoveIndex] = useState(0)
  const [rushSolved, setRushSolved] = useState(false)

  const { playMove, playCapture, playCheck, playGameEnd, playError, playNotification, setEnabled: setAudioEnabled } = useAudio()

  const recordPuzzleSolve = useCallback((puzzleId) => {
    const userId = user?.id || 'guest'
    const ids = readSolvedPuzzleIds(userId)
    if (ids.includes(puzzleId)) return
    const previousCount = Math.max(readPuzzleCount(userId, user?.puzzlesSolved), totalSolved)
    const nextCount = previousCount + 1
    const nextIds = [...ids, puzzleId]
    localStorage.setItem(puzzleProgressKey(userId), JSON.stringify(nextIds))
    localStorage.setItem(puzzleCountKey(userId), String(nextCount))
    setSolvedPuzzleIds(nextIds)
    setTotalSolved(nextCount)
    updateUser({ puzzlesSolved: nextCount })

    const previousUnlocked = Math.floor(previousCount / 3)
    const nextUnlocked = Math.floor(nextCount / 3)
    const newlyUnlockedBot = EXCLUSIVE_BOTS[nextUnlocked - 1]
    if (nextUnlocked > previousUnlocked && newlyUnlockedBot) {
      setUnlockNotice({ bot: newlyUnlockedBot, count: nextCount })
    }
  }, [user, totalSolved, updateUser])

  // Puzzle Rush timer
  useEffect(() => {
    if (!rushActive || rushTime <= 0) return
    const interval = setInterval(() => {
      setRushTime(prev => {
        if (prev <= 1) {
          setRushActive(false)
          playGameEnd(false)
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(interval)
  }, [rushActive, rushTime, playGameEnd])

  const currentPracticePuzzle = useMemo(() => PUZZLES[currentPuzzleIndex], [currentPuzzleIndex])
  const currentRushPuzzle = useMemo(() => PUZZLE_RUSH_PUZZLES[rushPuzzleIndex], [rushPuzzleIndex])

  const loadPracticePuzzle = useCallback((index) => {
    const p = PUZZLES[index]
    setPuzzle(p)
    setGame(new Chess(p.fen))
    setMoveIndex(0)
    setSolved(false)
    setFailed(false)
    setShowSolution(false)
  }, [])

  const loadRushPuzzle = useCallback((index) => {
    const p = PUZZLE_RUSH_PUZZLES[index]
    setRushGame(new Chess(p.fen))
    setRushMoveIndex(0)
    setRushSolved(false)
  }, [])

  const handlePracticeMove = useCallback((move) => {
    if (!move || solved || failed) return

    const newGame = new Chess(game.fen())
    newGame.move({ from: move.from, to: move.to, promotion: move.promotion })
    const expectedMove = puzzle.solution[moveIndex]

    if (move.san !== expectedMove) {
      setGame(newGame)
      setFailed(true)
      setStreak(0)
      playError()
      return
    }

    if (move.flags.includes('c') || move.flags.includes('e')) playCapture()
    else playMove()
    if (newGame.inCheck()) playCheck()

    let nextMoveIndex = moveIndex + 1
    const playerColor = puzzle.fen.split(' ')[1]
    while (nextMoveIndex < puzzle.solution.length && newGame.turn() !== playerColor) {
      const reply = newGame.move(puzzle.solution[nextMoveIndex])
      nextMoveIndex += 1
      if (reply.flags.includes('c') || reply.flags.includes('e')) playCapture()
      else playMove()
      if (newGame.inCheck()) playCheck()
    }

    setGame(newGame)
    setMoveIndex(nextMoveIndex)
    if (nextMoveIndex >= puzzle.solution.length) {
      setSolved(true)
      setStreak(prev => prev + 1)
      recordPuzzleSolve(puzzle.id)
      setRating(prev => prev + 12)
      playGameEnd(true)
      playNotification()
    }
  }, [game, puzzle, moveIndex, solved, failed, playMove, playCapture, playCheck, playGameEnd, playError, playNotification, recordPuzzleSolve])

  const handleRushMove = useCallback((move, fen) => {
    if (!move || rushSolved || !rushActive) return

    const newGame = new Chess(rushGame.fen())
    newGame.move({ from: move.from, to: move.to, promotion: move.promotion })
    setRushGame(newGame)

    const expectedMove = currentRushPuzzle.solution[rushMoveIndex]
    const playedMove = move.san

    if (playedMove === expectedMove) {
      if (move.flags.includes('c') || move.flags.includes('e')) {
        playCapture()
      } else {
        playMove()
      }
      if (newGame.inCheck()) playCheck()

      const nextMoveIndex = rushMoveIndex + 1
      setRushMoveIndex(nextMoveIndex)

      if (nextMoveIndex >= currentRushPuzzle.solution.length) {
        // Rush puzzle solved!
        setRushSolved(true)
        recordPuzzleSolve(currentRushPuzzle.id)
        setRushScore(prev => prev + 1)
        playNotification()

        // Auto-advance after short delay
        setTimeout(() => {
          if (rushPuzzleIndex + 1 < PUZZLE_RUSH_PUZZLES.length) {
            setRushPuzzleIndex(prev => prev + 1)
            loadRushPuzzle(rushPuzzleIndex + 1)
          } else {
            setRushActive(false)
            playGameEnd(true)
          }
        }, 800)
      }
    } else {
      // Wrong move - penalty time
      setRushTime(prev => Math.max(0, prev - 10))
      playError()
    }
  }, [currentRushPuzzle, rushMoveIndex, rushSolved, rushActive, rushPuzzleIndex, playMove, playCapture, playCheck, playNotification, playError, playGameEnd, loadRushPuzzle, recordPuzzleSolve])

  const handleNextPuzzle = useCallback(() => {
    if (currentPuzzleIndex + 1 < PUZZLES.length) {
      setCurrentPuzzleIndex(prev => prev + 1)
      loadPracticePuzzle(currentPuzzleIndex + 1)
    }
  }, [currentPuzzleIndex, loadPracticePuzzle])

  const handleRetryPuzzle = useCallback(() => {
    loadPracticePuzzle(currentPuzzleIndex)
  }, [currentPuzzleIndex, loadPracticePuzzle])

  const handleStartRush = useCallback(() => {
    setRushActive(true)
    setRushTime(180)
    setRushScore(0)
    setRushPuzzleIndex(0)
    loadRushPuzzle(0)
  }, [loadRushPuzzle])

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  return (
    <div className="flex flex-col h-full w-full max-w-7xl mx-auto px-4 py-6 gap-6">
      {/* Header */}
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

      <div className="card p-4">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-komaru-text">Решено задач: <strong>{totalSolved}</strong></span>
          <span className="text-komaru-textMuted">До следующего бота: {totalSolved % 3}/3</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-komaru-bg" role="progressbar" aria-valuenow={totalSolved % 3} aria-valuemin={0} aria-valuemax={3} aria-label="Прогресс разблокировки бота">
          <div className="h-full rounded-full bg-komaru-accent transition-[width] duration-300" style={{ width: `${(totalSolved % 3) * 100 / 3}%` }} />
        </div>
      </div>

      {/* Unlock notification */}
      {unlockNotice && (
        <div className="fixed right-4 top-20 z-50 w-[min(26rem,calc(100vw-2rem))] rounded-xl border border-komaru-accent/40 bg-komaru-card p-4 shadow-xl" role="status">
          <div className="flex items-start gap-3">
            <Star className="mt-1 h-5 w-5 shrink-0 text-komaru-accent" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-komaru-text">Открыт новый эксклюзивный бот: {unlockNotice.bot.name}</p>
              <p className="mt-1 text-sm text-komaru-textMuted">Вы решили {unlockNotice.count} задач.</p>
              <button onClick={() => {
                try { sessionStorage.setItem('komaru_unlock_bot', unlockNotice.bot.id) } catch {}
                setUnlockNotice(null)
                onNavigate?.('bots')
              }} className="btn-primary mt-3">Перейти к боту</button>
            </div>
            <button onClick={() => setUnlockNotice(null)} className="btn-ghost p-1" aria-label="Закрыть уведомление"><X className="h-4 w-4" /></button>
          </div>
        </div>
      )}

      {/* Mode Selector */}
      <div className="card p-2">
        <div className="flex gap-1" role="tablist">
          {[
            { id: 'practice', label: t('practice'), icon: Target, desc: t('learnAtYourOwnPace') },
            { id: 'rush', label: t('puzzleRush'), icon: Flame, desc: t('threeMinutesMaxPuzzles') },
            { id: 'battle', label: t('puzzleBattle'), icon: TrophyIcon, desc: t('raceVsOpponentComingSoon') },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setMode(tab.id)}
              role="tab"
              aria-selected={mode === tab.id}
              className={`flex-1 flex items-center gap-2 px-4 py-3 rounded-lg transition-all duration-200 ${
                mode === tab.id
                  ? 'bg-komaru-accent text-komaru-bg shadow-lg'
                  : 'text-komaru-textMuted hover:text-komaru-text hover:bg-komaru-border'
              }`}
            >
              <tab.icon className="w-5 h-5" />
              <div className="hidden sm:block">
                <div className="font-medium">{tab.label}</div>
                <div className="text-xs opacity-80">{tab.desc}</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Practice Mode */}
      {mode === 'practice' && (
        <div className="flex flex-col lg:flex-row gap-6">
          {/* Puzzle Sidebar */}
          <div className="lg:w-64 flex-shrink-0">
            <div className="card p-4">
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
                <button onClick={handleRetryPuzzle} disabled={!failed} className="w-full btn-outline">
                  <RotateCw className="w-4 h-4 mr-1" />
                  {t('retry')}
                </button>
                <button onClick={handleNextPuzzle} disabled={currentPuzzleIndex >= PUZZLES.length - 1} className="w-full btn-primary">
                  <SkipForward className="w-4 h-4 mr-1" />
                  Next Puzzle
                </button>
              </div>
            </div>
          </div>

          {/* Board Area */}
          <div className="flex-1 flex flex-col gap-4">
            <div className="card p-4">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-komaru-text">{currentPracticePuzzle.title}</h3>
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

              <ChessBoard
                game={game}
                onMove={handlePracticeMove}
                onGameEnd={() => {}}
                clockRunning={false}
                orientation={puzzle.fen.split(' ')[1] === 'b' ? 'black' : 'white'}
                flipped={puzzle.fen.split(' ')[1] === 'b'}
                showCoords={true}
                enableSounds={true}
                lastMove={null}
                check={game.inCheck()}
              />

              {failed && (
                <div className="mt-4 p-4 bg-red-500/10 border border-red-500/30 rounded-lg">
                  <p className="text-red-400 font-medium">Incorrect move. The solution was: <span className="font-mono">{puzzle.solution.join(' ')}</span></p>
                  <button onClick={handleRetryPuzzle} className="mt-2 btn-primary text-sm">Try Again</button>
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
          {/* Rush Header */}
          <div className="card p-4">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className={`w-16 h-16 rounded-xl flex items-center justify-center text-3xl ${rushActive ? 'bg-komaru-accent/20 border-2 border-komaru-accent animate-pulse' : 'bg-komaru-bg border border-komaru-border'}`}>
                  <Flame className={`w-8 h-8 ${rushActive ? 'text-komaru-accent' : 'text-komaru-textMuted'}`} />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-komaru-text">{t('puzzleRush')}</h3>
                  <p className="text-komaru-textMuted">{t('solveAsManyPuzzlesIn3Minutes')}</p>
                </div>
              </div>
              <div className="flex items-center gap-6">
                <div className="text-center">
                  <div className={`text-3xl font-bold font-mono ${rushTime <= 30 ? 'text-red-400 animate-pulse' : 'text-komaru-text'}`}>
                    {formatTime(rushTime)}
                  </div>
                  <div className="text-xs text-komaru-textMuted">Time Remaining</div>
                </div>
                <div className="text-center">
                  <div className="text-3xl font-bold font-mono text-komaru-accent">{rushScore}</div>
                  <div className="text-xs text-komaru-textMuted">Score</div>
                </div>
                {rushActive && (
                  <div className="text-center">
                    <div className="text-3xl font-bold font-mono text-green-400">{rushPuzzleIndex + 1}</div>
                    <div className="text-xs text-komaru-textMuted">Current</div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {!rushActive ? (
            <div className="card flex flex-col items-center justify-center py-16">
              <div className="w-24 h-24 rounded-full bg-komaru-accent/20 border border-komaru-accent/30 flex items-center justify-center mb-6">
                <Flame className="w-12 h-12 text-komaru-accent" />
              </div>
              <h3 className="text-2xl font-bold text-komaru-text mb-2">Puzzle Rush</h3>
              <p className="text-komaru-textMuted text-center max-w-md mb-6">
                You have 3 minutes to solve as many puzzles as possible. Each wrong move costs 10 seconds. How high can you score?
              </p>
              <button onClick={handleStartRush} className="btn-primary text-lg px-8 py-3 flex items-center gap-2">
                <Flame className="w-5 h-5" />
                {t('startRush')}
              </button>
              <div className="mt-6 text-center">
                <p className="text-sm text-komaru-textMuted">{t('bestScore')}: <span className="font-bold text-komaru-accent">12</span></p>
              </div>
            </div>
          ) : (
            <div className="flex flex-col lg:flex-row gap-6">
              <div className="lg:w-64 flex-shrink-0">
                <div className="card p-4">
                  <h3 className="font-semibold text-komaru-text mb-4">{t('progress')}</h3>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-komaru-textMuted">Puzzles Solved</span>
                      <span className="font-bold text-komaru-accent">{rushScore}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-komaru-textMuted">Current Puzzle</span>
                      <span className="font-bold text-komaru-text">{rushPuzzleIndex + 1}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-komaru-textMuted">Time Left</span>
                      <span className={`font-bold font-mono ${rushTime <= 30 ? 'text-red-400' : 'text-komaru-text'}`}>{formatTime(rushTime)}</span>
                    </div>
                    <div className="h-2 bg-komaru-bg rounded-full overflow-hidden mt-4">
                      <div className="h-full bg-komaru-accent transition-all duration-300" style={{ width: `${(rushTime / 180) * 100}%` }} />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex-1">
                <div className="card p-4">
                  <ChessBoard
                    game={rushGame}
                    onMove={handleRushMove}
                    onGameEnd={() => {}}
                    clockRunning={false}
                    orientation={currentRushPuzzle.fen.split(' ')[1] === 'b' ? 'black' : 'white'}
                    flipped={currentRushPuzzle.fen.split(' ')[1] === 'b'}
                    showCoords={true}
                    enableSounds={true}
                    lastMove={null}
                    check={rushGame?.inCheck()}
                  />
                </div>
              </div>
            </div>
          )}

          {rushTime <= 0 && rushScore > 0 && (
            <div className="card p-6 text-center animate-in zoom-in">
              <div className="w-20 h-20 rounded-full bg-green-500/20 flex items-center justify-center mx-auto mb-4">
                <TrophyIcon className="w-10 h-10 text-green-400" />
              </div>
              <h3 className="text-2xl font-bold text-komaru-text mb-2">{t('timesUp')}</h3>
              <p className="text-komaru-textMuted mb-4">{t('youSolvedPuzzles', { count: rushScore })}</p>
              <button onClick={handleStartRush} className="btn-primary flex items-center gap-2 mx-auto">
                <RotateCw className="w-4 h-4" />
                Play Again
              </button>
            </div>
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