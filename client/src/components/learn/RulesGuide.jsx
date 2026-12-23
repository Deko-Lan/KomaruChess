import { useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, CheckCircle2, RotateCcw, Sparkles, Trophy } from 'lucide-react'
import { Chess } from 'chess.js'
import ChessBoard from '../ChessBoard.jsx'
import { isRussianLanguage } from './learningLogic.js'

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const RULES = [
  { id: 'king', titleRu: 'Король', titleEn: 'King', textRu: 'Король ходит на одну клетку в любом направлении. Он не может перейти на поле, которое атакует соперник.', textEn: 'The king moves one square in any direction. It cannot move onto a square attacked by the opponent.', examples: [{ id: 'king-move', fen: '4k3/p7/8/8/8/8/7P/4K3 w - - 0 1', highlights: ['d1', 'e1', 'f1', 'd2', 'e2', 'f2'], hintRu: 'Выберите короля на e1 и посмотрите на его легальные ходы.', hintEn: 'Select the king on e1 and inspect its legal moves.' }] },
  { id: 'queen', titleRu: 'Ферзь', titleEn: 'Queen', textRu: 'Ферзь ходит на любое число клеток по вертикали, горизонтали или диагонали. Другие фигуры не дают ему перепрыгивать.', textEn: 'The queen moves any number of squares along a rank, file, or diagonal. Other pieces block its path.', examples: [{ id: 'queen-lines', fen: '4k3/p7/8/8/3Q4/8/7P/4K3 w - - 0 1', highlights: ['d4', 'd8', 'h4', 'h8'], hintRu: 'Ферзь на d4 показывает прямые и диагональные линии.', hintEn: 'The queen on d4 shows straight and diagonal lines.' }] },
  { id: 'rook', titleRu: 'Ладья', titleEn: 'Rook', textRu: 'Ладья ходит на любое число клеток по вертикали или горизонтали. Между начальной и конечной клетками не должно быть фигур.', textEn: 'The rook moves any number of squares along a rank or file. No piece may block the path.', examples: [{ id: 'rook-lines', fen: '4k3/p7/8/8/3R4/8/7P/4K3 w - - 0 1', highlights: ['d4', 'd8', 'a4', 'h4'], hintRu: 'Проверьте лучи ладьи по вертикали d и горизонтали 4.', hintEn: 'Explore the rook’s rays along the d-file and fourth rank.' }] },
  { id: 'bishop', titleRu: 'Слон', titleEn: 'Bishop', textRu: 'Слон ходит по диагонали на любое число клеток и остаётся на цвете своего исходного поля.', textEn: 'The bishop moves any number of squares diagonally and stays on the same square color.', examples: [{ id: 'bishop-diagonals', fen: '4k3/p7/8/8/3B4/8/7P/4K3 w - - 0 1', highlights: ['d4', 'a1', 'h8', 'a7'], hintRu: 'Слон на d4 может идти только по диагоналям.', hintEn: 'The bishop on d4 can move only along diagonals.' }] },
  { id: 'knight', titleRu: 'Конь', titleEn: 'Knight', textRu: 'Конь ходит буквой «Г»: две клетки в одном направлении и одна в перпендикулярном. Он перепрыгивает через фигуры.', textEn: 'The knight moves in an L shape: two squares in one direction and one perpendicular. It can jump over pieces.', examples: [{ id: 'knight-jump', fen: '4k3/p7/8/8/3N4/8/7P/4K3 w - - 0 1', highlights: ['d4', 'b3', 'b5', 'c2', 'c6', 'e2', 'e6', 'f3', 'f5'], hintRu: 'Конь на d4 имеет до восьми ходов и может перепрыгивать через занятые клетки.', hintEn: 'The knight on d4 can have up to eight moves and can jump over occupied squares.' }] },
  { id: 'pawn', titleRu: 'Пешка', titleEn: 'Pawn', textRu: 'Пешка обычно идёт вперёд на одну клетку, а с исходного поля может пройти две. Она берёт по диагонали и не ходит назад.', textEn: 'A pawn usually moves one square forward, or two from its starting square. It captures diagonally and never moves backward.', examples: [{ id: 'pawn-start', fen: '4k3/8/8/8/8/8/3P4/4K3 w - - 0 1', highlights: ['d2', 'd3', 'd4', 'c3', 'e3'], hintRu: 'Пешка d2 может пойти на d3 или сразу на d4.', hintEn: 'The pawn on d2 can move to d3 or advance two squares to d4.' }] },
  { id: 'castling', titleRu: 'Рокировка', titleEn: 'Castling', textRu: 'Рокировка — один ход королём и ладьёй. Она разрешена, если король и выбранная ладья ещё не ходили, между ними пусто, король не под шахом и не проходит через атакованное поле.', textEn: 'Castling is one move with the king and a rook. It requires an unmoved king and rook, empty squares between them, and a king that is not in check or crossing an attacked square.', examples: [{ id: 'castle', fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', highlights: ['e1', 'c1', 'g1', 'a1', 'h1'], hintRu: 'Попробуйте переместить короля с e1 на g1 или c1.', hintEn: 'Try moving the king from e1 to g1 or c1.' }] },
  { id: 'en-passant', titleRu: 'Взятие на проходе', titleEn: 'En passant', textRu: 'Если пешка соперника проходит две клетки и оказывается рядом, её можно взять так, будто она прошла только одну. Сделать это можно лишь следующим ходом.', textEn: 'If an enemy pawn advances two squares and lands beside your pawn, you may capture it as if it moved one square. This is legal only on the very next move.', examples: [{ id: 'en-passant-capture', fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', highlights: ['e5', 'd5', 'd6'], hintRu: 'Пешка e5 может взять пешку d5 на поле d6.', hintEn: 'The pawn on e5 can capture the pawn on d5 by moving to d6.' }] },
  { id: 'promotion', titleRu: 'Превращение пешки', titleEn: 'Promotion', textRu: 'Дойдя до последней горизонтали, пешка должна превратиться в ферзя, ладью, слона или коня. Короля выбрать нельзя.', textEn: 'When a pawn reaches the last rank, it must promote to a queen, rook, bishop, or knight. A king is not an option.', examples: [{ id: 'promotion-choice', fen: '4k3/P7/8/8/8/8/8/4K3 w - - 0 1', highlights: ['a7', 'a8'], hintRu: 'Продвиньте пешку с a7 на a8 и выберите фигуру.', hintEn: 'Advance the pawn from a7 to a8 and choose a piece.' }] },
  { id: 'check', titleRu: 'Шах', titleEn: 'Check', textRu: 'Шах — нападение на короля. Ответьте одним из трёх способов: уйдите королём, возьмите атакующую фигуру или перекройте линию атаки, если это возможно.', textEn: 'Check means the king is under attack. Respond by moving the king, capturing the attacker, or blocking the attack when possible.', examples: [{ id: 'rook-check', fen: '4k3/8/8/8/8/8/4R3/4K3 w - - 0 1', highlights: ['e2', 'e7', 'e8'], hintRu: 'Поставьте ладью на e7: она объявит шах королю e8.', hintEn: 'Move the rook to e7 to check the king on e8.' }] },
  { id: 'checkmate', titleRu: 'Мат', titleEn: 'Checkmate', textRu: 'Мат — шах, от которого нет легального ответа. Партия заканчивается сразу, и игрок, поставивший мат, выигрывает.', textEn: 'Checkmate is a check with no legal response. The game ends immediately, and the player giving mate wins.', examples: [{ id: 'queen-mate', fen: '7k/6pp/5KQ1/8/8/8/8/8 w - - 0 1', highlights: ['g6', 'g7', 'h8'], hintRu: 'Возьмите пешку на g7 ферзём: белый король защищает ферзя, и это мат.', hintEn: 'Capture the pawn on g7 with the queen. The king protects the queen, delivering mate.' }] },
  { id: 'stalemate', titleRu: 'Пат', titleEn: 'Stalemate', textRu: 'Пат — у игрока, чей ход, нет легальных ходов, но его король не под шахом. Партия заканчивается вничью.', textEn: 'Stalemate occurs when the player to move has no legal move but their king is not in check. The game is drawn.', examples: [{ id: 'stalemate-position', fen: 'k7/8/1QK5/8/8/8/8/8 b - - 0 1', highlights: ['a8', 'b6', 'c6'], hintRu: 'На доске уже пат: у чёрного короля нет легального хода и шаха нет.', hintEn: 'This is stalemate: Black has no legal move and is not in check.' }] },
  { id: 'draws', titleRu: 'Ничья', titleEn: 'Draw rules', textRu: 'Ничья возможна при пате, недостаточном материале, троекратном повторении позиции, правиле 50 ходов или соглашении игроков. Правило 50 ходов действует после 50 ходов каждой стороны без взятия и хода пешкой.', textEn: 'A draw can result from stalemate, insufficient material, threefold repetition, the 50-move rule, or an agreement. The 50-move rule applies after 50 moves by each side without a capture or pawn move.', examples: [
    { id: 'draw-stalemate', labelRu: 'Пат', labelEn: 'Stalemate', fen: 'k7/8/1QK5/8/8/8/8/8 b - - 0 1', highlights: ['a8', 'b6', 'c6'], hintRu: 'Пат автоматически завершает партию вничью.', hintEn: 'Stalemate ends the game as a draw.' },
    { id: 'draw-material', labelRu: 'Недостаточно материала', labelEn: 'Insufficient material', fen: '4k3/8/8/8/8/8/8/4K3 w - - 0 1', highlights: ['e1', 'e8'], hintRu: 'Только два короля не могут поставить мат.', hintEn: 'Two lone kings cannot deliver checkmate.' },
    { id: 'draw-repetition', labelRu: 'Троекратное повторение', labelEn: 'Threefold repetition', fen: '1n2k3/8/8/8/8/8/8/1N2K3 w - - 0 1', highlights: ['b1', 'c3', 'b8', 'c6'], hintRu: 'Нажмите «Показать повторение», чтобы повторить позицию три раза.', hintEn: 'Choose “Show repetition” to make the same position occur three times.' },
    { id: 'draw-fifty', labelRu: 'Правило 50 ходов', labelEn: '50-move rule', fen: '4k3/8/8/8/8/8/8/R3K3 w - - 99 1', highlights: ['a1', 'a2'], hintRu: 'На счётчике уже 99 полуходов: тихий ход ладьёй достигает порога.', hintEn: 'The counter is at 99 half-moves: a quiet rook move reaches the threshold.' },
    { id: 'draw-agreement', labelRu: 'Соглашение', labelEn: 'Agreement', fen: START_FEN, highlights: ['e1', 'e8'], hintRu: 'Игроки могут согласиться на ничью, если регламент это допускает.', hintEn: 'Players may agree to a draw when tournament rules allow it.' },
  ] },
]

const COPY = {
  ru: {
    title: 'Правила шахмат', subtitle: 'Выберите тему, изучите позицию и попробуйте легальные ходы на доске.', progress: 'Изучено правил', examples: 'Примеры', reset: 'Сбросить пример', mark: 'Отметить как изученное', marked: 'Изучено', reward: 'Завершите все темы, чтобы получить 20 монет', claim: 'Награда получена: 20 монет', already: 'Награда за этот модуль уже получена', showRepetition: 'Показать повторение', check: 'Шах: королю нужно ответить.', mate: 'Мат: партия завершена.', stalemate: 'Пат: ничья.', draw: 'Позиция завершилась вничью.', move: 'Ход сделан.', drawExample: 'Примеры ничьей',
  },
  en: {
    title: 'Chess rules', subtitle: 'Choose a topic, study the position, and try legal moves on the board.', progress: 'Rules learned', examples: 'Examples', reset: 'Reset example', mark: 'Mark as learned', marked: 'Learned', reward: 'Learn every topic to earn 20 coins', claim: 'Reward earned: 20 coins', already: 'The reward for this module was already claimed', showRepetition: 'Show repetition', check: 'Check: the king must respond.', mate: 'Checkmate: the game is over.', stalemate: 'Stalemate: the game is drawn.', draw: 'The position ended in a draw.', move: 'Move played.', drawExample: 'Draw examples',
  },
}

const RULES_BOARD_TIME_CONTROL = Object.freeze({ id: 'rules-untimed', label: 'Untimed', initial: 0, increment: 0 })

function copyMoves(moves) {
  return moves.map(move => ({ from: move.from, to: move.to, promotion: move.promotion }))
}

export function validateRulesMoveFromFen(startFen, history, move, resultingFen) {
  if (typeof startFen !== 'string' || !Array.isArray(history) || !move || typeof move.from !== 'string' || typeof move.to !== 'string' || typeof resultingFen !== 'string') return null
  try {
    const nextGame = new Chess(startFen)
    for (const previousMove of copyMoves(history)) {
      if (!nextGame.move(previousMove)) return null
    }
    if (nextGame.isGameOver() || nextGame.turn() !== 'w' || move.color !== 'w') return null
    const legalMove = nextGame.moves({ verbose: true }).find(candidate => (
      candidate.from === move.from && candidate.to === move.to && (candidate.promotion || null) === (move.promotion || null)
    ))
    if (!legalMove) return null
    const appliedMove = nextGame.move({ from: legalMove.from, to: legalMove.to, promotion: legalMove.promotion })
    if (!appliedMove || appliedMove.color !== 'w' || nextGame.fen() !== resultingFen) return null
    if (typeof move.san === 'string' && move.san !== appliedMove.san) return null
    return { game: nextGame, move: appliedMove }
  } catch {
    return null
  }
}

export default function RulesGuide({ language = 'ru', onReward }) {
  const isRu = isRussianLanguage(language)
  const copy = isRu ? COPY.ru : COPY.en
  const [selectedRuleId, setSelectedRuleId] = useState('king')
  const [selectedExampleId, setSelectedExampleId] = useState(RULES[0].examples[0].id)
  const [visitedExamples, setVisitedExamples] = useState(() => new Set([`${RULES[0].id}:${RULES[0].examples[0].id}`]))
  const [learnedRules, setLearnedRules] = useState(() => new Set())
  const learnedRulesRef = useRef(new Set())
  const [game, setGame] = useState(() => new Chess(RULES[0].examples[0].fen))
  const [boardKey, setBoardKey] = useState(0)
  const [ruleStatus, setRuleStatus] = useState('')
  const [rewardClaimed, setRewardClaimed] = useState(false)
  const [rewardNotice, setRewardNotice] = useState('')

  const selectedRule = RULES.find(rule => rule.id === selectedRuleId) || RULES[0]
  const selectedExample = selectedRule.examples.find(example => example.id === selectedExampleId) || selectedRule.examples[0]
  const visitedCurrentRule = useMemo(
    () => selectedRule.examples.every(example => visitedExamples.has(`${selectedRule.id}:${example.id}`)),
    [selectedRule, visitedExamples],
  )

  useEffect(() => {
    setGame(new Chess(selectedExample.fen))
    setRuleStatus('')
  }, [selectedExample])

  const visitExample = (rule, example) => {
    setVisitedExamples(previous => {
      const next = new Set(previous)
      next.add(`${rule.id}:${example.id}`)
      return next
    })
  }

  const selectRule = (rule) => {
    const firstExample = rule.examples[0]
    setSelectedRuleId(rule.id)
    setSelectedExampleId(firstExample.id)
    setGame(new Chess(firstExample.fen))
    setRuleStatus('')
    setBoardKey(previous => previous + 1)
    visitExample(rule, firstExample)
  }

  const selectExample = (example) => {
    setSelectedExampleId(example.id)
    setGame(new Chess(example.fen))
    setRuleStatus('')
    setBoardKey(previous => previous + 1)
    visitExample(selectedRule, example)
  }

  const handleMove = (move, fen) => {
    if (!selectedRule || !selectedExample || learnedRulesRef.current.has(selectedRule.id) || game.isGameOver()) return
    const validated = validateRulesMoveFromFen(selectedExample.fen, game.history({ verbose: true }), move, fen)
    if (!validated) return
    const { game: nextGame, move: appliedMove } = validated
    setGame(nextGame)
    visitExample(selectedRule, selectedExample)
    if (nextGame.isCheckmate()) setRuleStatus(copy.mate)
    else if (nextGame.isStalemate()) setRuleStatus(copy.stalemate)
    else if (nextGame.isDraw()) setRuleStatus(copy.draw)
    else if (nextGame.inCheck()) setRuleStatus(copy.check)
    else setRuleStatus(`${appliedMove.san}. ${copy.move}`)
  }

  const resetExample = () => {
    setGame(new Chess(selectedExample.fen))
    setBoardKey(previous => previous + 1)
    setRuleStatus('')
  }

  const showRepetition = () => {
    const repeatedGame = new Chess(selectedExample.fen)
    const sequence = [
      { from: 'b1', to: 'c3' }, { from: 'b8', to: 'c6' },
      { from: 'c3', to: 'b1' }, { from: 'c6', to: 'b8' },
      { from: 'b1', to: 'c3' }, { from: 'b8', to: 'c6' },
      { from: 'c3', to: 'b1' }, { from: 'c6', to: 'b8' },
    ]
    sequence.forEach(move => repeatedGame.move(move))
    setGame(repeatedGame)
    setRuleStatus(repeatedGame.isThreefoldRepetition() ? (isRu ? 'Одна и та же позиция возникла три раза.' : 'The same position occurred three times.') : copy.draw)
    visitExample(selectedRule, selectedExample)
  }

  const markLearned = () => {
    if (!visitedCurrentRule || learnedRulesRef.current.has(selectedRule.id)) return
    const nextLearned = new Set(learnedRulesRef.current)
    nextLearned.add(selectedRule.id)
    learnedRulesRef.current = nextLearned
    setLearnedRules(nextLearned)
    if (nextLearned.size === RULES.length && !rewardClaimed) {
      const awarded = onReward?.(20, 'learn:module:rules:v1')
      setRewardClaimed(true)
      setRewardNotice(awarded ? copy.claim : copy.already)
    }
  }

  return (
    <section className="space-y-4" data-testid="learn-rules">
      <header className="rounded-2xl border border-komaru-border bg-komaru-card p-5">
        <div className="flex items-start gap-3">
          <BookOpen className="mt-1 h-6 w-6 shrink-0 text-komaru-accent" aria-hidden="true" />
          <div>
            <h2 className="text-xl font-bold text-komaru-text">{copy.title}</h2>
            <p className="mt-1 text-sm text-komaru-textMuted">{copy.subtitle}</p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-komaru-border pt-4">
          <p className="text-sm text-komaru-textMuted" data-testid="rules-progress"><Sparkles className="mr-1 inline h-4 w-4 text-komaru-accent" aria-hidden="true" />{copy.progress}: {learnedRules.size}/{RULES.length}</p>
          <p className="text-xs text-komaru-textMuted" role="status">{rewardNotice || copy.reward}</p>
        </div>
      </header>

      <div className="grid gap-4 xl:grid-cols-[minmax(15rem,0.8fr)_minmax(0,1.6fr)]">
        <nav className="max-h-[42rem] space-y-2 overflow-y-auto rounded-2xl border border-komaru-border bg-komaru-card p-3 scrollbar-thin" aria-label={isRu ? 'Темы правил' : 'Rule topics'}>
          {RULES.map((rule, index) => {
            const active = selectedRule.id === rule.id
            const learned = learnedRules.has(rule.id)
            return (
              <button
                key={rule.id}
                aria-pressed={active}
                className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors ${active ? 'border-komaru-accent bg-komaru-accent/10' : 'border-komaru-border bg-komaru-bg hover:border-komaru-accent/60'}`}
                data-testid={`rules-topic-${rule.id}`}
                onClick={() => selectRule(rule)}
                type="button"
              >
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm font-semibold ${learned ? 'bg-komaru-accent/15 text-komaru-accent' : 'bg-komaru-card text-komaru-textMuted'}`}>
                  {learned ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : index + 1}
                </span>
                <span className="min-w-0 flex-1 truncate font-medium text-komaru-text">{isRu ? rule.titleRu : rule.titleEn}</span>
                {active && <span className="h-2 w-2 rounded-full bg-komaru-accent" aria-hidden="true" />}
              </button>
            )
          })}
        </nav>

        <article className="space-y-4 rounded-2xl border border-komaru-border bg-komaru-card p-4 sm:p-5" data-testid="rules-detail">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-xl font-bold text-komaru-text">{isRu ? selectedRule.titleRu : selectedRule.titleEn}</h3>
              <span className="rounded-full border border-komaru-border px-2.5 py-1 text-xs text-komaru-textMuted">{copy.examples}: {selectedRule.examples.length}</span>
            </div>
            <p className="mt-2 text-sm leading-6 text-komaru-textMuted">{isRu ? selectedRule.textRu : selectedRule.textEn}</p>
          </div>

          {selectedRule.examples.length > 1 && (
            <div className="rounded-xl border border-komaru-border bg-komaru-bg p-3">
              <p className="mb-2 text-xs font-semibold text-komaru-textMuted">{copy.drawExample}</p>
              <div className="flex flex-wrap gap-2">
                {selectedRule.examples.map(example => (
                  <button
                    key={example.id}
                    aria-pressed={selectedExample.id === example.id}
                    className={`rounded-lg border px-3 py-2 text-sm transition-colors ${selectedExample.id === example.id ? 'border-komaru-accent bg-komaru-accent/10 text-komaru-accent' : 'border-komaru-border text-komaru-textMuted hover:text-komaru-text'}`}
                    data-testid={`rules-example-${example.id}`}
                    onClick={() => selectExample(example)}
                    type="button"
                  >
                    {isRu ? example.labelRu : example.labelEn}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-xl border border-komaru-border bg-komaru-bg p-2 sm:p-3" data-testid="rules-board">
            <ChessBoard
              key={boardKey}
              game={game}
              onMove={handleMove}
              onGameEnd={() => {}}
              orientation="white"
              flipped={false}
              showCoords={true}
              enableSounds={false}
              timeControl={RULES_BOARD_TIME_CONTROL}
              clockRunning={false}
              showTimerSidebar={false}
              highlightSquares={selectedExample.highlights}
              lastMove={null}
              check={game.inCheck()}
              gameDisabled={game.isGameOver() || game.turn() !== 'w' || learnedRules.has(selectedRule.id) || learnedRulesRef.current.has(selectedRule.id)}
              whiteName={isRu ? 'Белые' : 'White'}
              blackName={isRu ? 'Чёрные' : 'Black'}
            />
          </div>
          <div className="rounded-xl border border-komaru-border bg-komaru-bg p-4">
            <p className="text-sm leading-6 text-komaru-textMuted">{isRu ? selectedExample.hintRu : selectedExample.hintEn}</p>
            {ruleStatus && <p className="mt-2 text-sm font-medium text-komaru-accent" data-testid="rules-status" role="status">{ruleStatus}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              {selectedExample.id === 'draw-repetition' && <button className="btn-secondary" data-testid="rules-show-repetition" onClick={showRepetition} type="button">{copy.showRepetition}</button>}
              <button className="btn-outline inline-flex items-center gap-2" data-testid="rules-reset-example" onClick={resetExample} type="button"><RotateCcw className="h-4 w-4" aria-hidden="true" />{copy.reset}</button>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-komaru-border pt-4">
            <span className="text-xs text-komaru-textMuted">{learnedRules.size}/{RULES.length}</span>
            <button
              className="btn-primary inline-flex items-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
              data-testid="rules-mark-learned"
              disabled={!visitedCurrentRule || learnedRules.has(selectedRule.id)}
              onClick={markLearned}
              type="button"
            >
              <Trophy className="h-4 w-4" aria-hidden="true" />
              {learnedRules.has(selectedRule.id) ? copy.marked : copy.mark}
            </button>
          </div>
        </article>
      </div>
    </section>
  )
}
