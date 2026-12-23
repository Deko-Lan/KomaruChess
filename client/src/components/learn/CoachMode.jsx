import { useEffect, useMemo, useRef, useState } from 'react'
import { Bot, Lightbulb, RotateCcw, Undo2, Trophy } from 'lucide-react'
import { Chess } from 'chess.js'
import ChessBoard from '../ChessBoard.jsx'
import { classifyMoveQuality, evaluateMoveQuality } from '../../utils/botSearch.js'
import { getMoveQualityClass } from '../../utils/chess.js'
import { chooseEasyBotMove, getCoachComment, isRussianLanguage, replayCoachMoves } from './learningLogic.js'

const REWARD_ID = 'learn:module:coach:v1'
const REWARD_AMOUNT = 25
const MOVES_FOR_REWARD = 3
const MOVE_QUALITY_COPY = {
  ru: { brilliant: 'Блестящий ход', best: 'Лучший ход', excellent: 'Отличный ход', good: 'Хороший ход', inaccuracy: 'Неточность', mistake: 'Ошибка', blunder: 'Зевок' },
  en: { brilliant: 'Brilliant', best: 'Best move', excellent: 'Excellent', good: 'Good', inaccuracy: 'Inaccuracy', mistake: 'Mistake', blunder: 'Blunder' },
}

const COPY = {
  ru: {
    title: 'Тренерский режим', subtitle: 'Сыграйте за белых против локального соперника. После каждого хода тренер подскажет, на что обратить внимание.', white: 'Вы играете белыми', bot: 'Локальный соперник', notes: 'Заметки тренера', start: 'Начните с контроля центра и развития фигур. После каждого хода проверьте угрозы соперника и безопасность своих фигур.', thinking: 'Соперник выбирает ход…', yourTurn: 'Ваш ход.', reset: 'Новая партия', takeBack: 'Взять ход назад', reward: 'Завершите 3 своих хода, чтобы открыть награду', claim: 'Забрать 25 монет', claimed: 'Награда уже получена', rewardEarned: 'Вы получили 25 монет.', noMoves: 'Сделайте хотя бы один ход, чтобы использовать отмену.', checkmate: 'Мат. Партия завершена.', stalemate: 'Пат. Ничья.', draw: 'Ничья.', check: 'Король под шахом.', practice: 'Ходы', moveNumber: (number) => `${number}.`,
  },
  en: {
    title: 'Coach mode', subtitle: 'Play White against a local opponent. After every move, the coach points out what to watch next.', white: 'You play White', bot: 'Local opponent', notes: 'Coach notes', start: 'Start by controlling the center and developing your pieces. After every move, check the opponent’s threats and the safety of your pieces.', thinking: 'The opponent is choosing a move…', yourTurn: 'Your move.', reset: 'New game', takeBack: 'Take back a turn', reward: 'Complete 3 of your moves to unlock the reward', claim: 'Claim 25 coins', claimed: 'Reward already claimed', rewardEarned: 'You earned 25 coins.', noMoves: 'Make a move before using take-back.', checkmate: 'Checkmate. The game is over.', stalemate: 'Stalemate. The game is drawn.', draw: 'Draw.', check: 'The king is in check.', practice: 'Moves', moveNumber: (number) => `${number}.`,
  },
}

function recordMove(move) {
  return {
    from: move.from,
    to: move.to,
    promotion: move.promotion,
    color: move.color,
    san: move.san,
    piece: move.piece,
    captured: move.captured,
    flags: move.flags,
  }
}

function gameStatus(game, copy) {
  if (game.isCheckmate()) return copy.checkmate
  if (game.isStalemate()) return copy.stalemate
  if (game.isDraw()) return copy.draw
  if (game.inCheck()) return copy.check
  return copy.yourTurn
}

export default function CoachMode({ language = 'ru', onReward }) {
  const isRu = isRussianLanguage(language)
  const copy = isRu ? COPY.ru : COPY.en
  const [game, setGame] = useState(() => new Chess())
  const [moveList, setMoveList] = useState([])
  const [comments, setComments] = useState(() => [{ id: 'intro', text: COPY.ru.start, color: 'coach' }])
  const [thinking, setThinking] = useState(false)
  const [userMoveCount, setUserMoveCount] = useState(0)
  const [rewardClaimed, setRewardClaimed] = useState(false)
  const [rewardNotice, setRewardNotice] = useState('')
  const [boardKey, setBoardKey] = useState(0)
  const movesRef = useRef([])
  const thinkingRef = useRef(false)
  const botTimerRef = useRef(null)

  useEffect(() => {
    if (movesRef.current.length === 0) setComments([{ id: 'intro', text: copy.start, color: 'coach' }])
  }, [copy])

  useEffect(() => () => {
    if (botTimerRef.current !== null) clearTimeout(botTimerRef.current)
  }, [])

  const displayedMoves = useMemo(() => moveList.map((move, index) => {
    const number = Math.floor(index / 2) + 1
    return `${number}${index % 2 === 0 ? '.' : '…'} ${move}`
  }).join(' '), [moveList])

  const handleMove = (move) => {
    if (!move || thinkingRef.current || move.color !== 'w') return
    const nextRecords = [...movesRef.current, recordMove(move)]
    const nextGame = replayCoachMoves(nextRecords)
    movesRef.current = nextRecords
    setGame(nextGame)
    setMoveList(nextGame.history())
    const moveEvaluation = evaluateMoveQuality(game, nextGame, move)
    const quality = classifyMoveQuality(moveEvaluation.loss, moveEvaluation)
    setComments(previous => [...previous, { id: `move-${nextRecords.length}`, text: getCoachComment(move, nextGame, language), color: move.color, quality }])
    const playedByUser = nextRecords.filter(item => item.color === 'w').length
    setUserMoveCount(playedByUser)

    if (nextGame.isGameOver()) return
    thinkingRef.current = true
    setThinking(true)
    botTimerRef.current = setTimeout(() => {
      const botBefore = replayCoachMoves(movesRef.current)
      const qualityBefore = replayCoachMoves(movesRef.current)
      const selectedMove = chooseEasyBotMove(botBefore)
      if (!selectedMove) {
        thinkingRef.current = false
        setThinking(false)
        return
      }
      const appliedMove = botBefore.move({ from: selectedMove.from, to: selectedMove.to, promotion: selectedMove.promotion })
      if (!appliedMove) {
        thinkingRef.current = false
        setThinking(false)
        return
      }
      const botRecords = [...movesRef.current, recordMove(appliedMove)]
      const botGame = replayCoachMoves(botRecords)
      movesRef.current = botRecords
      setGame(botGame)
      setMoveList(botGame.history())
      const moveEvaluation = evaluateMoveQuality(qualityBefore, botGame, appliedMove)
      const quality = classifyMoveQuality(moveEvaluation.loss, moveEvaluation)
      setComments(previous => [...previous, { id: `move-${botRecords.length}`, text: getCoachComment(appliedMove, botGame, language), color: appliedMove.color, quality }])
      thinkingRef.current = false
      setThinking(false)
    }, 450)
  }

  const takeBack = () => {
    if (botTimerRef.current !== null) clearTimeout(botTimerRef.current)
    botTimerRef.current = null
    thinkingRef.current = false
    setThinking(false)
    const lastMove = movesRef.current.at(-1)
    if (!lastMove) return
    const pliesToRemove = lastMove.color === 'b' ? 2 : 1
    const remaining = movesRef.current.slice(0, Math.max(0, movesRef.current.length - pliesToRemove))
    const restoredGame = replayCoachMoves(remaining)
    movesRef.current = remaining
    setGame(restoredGame)
    setMoveList(restoredGame.history())
    setComments(previous => previous.slice(0, Math.max(1, previous.length - pliesToRemove)))
    setUserMoveCount(remaining.filter(move => move.color === 'w').length)
    setBoardKey(previous => previous + 1)
    setRewardNotice('')
  }

  const resetGame = () => {
    if (botTimerRef.current !== null) clearTimeout(botTimerRef.current)
    botTimerRef.current = null
    thinkingRef.current = false
    setThinking(false)
    const newGame = new Chess()
    movesRef.current = []
    setGame(newGame)
    setMoveList([])
    setComments([{ id: 'intro', text: copy.start, color: 'coach' }])
    setUserMoveCount(0)
    setBoardKey(previous => previous + 1)
    setRewardNotice('')
  }

  const claimReward = () => {
    const awarded = onReward?.(REWARD_AMOUNT, REWARD_ID)
    setRewardClaimed(true)
    setRewardNotice(awarded ? copy.rewardEarned : copy.claimed)
  }

  return (
    <section className="space-y-4" data-testid="learn-coach">
      <header className="rounded-2xl border border-komaru-border bg-komaru-card p-5">
        <div className="flex items-start gap-3">
          <Lightbulb className="mt-1 h-6 w-6 shrink-0 text-komaru-accent" aria-hidden="true" />
          <div>
            <h2 className="text-xl font-bold text-komaru-text">{copy.title}</h2>
            <p className="mt-1 text-sm leading-6 text-komaru-textMuted">{copy.subtitle}</p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-komaru-border pt-4">
          <div className="flex flex-wrap items-center gap-3 text-sm text-komaru-textMuted">
            <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-komaru-accent" />{copy.white}</span>
            <span className="inline-flex items-center gap-2"><Bot className="h-4 w-4 text-komaru-textMuted" aria-hidden="true" />{copy.bot}</span>
          </div>
          <span className="text-sm text-komaru-accent" data-testid="coach-status" role="status">{thinking ? copy.thinking : gameStatus(game, copy)}</span>
        </div>
      </header>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(18rem,0.75fr)]">
        <div className="space-y-4 rounded-2xl border border-komaru-border bg-komaru-card p-3 sm:p-4">
          <div data-testid="coach-board" key={boardKey}>
            <ChessBoard
              game={game}
              onMove={handleMove}
              onGameEnd={() => {}}
              orientation="white"
              flipped={false}
              showCoords={true}
              enableSounds={true}
              highlightSquares={[]}
              lastMove={null}
              check={game.inCheck()}
              gameDisabled={thinking || game.isGameOver()}
              isOpponentTurn={thinking}
              showTimerSidebar={false}
              whiteName={isRu ? 'Вы' : 'You'}
              blackName={isRu ? 'Тренер' : 'Coach'}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-outline inline-flex items-center gap-2" data-testid="coach-reset" onClick={resetGame} type="button"><RotateCcw className="h-4 w-4" aria-hidden="true" />{copy.reset}</button>
            <button className="btn-secondary inline-flex items-center gap-2 disabled:cursor-not-allowed disabled:opacity-50" data-testid="coach-take-back" disabled={moveList.length === 0 && !thinking} onClick={takeBack} type="button"><Undo2 className="h-4 w-4" aria-hidden="true" />{copy.takeBack}</button>
          </div>
        </div>

        <aside className="flex min-h-[24rem] flex-col rounded-2xl border border-komaru-border bg-komaru-card p-4">
          <div className="flex items-center justify-between gap-3 border-b border-komaru-border pb-3">
            <h3 className="font-semibold text-komaru-text">{copy.notes}</h3>
            <span className="rounded-full border border-komaru-border bg-komaru-bg px-2.5 py-1 text-xs text-komaru-textMuted" data-testid="coach-move-count">{copy.practice}: {moveList.length}</span>
          </div>
          {displayedMoves && <p className="mt-3 break-words font-mono text-xs leading-5 text-komaru-textMuted" data-testid="coach-move-list">{displayedMoves}</p>}
          <ol className="mt-3 flex-1 space-y-3 overflow-y-auto pr-1 scrollbar-thin" data-testid="coach-comments">
            {comments.map(comment => (
              <li key={comment.id} className={`rounded-xl border p-3 ${comment.color === 'b' ? 'border-komaru-border bg-komaru-bg' : 'border-komaru-accent/30 bg-komaru-bg'}`} data-testid="coach-comment">
                {comment.quality && <span data-testid="coach-move-quality" data-move-quality={comment.quality} className={`mb-2 inline-flex rounded-full border border-komaru-border bg-komaru-card px-2 py-1 text-xs font-semibold ${getMoveQualityClass(comment.quality)}`}>{MOVE_QUALITY_COPY[isRu ? 'ru' : 'en'][comment.quality]}</span>}
                <p className="text-sm leading-6 text-komaru-textMuted">{comment.text}</p>
              </li>
            ))}
          </ol>
          <div className="mt-4 border-t border-komaru-border pt-4">
            <div className="mb-3 flex items-center justify-between gap-3 text-xs text-komaru-textMuted">
              <span data-testid="coach-reward-progress">{copy.reward}: {Math.min(userMoveCount, MOVES_FOR_REWARD)}/{MOVES_FOR_REWARD}</span>
              <span>{rewardNotice}</span>
            </div>
            <button
              className="btn-primary inline-flex w-full items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
              data-testid="coach-claim-reward"
              disabled={userMoveCount < MOVES_FOR_REWARD || thinking || rewardClaimed}
              onClick={claimReward}
              type="button"
            >
              <Trophy className="h-4 w-4" aria-hidden="true" />
              {rewardClaimed ? copy.claimed : copy.claim}
            </button>
          </div>
        </aside>
      </div>
    </section>
  )
}
