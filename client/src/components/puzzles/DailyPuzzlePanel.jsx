import { useCallback, useState } from 'react'
import { CalendarDays, Check, Gift, RotateCw, Star, X } from 'lucide-react'
import { Chess } from 'chess.js'
import ChessBoard from '../ChessBoard'
import { useAudio } from '../../hooks/useAudio'
import { readDailyPuzzleRecord, writeDailyPuzzleRecord } from '../../utils/puzzleModes'

const copy = (lang, ru, en) => (lang || 'ru').startsWith('ru') ? ru : en
const RUSSIAN_PUZZLE_TITLES = {
  'Mate in 1': 'Мат в 1 ход',
  'Knight Fork': 'Вилка конём',
  'Discovered Attack': 'Открытое нападение',
  'Bishop Sacrifice': 'Жертва слона',
  'Winning the Queen': 'Выигрыш ферзя',
  'Queen Takes d6': 'Ферзь берёт d6',
}

function formatDate(dateKey, lang) {
  const [year, month, day] = dateKey.split('-').map(Number)
  return new Intl.DateTimeFormat((lang || 'ru').startsWith('ru') ? 'ru-RU' : 'en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, month - 1, day))
}

export default function DailyPuzzlePanel({ dateKey, puzzle, user, lang = 'ru', awardCoins, onSolve }) {
  const userId = user?.id || 'guest'
  const puzzleTitle = (lang || 'ru').startsWith('ru') ? (RUSSIAN_PUZZLE_TITLES[puzzle.title] || puzzle.title) : puzzle.title
  const [dailyRecord, setDailyRecord] = useState(() => readDailyPuzzleRecord(userId, dateKey))
  const [game, setGame] = useState(() => new Chess(puzzle.fen))
  const [moveIndex, setMoveIndex] = useState(0)
  const [failed, setFailed] = useState(false)
  const { playMove, playCapture, playCheck, playGameEnd, playError, playNotification } = useAudio()

  const resetPuzzle = useCallback(() => {
    setGame(new Chess(puzzle.fen))
    setMoveIndex(0)
    setFailed(false)
  }, [puzzle.fen])

  const handleMove = useCallback((move) => {
    if (!move || dailyRecord.solved || failed) return

    const nextGame = new Chess(game.fen())
    nextGame.move({ from: move.from, to: move.to, promotion: move.promotion })
    const expectedMove = puzzle.solution[moveIndex]

    if (move.san !== expectedMove) {
      const nextRecord = { ...dailyRecord, hadWrongMove: true }
      writeDailyPuzzleRecord(userId, dateKey, nextRecord)
      setDailyRecord(nextRecord)
      setGame(nextGame)
      setFailed(true)
      playError()
      return
    }

    if (move.flags.includes('c') || move.flags.includes('e')) playCapture()
    else playMove()
    if (nextGame.inCheck()) playCheck()

    let nextMoveIndex = moveIndex + 1
    const playerColor = puzzle.fen.split(' ')[1]
    while (nextMoveIndex < puzzle.solution.length && nextGame.turn() !== playerColor) {
      const reply = nextGame.move(puzzle.solution[nextMoveIndex])
      nextMoveIndex += 1
      if (reply.flags.includes('c') || reply.flags.includes('e')) playCapture()
      else playMove()
      if (nextGame.inCheck()) playCheck()
    }

    setGame(nextGame)
    setMoveIndex(nextMoveIndex)
    if (nextMoveIndex >= puzzle.solution.length) {
      const nextRecord = { ...dailyRecord, solved: true }
      writeDailyPuzzleRecord(userId, dateKey, nextRecord)
      setDailyRecord(nextRecord)
      onSolve?.(`daily:${dateKey}`)
      awardCoins?.(5, `puzzle:daily:${userId}:${dateKey}:solve`)
      if (!dailyRecord.hadWrongMove) awardCoins?.(5, `puzzle:daily:${userId}:${dateKey}:first-attempt`)
      playGameEnd(true)
      playNotification()
    }
  }, [dailyRecord, failed, game, puzzle, moveIndex, userId, dateKey, onSolve, awardCoins, playCapture, playMove, playCheck, playGameEnd, playError, playNotification])

  return (
    <div className="flex flex-col gap-6">
      <section className="card p-4 md:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-komaru-accent/40 bg-komaru-accent/10 px-3 py-1 text-sm font-medium text-komaru-accent">
              <CalendarDays className="h-4 w-4" />
              <span>{formatDate(dateKey, lang)}</span>
            </div>
            <h2 className="text-xl font-bold text-komaru-text">{copy(lang, 'Задача дня', 'Daily puzzle')}</h2>
            <p className="mt-1 text-sm text-komaru-textMuted">{puzzleTitle} · {copy(lang, 'Рейтинг', 'Rating')} {puzzle.rating}</p>
          </div>
          <div className="rounded-xl border border-komaru-border bg-komaru-bg px-4 py-3 text-sm text-komaru-textMuted">
            <div className="flex items-center gap-2 font-semibold text-komaru-text"><Gift className="h-4 w-4 text-komaru-accent" />{copy(lang, 'Награда за решение: 5 монет', 'Solve reward: 5 coins')}</div>
            <div className="mt-1 flex items-center gap-2"><Star className="h-4 w-4 text-amber-400" />{copy(lang, 'Ещё 5 монет за решение без ошибок', 'Earn 5 more coins with no mistakes')}</div>
          </div>
        </div>
      </section>

      {dailyRecord.solved ? (
        <section className="card p-8 text-center" role="status">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-500/15 text-green-400"><Check className="h-8 w-8" /></div>
          <h3 className="text-xl font-bold text-komaru-text">{copy(lang, 'Задача на сегодня решена', 'Today’s puzzle is complete')}</h3>
          <p className="mt-2 text-komaru-textMuted">{copy(lang, 'Вернитесь за новой задачей завтра.', 'Come back tomorrow for a new puzzle.')}</p>
          {!dailyRecord.hadWrongMove && <p className="mt-2 text-sm font-medium text-komaru-accent">{copy(lang, 'Бонус за первую попытку получен.', 'First-attempt bonus claimed.')}</p>}
        </section>
      ) : (
        <div className="flex flex-col gap-6 lg:flex-row">
          <section className="flex-1 card p-4">
            <ChessBoard
              game={game}
              onMove={handleMove}
              onGameEnd={() => {}}
              clockRunning={false}
              orientation={puzzle.fen.split(' ')[1] === 'b' ? 'black' : 'white'}
              flipped={puzzle.fen.split(' ')[1] === 'b'}
              showCoords
              enableSounds
              lastMove={null}
              check={game.inCheck()}
            />
            {failed && (
              <div className="mt-4 flex flex-col gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-4 sm:flex-row sm:items-center sm:justify-between" role="alert">
                <div className="flex items-start gap-2 text-red-300"><X className="mt-0.5 h-4 w-4 shrink-0" /><span>{copy(lang, 'Неверный ход. Бонус за первую попытку уже недоступен, но задачу можно решить сегодня.', 'That move was incorrect. The first-attempt bonus is no longer available, but you can still solve today’s puzzle.')}</span></div>
                <button onClick={resetPuzzle} className="btn-outline shrink-0"><RotateCw className="mr-1 inline h-4 w-4" />{copy(lang, 'Попробовать снова', 'Try again')}</button>
              </div>
            )}
          </section>
          <aside className="card h-fit p-4 lg:w-72">
            <h3 className="font-semibold text-komaru-text">{copy(lang, 'Правила дня', 'Today’s challenge')}</h3>
            <p className="mt-2 text-sm text-komaru-textMuted">{copy(lang, 'Решите задачу один раз за местную календарную дату. Повторные попытки не выдают награду повторно.', 'Solve the puzzle once per local calendar date. Replays cannot claim the reward again.')}</p>
            <p className="mt-3 text-sm text-komaru-textMuted">{dailyRecord.hadWrongMove ? copy(lang, 'Бонус первой попытки уже потерян.', 'The first-attempt bonus has been forfeited.') : copy(lang, 'Первый верный вариант без ошибок даёт бонус.', 'Solve without a mistake to earn the first-attempt bonus.')}</p>
          </aside>
        </div>
      )}
    </div>
  )
}
