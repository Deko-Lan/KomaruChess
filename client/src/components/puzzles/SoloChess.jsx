import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, Crown, RotateCw, Shield, Target } from 'lucide-react'
import { useAudio } from '../../hooks/useAudio'
import {
  applySoloCapture,
  findSoloCaptureTargets,
  readCompletedSoloLevels,
  remainingSoloCaptures,
  writeCompletedSoloLevels,
} from '../../utils/puzzleModes'
import { SOLO_CHESS_LEVELS, SOLO_CHESS_TIERS } from './soloChessLevels'

const copy = (lang, ru, en) => (lang || 'ru').startsWith('ru') ? ru : en
const PIECE_GLYPHS = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
}
const PIECE_NAMES = {
  k: ['король', 'king'],
  q: ['ферзь', 'queen'],
  r: ['ладья', 'rook'],
  b: ['слон', 'bishop'],
  n: ['конь', 'knight'],
  p: ['пешка', 'pawn'],
}
const TIER_NAMES = {
  beginner: ['Начинающий', 'Beginner'],
  amateur: ['Любитель', 'Amateur'],
  master: ['Мастер', 'Master'],
}

const pieceLabel = (piece, lang) => `${PIECE_NAMES[piece.type][(lang || 'ru').startsWith('ru') ? 0 : 1]} (${piece.square})`

export default function SoloChess({ user, lang = 'ru', awardCoins, onSolve }) {
  const userId = user?.id || 'guest'
  const [activeTier, setActiveTier] = useState(SOLO_CHESS_TIERS[0])
  const [selectedLevelId, setSelectedLevelId] = useState(SOLO_CHESS_LEVELS[0].id)
  const level = useMemo(() => SOLO_CHESS_LEVELS.find((item) => item.id === selectedLevelId) || SOLO_CHESS_LEVELS[0], [selectedLevelId])
  const [pieces, setPieces] = useState(() => SOLO_CHESS_LEVELS[0].pieces.map((piece) => ({ ...piece })))
  const [captureCounts, setCaptureCounts] = useState({})
  const [selectedPieceId, setSelectedPieceId] = useState(null)
  const [completed, setCompleted] = useState(false)
  const [moveCount, setMoveCount] = useState(0)
  const [completedLevels, setCompletedLevels] = useState(() => readCompletedSoloLevels(userId))
  const [notice, setNotice] = useState('')
  const { playCapture, playError, playGameEnd, playNotification } = useAudio()

  const resetLevel = useCallback((nextLevel = level) => {
    setPieces(nextLevel.pieces.map((piece) => ({ ...piece })))
    setCaptureCounts({})
    setSelectedPieceId(null)
    setCompleted(false)
    setMoveCount(0)
    setNotice(copy(lang, 'Выберите фигуру, затем цель для взятия.', 'Select a piece, then choose a capture target.'))
  }, [lang, level])

  useEffect(() => {
    setCompletedLevels(readCompletedSoloLevels(userId))
  }, [userId])

  const handleSelectLevel = useCallback((nextLevel) => {
    setActiveTier(nextLevel.tier)
    setSelectedLevelId(nextLevel.id)
    resetLevel(nextLevel)
  }, [resetLevel])

  const legalTargetIds = useMemo(() => selectedPieceId
    ? findSoloCaptureTargets(pieces, captureCounts, selectedPieceId)
    : [], [pieces, captureCounts, selectedPieceId])
  const legalTargetSet = useMemo(() => new Set(legalTargetIds), [legalTargetIds])

  const handleSquareClick = useCallback((square) => {
    if (completed) return
    const clickedPiece = pieces.find((piece) => piece.square === square)
    const selectedPiece = pieces.find((piece) => piece.id === selectedPieceId)

    if (selectedPiece && clickedPiece && clickedPiece.id !== selectedPiece.id) {
      const result = applySoloCapture(pieces, captureCounts, selectedPiece.id, clickedPiece.id)
      if (result) {
        setPieces(result.pieces)
        setCaptureCounts(result.captureCounts)
        setSelectedPieceId(null)
        setMoveCount((count) => count + 1)
        playCapture()
        setNotice(copy(lang, `${pieceLabel(selectedPiece, lang)} берёт ${pieceLabel(clickedPiece, lang)}.`, `${pieceLabel(selectedPiece, lang)} captures ${pieceLabel(clickedPiece, lang)}.`))

        if (result.pieces.length === 1) {
          const nextCompleted = [...new Set([...completedLevels, level.id])]
          writeCompletedSoloLevels(userId, nextCompleted)
          setCompletedLevels(nextCompleted)
          setCompleted(true)
          setNotice(copy(lang, 'Уровень пройден: осталась одна фигура.', 'Level complete: one piece remains.'))
          onSolve?.(`solo:${level.id}`)
          awardCoins?.(10, `puzzle:solo:${userId}:${level.id}`)
          playGameEnd(true)
          playNotification()
          return
        }

        const hasNextCapture = result.pieces.some((piece) => findSoloCaptureTargets(result.pieces, result.captureCounts, piece.id).length > 0)
        if (!hasNextCapture) setNotice(copy(lang, 'Продолжить взятия нельзя. Начните уровень заново.', 'No further captures are available. Reset the level.'))
        return
      }

      if (clickedPiece.type === 'k' && clickedPiece.color !== selectedPiece.color) {
        setNotice(copy(lang, 'Короля нельзя захватить.', 'A king can never be captured.'))
        playError()
        return
      }
    }

    if (clickedPiece) {
      setSelectedPieceId(clickedPiece.id)
      const targets = findSoloCaptureTargets(pieces, captureCounts, clickedPiece.id)
      if (targets.length > 0) {
        setNotice(copy(lang, `${pieceLabel(clickedPiece, lang)}: доступно взятий — ${remainingSoloCaptures(captureCounts, clickedPiece.id)}.`, `${pieceLabel(clickedPiece, lang)}: captures remaining — ${remainingSoloCaptures(captureCounts, clickedPiece.id)}.`))
      } else if (remainingSoloCaptures(captureCounts, clickedPiece.id) === 0) {
        setNotice(copy(lang, 'Эта фигура уже использовала оба взятия.', 'This piece has used both captures.'))
      } else {
        setNotice(copy(lang, 'Для этой фигуры сейчас нет возможного взятия.', 'This piece has no available capture right now.'))
      }
      return
    }

    setSelectedPieceId(null)
  }, [completed, pieces, selectedPieceId, captureCounts, completedLevels, level.id, userId, onSolve, awardCoins, lang, playCapture, playError, playGameEnd, playNotification])

  const visibleLevels = SOLO_CHESS_LEVELS.filter((item) => item.tier === activeTier)
  const isRussian = (lang || 'ru').startsWith('ru')

  return (
    <div className="flex flex-col gap-6">
      <section className="card p-4 md:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-komaru-accent/30 bg-komaru-accent/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-komaru-accent"><Crown className="h-4 w-4" />{isRussian ? 'Соло-шахматы' : 'Solo Chess'}</div>
            <h2 className="text-xl font-bold text-komaru-text">{isRussian ? 'Оставьте одну фигуру' : 'Leave one piece standing'}</h2>
            <p className="mt-1 max-w-3xl text-sm text-komaru-textMuted">{isRussian ? 'Каждый ход обязан брать фигуру. Королей брать нельзя, а одна фигура может взять не более двух раз.' : 'Every move must capture. Kings are protected, and each piece can capture at most twice.'}</p>
          </div>
          <div className="rounded-lg border border-komaru-border bg-komaru-bg px-3 py-2 text-sm text-komaru-textMuted">
            <div className="flex items-center gap-2"><Target className="h-4 w-4 text-komaru-accent" />{isRussian ? 'Фигур осталось' : 'Pieces left'}: <strong className="text-komaru-text">{pieces.length}</strong></div>
            <div className="mt-1">{isRussian ? 'Взятий сделано' : 'Captures made'}: <strong className="text-komaru-text">{moveCount}</strong></div>
          </div>
        </div>
      </section>

      <div className="flex flex-col gap-6 lg:flex-row">
        <aside className="card h-fit p-4 lg:w-72">
          <h3 className="mb-3 font-semibold text-komaru-text">{isRussian ? 'Сложность' : 'Difficulty'}</h3>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-komaru-bg p-1" role="tablist" aria-label={isRussian ? 'Уровень сложности' : 'Difficulty tier'}>
            {SOLO_CHESS_TIERS.map((tier) => (
              <button
                key={tier}
                type="button"
                role="tab"
                aria-selected={activeTier === tier}
                onClick={() => {
                  setActiveTier(tier)
                  const firstLevel = SOLO_CHESS_LEVELS.find((item) => item.tier === tier)
                  if (firstLevel) handleSelectLevel(firstLevel)
                }}
                className={`rounded-md px-2 py-2 text-xs font-medium transition-colors ${activeTier === tier ? 'bg-komaru-accent text-komaru-bg' : 'text-komaru-textMuted hover:bg-komaru-border hover:text-komaru-text'}`}
              >
                {TIER_NAMES[tier][isRussian ? 0 : 1]}
              </button>
            ))}
          </div>
          <div className="mt-4 space-y-2">
            {visibleLevels.map((item, index) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectLevel(item)}
                aria-current={selectedLevelId === item.id ? 'true' : undefined}
                className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-3 text-left transition-colors ${selectedLevelId === item.id ? 'border-komaru-accent bg-komaru-accent/10 text-komaru-text' : 'border-komaru-border bg-komaru-bg text-komaru-textMuted hover:border-komaru-accent/50'}`}
              >
                <span className="min-w-0"><span className="block text-xs opacity-70">{isRussian ? 'Уровень' : 'Level'} {index + 1}</span><span className="block truncate text-sm font-medium">{isRussian ? item.titleRu : item.titleEn}</span></span>
                {completedLevels.includes(item.id) && <Check className="h-4 w-4 shrink-0 text-green-400" aria-label={isRussian ? 'Пройдено' : 'Completed'} />}
              </button>
            ))}
          </div>
        </aside>

        <section className="card min-w-0 flex-1 p-4 md:p-6">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-komaru-textDim">{TIER_NAMES[level.tier][isRussian ? 0 : 1]}</p>
              <h3 className="text-lg font-semibold text-komaru-text">{isRussian ? level.titleRu : level.titleEn}</h3>
            </div>
            <button type="button" onClick={() => resetLevel(level)} className="btn-outline"><RotateCw className="mr-1 inline h-4 w-4" />{isRussian ? 'Сбросить' : 'Reset'}</button>
          </div>

          <div className="mx-auto w-full max-w-[34rem] overflow-hidden rounded-lg border border-komaru-border shadow-lg">
            <div className="grid grid-cols-8">
              {Array.from({ length: 64 }, (_, index) => {
                const row = Math.floor(index / 8)
                const column = index % 8
                const square = `${String.fromCharCode(97 + column)}${8 - row}`
                const piece = pieces.find((item) => item.square === square)
                const isLight = (row + column) % 2 === 0
                const isSelected = piece?.id === selectedPieceId
                const isTarget = piece && legalTargetSet.has(piece.id)
                const squareColor = isLight ? 'bg-[#f0d9b5]' : 'bg-[#769656]'
                const coordinateColor = isLight ? 'text-slate-700' : 'text-white/75'
                const accessibleName = piece
                  ? `${pieceLabel(piece, lang)}, ${isRussian ? 'взятий осталось' : 'captures remaining'} ${remainingSoloCaptures(captureCounts, piece.id)}`
                  : `${square}, ${isRussian ? 'пусто' : 'empty'}`
                return (
                  <button
                    key={square}
                    type="button"
                    onClick={() => handleSquareClick(square)}
                    aria-label={accessibleName}
                    aria-pressed={isSelected}
                    className={`relative flex aspect-square min-w-0 items-center justify-center ${squareColor} ${isSelected ? 'z-10 ring-4 ring-inset ring-komaru-accent' : ''} ${isTarget ? 'z-10 ring-4 ring-inset ring-green-400' : ''} ${piece ? 'cursor-pointer' : 'cursor-default'}`}
                  >
                    {piece && <span aria-hidden="true" className={`select-none text-2xl drop-shadow sm:text-4xl ${piece.color === 'w' ? 'text-white' : 'text-slate-950'}`} style={{ WebkitTextStroke: piece.color === 'w' ? '1px #334155' : '1px #f8fafc' }}>{PIECE_GLYPHS[piece.color][piece.type]}</span>}
                    {piece && <span className="absolute bottom-0 right-0 rounded-tl bg-komaru-card/90 px-1 text-[10px] font-bold leading-4 text-komaru-accent sm:text-xs" aria-hidden="true">{remainingSoloCaptures(captureCounts, piece.id)}</span>}
                    {row === 7 && <span className={`absolute bottom-0.5 left-1 text-[9px] font-semibold ${coordinateColor}`} aria-hidden="true">{String.fromCharCode(97 + column)}</span>}
                    {column === 0 && <span className={`absolute left-0.5 top-0.5 text-[9px] font-semibold ${coordinateColor}`} aria-hidden="true">{8 - row}</span>}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="mx-auto mt-4 flex w-full max-w-[34rem] flex-col gap-3">
            <p className={`min-h-6 text-sm ${completed ? 'font-semibold text-green-400' : 'text-komaru-textMuted'}`} role={completed ? 'status' : 'note'}>{notice}</p>
            {completed && <div className="flex items-center gap-2 rounded-lg border border-green-500/30 bg-green-500/10 p-3 text-sm text-green-300"><Check className="h-4 w-4 shrink-0" />{isRussian ? 'Награда за уровень выдана один раз.' : 'The level reward can be claimed once.'}</div>}
            <div className="flex items-start gap-2 rounded-lg border border-komaru-border bg-komaru-bg p-3 text-xs text-komaru-textMuted"><Shield className="mt-0.5 h-4 w-4 shrink-0 text-komaru-accent" /><span>{isRussian ? 'Число на каждой фигуре показывает оставшиеся взятия. Фигуры ходят только на занятые клетки противника.' : 'The number on each piece shows its remaining captures. Pieces can only move onto an enemy-occupied square.'}</span></div>
          </div>
        </section>
      </div>
    </div>
  )
}
