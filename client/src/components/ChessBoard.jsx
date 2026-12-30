import { memo, useState, useRef, useCallback, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { createChessGame } from '../utils/chessVariant.js'
import { RotateCw, Undo2, RotateCcw, Volume2, VolumeX, Crown, Download } from 'lucide-react'
import { PlayerTimer } from './PlayerTimer'
import { TIME_CONTROLS } from './GameClock'
import {
  SQUARE_SIZE, BOARD_SIZE, COLORS, getPieceKey,
  squareToCoords, coordsToSquare
} from '../utils/chess'
import { useAudio } from '../hooks/useAudio'
import { readBoardPrefs, ARROW_WIDTHS, ANIMATION_SPEEDS, getBoardSize } from '../utils/boardPrefs'
import MoveBadge, { MOVE_BADGE_META } from './MoveBadge'
import { applyChessMoveWithHistory, replayChessHistory } from '../utils/chessHistory'
import { getAnnotationColor, getSavedAnnotationColor } from '../utils/annotationColors'
import {
  loadPieceSet,
  getSavedPieceSet,
  getPieceSetDefinition,
  getPieceAssetUrl,
  getBoardColors
} from '../utils/pieceSets.js'

const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const CAPTURE_GLYPHS = {
  w: { p: '♙', n: '♘', b: '♗', r: '♖', q: '♕' },
  b: { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛' },
}
const DEFAULT_START_FEN = createChessGame().fen()

function getBoardLabelColor(color) {
  const values = color.startsWith('#')
    ? color.slice(1).match(/.{1,2}/g)?.map(channel => Number.parseInt(channel, 16))
    : color.match(/[\d.]+/g)?.slice(0, 3).map(Number)
  if (!values || values.length < 3 || values.some(value => !Number.isFinite(value))) return '#0F172A'
  const [red, green, blue] = values.map(value => value / 255)
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue
  return luminance > 0.5 ? '#0F172A' : '#F8FAFC'
}

// Premove state structure
const PREMOVE_NONE = null

function getPremoveMoves(game, square, color, chess960 = false) {
  const fields = game.fen().split(' ')
  fields[1] = color
  return createChessGame(fields.join(' '), { chess960 }).moves({ square, verbose: true })
}

function getBoardMove(move, chess960) {
  if (!move || !(move.flags?.includes('k') || move.flags?.includes('q'))) return move
  const kingSide = move.flags.includes('k')
  const rank = move.color === 'w' ? '1' : '8'
  return {
    ...move,
    displayTo: chess960 ? `${kingSide ? 'g' : 'c'}${rank}` : move.to,
    rookFrom: chess960 ? move.to : `${kingSide ? 'h' : 'a'}${rank}`,
    rookTo: `${kingSide ? 'f' : 'd'}${rank}`,
  }
}

function tryMove(game, options) {
  try {
    return game.move(options)
  } catch {
    return null
  }
}

function getAnnotationKey(mark) {
  return mark.type === 'circle' ? `circle:${mark.square}` : `arrow:${mark.from}:${mark.to}`
}

const END_TONES = { win: '#81b64c', loss: '#ca3431', draw: '#8b8987' }
const END_REASON_LABELS = { checkmate: 'Мат', resignation: 'Сдача', timeout: 'Время вышло' }

// Which squares hold the kings and how each one ended the game (win / loss / draw).
function getKingEndInfo(game, endState) {
  if (!endState?.result || !game?.board) return []
  const winner = endState.result === 'white' || endState.result === 'w' ? 'w' : endState.result === 'black' || endState.result === 'b' ? 'b' : null
  return game.board().flat().filter(piece => piece && piece.type === 'k').map(king => ({ square: king.square, kind: !winner ? 'draw' : king.color === winner ? 'win' : 'loss' }))
}

function KingGlyph({ kind, reason, cx, cy, r }) {
  const unit = (2 * r) / 24
  const transform = `translate(${cx - r} ${cy - r}) scale(${unit})`
  if (kind === 'draw') return <text x={cx} y={cy + r * 0.36} textAnchor="middle" fontSize={r * 1.25} fontWeight="900" fill="#fff" fontFamily="system-ui, sans-serif">½</text>
  if (kind === 'win') return <g transform={transform}><path d="M4.6 17.5h14.8l1.3-8.6-4.7 3.6L12 5.6l-3.9 6.9-4.8-3.6z" fill="#fff" /><rect x="4.6" y="18.6" width="14.8" height="2.2" rx="1" fill="#fff" /></g>
  if (reason === 'resignation') return <g transform={transform}><path d="M7 20.5V4.5" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" fill="none" /><path d="M7.5 5h10.5l-3 3.9 3 3.9H7.5z" fill="#fff" /></g>
  if (reason === 'timeout') return <g transform={transform}><circle cx="12" cy="12" r="7.6" fill="none" stroke="#fff" strokeWidth="2.2" /><path d="M12 7.6v4.8l3.2 1.8" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></g>
  return <text x={cx} y={cy + r * 0.42} textAnchor="middle" fontSize={r * 1.45} fontWeight="900" fill="#fff" fontFamily="system-ui, sans-serif">#</text>
}

const KingResultMarks = memo(function KingResultMarks({ kings, reason, flipped }) {
  if (!kings.length) return null
  const size = SQUARE_SIZE * 8
  const places = kings.map(king => ({ ...king, ...squareToCoords(king.square, flipped) }))
  const holes = places.map(place => `M${place.col * SQUARE_SIZE} ${place.row * SQUARE_SIZE}h${SQUARE_SIZE}v${SQUARE_SIZE}h${-SQUARE_SIZE}Z`).join('')
  return (
    <g data-testid="king-result-marks" style={{ pointerEvents: 'none' }}>
      <path className="komaru-king-fade" fillRule="evenodd" fill="rgba(6, 9, 13, .26)" d={`M0 0H${size}V${size}H0Z${holes}`} />
      {places.map(place => {
        const tone = END_TONES[place.kind]
        const radius = SQUARE_SIZE * 0.17
        const cx = place.col * SQUARE_SIZE + SQUARE_SIZE - radius - 3
        const cy = place.row * SQUARE_SIZE + radius + 3
        const label = place.kind === 'win' ? 'Победа' : place.kind === 'loss' ? (END_REASON_LABELS[reason] || 'Мат') : null
        const plateWidth = label ? label.length * 7.4 + 22 : 0
        const plateX = Math.max(2, Math.min(size - plateWidth - 2, place.col * SQUARE_SIZE + SQUARE_SIZE / 2 - plateWidth / 2))
        const plateY = place.row === 0 ? place.row * SQUARE_SIZE + SQUARE_SIZE + 5 : place.row * SQUARE_SIZE - 25
        return (
          <g key={place.square} data-king-result={place.kind} data-king-square={place.square}>
            <g className="komaru-king-badge">
              <circle cx={cx} cy={cy} r={radius} fill={tone} stroke="#fff" strokeWidth="2" />
              <KingGlyph kind={place.kind} reason={reason} cx={cx} cy={cy} r={radius * 0.72} />
            </g>
            {label && (
              <g className="komaru-king-plate" data-king-plate={label}>
                <rect x={plateX} y={plateY} width={plateWidth} height="21" rx="10.5" fill={tone} stroke="#fff" strokeOpacity=".85" strokeWidth="1.2" />
                <text x={plateX + plateWidth / 2} y={plateY + 14.5} textAnchor="middle" fontSize="12.5" fontWeight="800" fill="#fff" fontFamily="system-ui, sans-serif">{label}</text>
              </g>
            )}
          </g>
        )
      })}
    </g>
  )
})

const BoardSquare = memo(function BoardSquare({ square, row, col, fillColor, filter, pieceType, pieceKey, pieceSvg, pieceFilter, pieceAnimation, isSelected, isLegal, isLast, isCheckSquare, endTone, lastMoveStyle, isPremoveFrom, isPremoveTo, isPremoveLegalSquare, isDraggedSource, isDragTarget, qualityBadge, annotationColor, cursor, onSquareClick, onSquareContextMenu }) {
  const cx = col * SQUARE_SIZE + SQUARE_SIZE / 2
  const cy = row * SQUARE_SIZE + SQUARE_SIZE / 2
  const legalDotColor = (row + col) % 2 === 0 ? 'rgba(0, 0, 0, 0.18)' : 'rgba(56, 189, 248, 0.35)'
  const pieceFilterValue = [pieceFilter !== 'none' ? pieceFilter : '', isSelected || isPremoveFrom ? 'url(#pieceGlow)' : ''].filter(Boolean).join(' ') || 'none'
  const qualityBadgeStyle = qualityBadge ? MOVE_BADGE_META[qualityBadge.quality] : null
  const badgeLanguage = typeof localStorage === 'undefined' ? 'ru' : (localStorage.getItem('komaru_lang') || 'ru')
  const qualityTitle = qualityBadgeStyle && (qualityBadge.label || (badgeLanguage === 'ru' ? qualityBadgeStyle.labelRu : qualityBadgeStyle.labelEn))
  const qualityLabel = qualityTitle && (qualityBadge.comment ? `${qualityTitle}. ${qualityBadge.comment}` : qualityTitle)
  return (
    <g filter={filter}>
      <rect data-square={square} data-drag-target={isDragTarget ? 'true' : undefined} x={col * SQUARE_SIZE} y={row * SQUARE_SIZE} width={SQUARE_SIZE} height={SQUARE_SIZE} fill={fillColor} fillOpacity={isCheckSquare ? 0.2 : isSelected || isPremoveFrom || isPremoveTo ? 0.35 : fillColor === 'transparent' ? 0 : 0.3} stroke={isDragTarget ? annotationColor : undefined} strokeOpacity={isDragTarget ? 0.38 : undefined} strokeWidth={isDragTarget ? 3 : undefined} title={qualityLabel || undefined} onClick={() => onSquareClick(square)} onContextMenu={(event) => onSquareContextMenu(event, square)} style={{ cursor, transition: 'fill .1s ease, filter .1s ease' }} />
      {endTone && <rect data-end-tone={endTone} className="komaru-king-fade" x={col * SQUARE_SIZE} y={row * SQUARE_SIZE} width={SQUARE_SIZE} height={SQUARE_SIZE} fill={endTone} fillOpacity=".82" stroke={endTone} strokeWidth="3" pointerEvents="none" />}
      {isLast && <rect data-last-move-square={square} x={col * SQUARE_SIZE + (lastMoveStyle === 'outline' ? 2 : 0)} y={row * SQUARE_SIZE + (lastMoveStyle === 'outline' ? 2 : 0)} width={SQUARE_SIZE - (lastMoveStyle === 'outline' ? 4 : 0)} height={SQUARE_SIZE - (lastMoveStyle === 'outline' ? 4 : 0)} fill={lastMoveStyle === 'outline' ? 'none' : 'url(#lastMoveGradient)'} stroke={lastMoveStyle === 'outline' ? '#FACC15' : '#38BDF8'} strokeOpacity={lastMoveStyle === 'outline' ? '.95' : '.3'} strokeWidth={lastMoveStyle === 'outline' ? '4' : '1.5'} pointerEvents="none" style={{ animation: 'last-move-cyan 220ms ease-out' }} />}
      {isLegal && !pieceType && !isSelected && !isPremoveFrom && !isPremoveTo && <circle data-legal-move={square} cx={cx} cy={cy} r={SQUARE_SIZE * .12} fill={legalDotColor} pointerEvents="none" />}
      {isLegal && pieceType && !isSelected && !isPremoveFrom && !isPremoveTo && <circle data-legal-move={square} cx={cx} cy={cy} r={SQUARE_SIZE * .38} fill="none" stroke="rgba(56, 189, 248, 0.55)" strokeWidth={SQUARE_SIZE * .055} pointerEvents="none" />}
      {isPremoveLegalSquare && !pieceType && <circle cx={cx} cy={cy} r={SQUARE_SIZE * .12} fill={annotationColor} opacity=".35" pointerEvents="none" />}
      {isPremoveLegalSquare && pieceType && <circle cx={cx} cy={cy} r={SQUARE_SIZE * .38} fill="none" stroke={annotationColor} strokeWidth="3" opacity=".45" pointerEvents="none" />}
      {isCheckSquare && pieceType === 'k' && <>
        <defs><radialGradient id={`check-gradient-${square}`} cx="50%" cy="50%" r="50%"><stop offset="0%" stopColor="#EF4444" stopOpacity=".34" /><stop offset="72%" stopColor="#EF4444" stopOpacity=".1" /><stop offset="100%" stopColor="#EF4444" stopOpacity="0" /></radialGradient></defs>
        <circle cx={cx} cy={cy} r={SQUARE_SIZE * .47} fill={`url(#check-gradient-${square})`} style={{ filter: 'url(#glow)' }} pointerEvents="none" />
        <circle cx={cx} cy={cy} r={SQUARE_SIZE * .42} fill="none" stroke="#EF4444" strokeWidth="1.5" opacity=".55" pointerEvents="none" />
      </>}
      {pieceKey && pieceSvg && <image key={`${pieceKey}-${pieceAnimation?.key || 'static'}`} data-piece-animation={pieceAnimation?.key || undefined} data-dragged-source={isDraggedSource ? square : undefined} x={col * SQUARE_SIZE + SQUARE_SIZE * .06} y={row * SQUARE_SIZE + SQUARE_SIZE * .06} width={SQUARE_SIZE * .88} height={SQUARE_SIZE * .88} href={pieceSvg} draggable={false} onDragStart={(event) => event.preventDefault()} style={{ pointerEvents: 'none', filter: pieceFilterValue, opacity: isDraggedSource ? .25 : isPremoveFrom ? .7 : 1, transformBox: 'fill-box', transformOrigin: 'center', animation: pieceAnimation ? `piece-move-3d ${pieceAnimation?.duration || 200}ms cubic-bezier(.2, .9, .3, 1) both` : 'none', '--piece-offset-x': `${((pieceAnimation?.dx || 0) / (SQUARE_SIZE * .88)) * 100}%`, '--piece-offset-y': `${((pieceAnimation?.dy || 0) / (SQUARE_SIZE * .88)) * 100}%` }} />}
      {qualityBadgeStyle && <g data-testid="move-quality-badge" data-move-quality={qualityBadge.quality} data-move-square={square} role="img" aria-label={qualityLabel} title={qualityLabel} style={{ pointerEvents: 'none' }}>
        <title>{qualityLabel}</title>
        <MoveBadge quality={qualityBadge.quality} size={SQUARE_SIZE * 0.36} x={col * SQUARE_SIZE + SQUARE_SIZE * 0.8 - SQUARE_SIZE * 0.18} y={row * SQUARE_SIZE + SQUARE_SIZE * 0.2 - SQUARE_SIZE * 0.18} label={qualityLabel} />
      </g>}
    </g>
  )
})

const AnnotationMark = memo(function AnnotationMark({ mark, flipped, color, widthScale = 1 }) {
  const faded = !!mark.fading
  if (mark.type === 'circle' || mark.from === mark.to) {
    const square = mark.square || mark.from
    const position = squareToCoords(square, flipped)
    const cx = position.col * SQUARE_SIZE + SQUARE_SIZE / 2
    const cy = position.row * SQUARE_SIZE + SQUARE_SIZE / 2
    return <circle data-annotation-type="circle" data-annotation-square={square} cx={cx} cy={cy} r={SQUARE_SIZE * 0.34} fill="none" stroke={mark.color || color} strokeWidth={SQUARE_SIZE * 0.07 * widthScale} opacity={faded ? 0 : mark.preview ? 0.58 : 0.82} style={{ pointerEvents: 'none', transition: 'opacity 140ms ease-out', animation: mark.fading ? 'none' : 'annotation-mark-in 120ms ease-out', filter: 'drop-shadow(0 0 4px var(--komaru-highlight-glow-color, transparent))' }} />
  }
  const from = squareToCoords(mark.from, flipped)
  const to = squareToCoords(mark.to, flipped)
  const x1 = from.col * SQUARE_SIZE + SQUARE_SIZE / 2
  const y1 = from.row * SQUARE_SIZE + SQUARE_SIZE / 2
  const x2 = to.col * SQUARE_SIZE + SQUARE_SIZE / 2
  const y2 = to.row * SQUARE_SIZE + SQUARE_SIZE / 2
  const angle = Math.atan2(y2 - y1, x2 - x1)
  const head = SQUARE_SIZE * 0.32
  const endX = x2 - Math.cos(angle) * (SQUARE_SIZE * 0.24)
  const endY = y2 - Math.sin(angle) * (SQUARE_SIZE * 0.24)
  return <g data-annotation-type="arrow" data-annotation-from={mark.from} data-annotation-to={mark.to} data-arrow-width={SQUARE_SIZE * 0.15 * widthScale} style={{ pointerEvents: 'none', opacity: faded ? 0 : mark.preview ? 0.58 : 0.82, transition: 'opacity 140ms ease-out', animation: faded ? 'none' : 'annotation-mark-in 120ms ease-out' }}>
    <line x1={x1} y1={y1} x2={endX} y2={endY} stroke={mark.color || color} strokeWidth={SQUARE_SIZE * 0.15 * widthScale} strokeLinecap="round" style={{ transition: 'all 60ms linear' }} />
    <polygon points={`${x2},${y2} ${x2 - head * Math.cos(angle - Math.PI / 6)},${y2 - head * Math.sin(angle - Math.PI / 6)} ${x2 - head * Math.cos(angle + Math.PI / 6)},${y2 - head * Math.sin(angle + Math.PI / 6)}`} fill={mark.color || color} style={{ transition: 'all 60ms linear' }} />
  </g>
})

const EvaluationBar = memo(function EvaluationBar({ evaluation }) {
  const score = Number(evaluation?.score) || 0
  const whitePercent = evaluation?.mate != null
    ? (evaluation.mate > 0 ? 100 : 0)
    : Math.max(6, Math.min(94, 50 + score * 12))
  const label = evaluation?.mate != null ? `Мат за ${evaluation.mate}` : `Оценка ${score >= 0 ? '+' : ''}${score.toFixed(1)}`
  return (
    <div data-testid="eval-bar" role="img" aria-label={label} title={label} className="absolute right-[-1.25rem] top-1 bottom-1 z-10 w-3 overflow-hidden rounded-md border border-komaru-border bg-[#0B0D10]">
      <div className="absolute bottom-0 left-0 right-0 bg-white transition-[height] duration-200" style={{ height: `${whitePercent}%` }} />
    </div>
  )
})

const BoardArrow = memo(function BoardArrow({ arrow, flipped, kind, fallbackColor, widthScale = 1 }) {
  if (!arrow?.from || !arrow?.to || arrow.from === arrow.to) return null
  const from = squareToCoords(arrow.from, flipped)
  const to = squareToCoords(arrow.to, flipped)
  const x1 = from.col * SQUARE_SIZE + SQUARE_SIZE / 2
  const y1 = from.row * SQUARE_SIZE + SQUARE_SIZE / 2
  const x2 = to.col * SQUARE_SIZE + SQUARE_SIZE / 2
  const y2 = to.row * SQUARE_SIZE + SQUARE_SIZE / 2
  const angle = Math.atan2(y2 - y1, x2 - x1)
  const color = arrow.color || fallbackColor
  const headLength = SQUARE_SIZE * 0.32
  const lineEnd = headLength * 0.78

  return (
    <g data-board-arrow data-arrow-kind={kind} data-arrow-from={arrow.from} data-arrow-to={arrow.to} data-arrow-width={SQUARE_SIZE * 0.15 * widthScale} data-arrow-head-length={headLength} className="board-arrow-enter" style={{ pointerEvents: 'none' }}>
      <line x1={x1} y1={y1} x2={x2 - Math.cos(angle) * lineEnd} y2={y2 - Math.sin(angle) * lineEnd} stroke={color} strokeWidth={SQUARE_SIZE * 0.15 * widthScale} strokeLinecap="round" opacity=".9" />
      <polygon points={`${x2},${y2} ${x2 - headLength * Math.cos(angle - Math.PI / 6)},${y2 - headLength * Math.sin(angle - Math.PI / 6)} ${x2 - headLength * Math.cos(angle + Math.PI / 6)},${y2 - headLength * Math.sin(angle + Math.PI / 6)}`} fill={color} opacity=".96" />
    </g>
  )
})

function ChessBoard({
  game: externalGame,
  initialFen = null,
  chess960 = false,
  onMove,
  onGameEnd,
  timeControl = TIME_CONTROLS[2],
  whiteTime: externalWhiteTime,
  blackTime: externalBlackTime,
  onTimeChange,
  clockRunning: externalClockRunning,
  onClockRunningChange,
  orientation = 'white',
  flipped = false,
  showCoords = true,
  enableSounds = true,
  analysisMode = false,
  gameDisabled = false,
  evaluation = null,
  showEvalBar = false,
  bestLines = [],
  arrows = [],
  threatArrows = [],
  hintArrows = [],
  moveQualityBadge = null,
  lastMove = null,
  check = false,
  highlightSquares = [],
  showTimerSidebar = true,
  whiteName = 'Белые',
  blackName = 'Чёрные',
  whiteAvatar = null,
  blackAvatar = null,
  whiteFlag = '',
  blackFlag = '',
  whiteRating = null,
  blackRating = null,
  // Premove callbacks
  onPremove = null,
  isOpponentTurn = false,
  rightClickArrows = [],
  onRightClick = null,
  endState = null,
  showEndEffect = true,
} = {}) {
  const { playMove, playCapture, playCastle, playPremove, playCheck, playPromotion, playGameEnd, playDraw } = useAudio()
  const lastSoundedPlyRef = useRef(0)
  const [boardPrefs, setBoardPrefs] = useState(readBoardPrefs)
  useEffect(() => {
    const sync = () => setBoardPrefs(readBoardPrefs())
    window.addEventListener('komaru:board-prefs-change', sync)
    return () => window.removeEventListener('komaru:board-prefs-change', sync)
  }, [])
  const [boardSize, setBoardSizeState] = useState(getBoardSize)
  useEffect(() => {
    const syncSize = () => setBoardSizeState(getBoardSize())
    window.addEventListener('komaru:board-size-change', syncSize)
    return () => window.removeEventListener('komaru:board-size-change', syncSize)
  }, [])
  // Eval bar: disabled by default, persisted via localStorage key komaru_eval_bar_enabled.
  // The toggle lives in the right panel "Оценка позиции" card; the board only
  // syncs from storage via the komaru:eval-bar-change event.
  const [evalBarEnabled, setEvalBarEnabled] = useState(() => {
    try { return localStorage.getItem('komaru_eval_bar_enabled') === 'on' } catch { return false }
  })
  useEffect(() => {
    const syncEvalBar = () => setEvalBarEnabled(() => {
      try { return localStorage.getItem('komaru_eval_bar_enabled') === 'on' } catch { return false }
    })
    window.addEventListener('komaru:eval-bar-change', syncEvalBar)
    return () => window.removeEventListener('komaru:eval-bar-change', syncEvalBar)
  }, [])
  const arrowScale = ARROW_WIDTHS[boardPrefs.arrowWidth] || 1
  const animationMs = ANIMATION_SPEEDS[boardPrefs.animationSpeed] || 220
  const [game, setGame] = useState(() => externalGame || createChessGame(undefined, { chess960 }))
  const [selectedSquare, setSelectedSquare] = useState(null)
  const [legalMoves, setLegalMoves] = useState([])
  const [isFlipped, setIsFlipped] = useState(flipped)
  const [moveHistory, setMoveHistory] = useState([])
  const [currentTimeControl, setCurrentTimeControl] = useState(timeControl)
  const [whiteTime, setWhiteTime] = useState(externalWhiteTime ?? timeControl.initial)
  const [blackTime, setBlackTime] = useState(externalBlackTime ?? timeControl.initial)
  const [clockRunning, setClockRunning] = useState(externalClockRunning ?? false)
  const [gameOver, setGameOver] = useState(false)
  const [result, setResult] = useState(null)
  const [animationKey, setAnimationKey] = useState(0)
  const [lastAnimationMove, setLastAnimationMove] = useState(null)
  const [pendingMove, setPendingMove] = useState(null)
  const [promotionSquare, setPromotionSquare] = useState(null)
  // Premove state
  const [premove, setPremove] = useState(PREMOVE_NONE)
  const [premoveLegal, setPremoveLegal] = useState(false)
  const [draggedPiece, setDraggedPiece] = useState(null)
  const draggedPieceRef = useRef(null)
  const suppressClickRef = useRef(false)
  const suppressClickTimerRef = useRef(null)
  const [pieceSet, setPieceSet] = useState(getSavedPieceSet())
  const pieceSetStyle = getPieceSetDefinition(pieceSet)
  const [loadedPieces, setLoadedPieces] = useState({})
  const [piecesLoading, setPiecesLoading] = useState(false)
  const [annotationColorId, setAnnotationColorId] = useState(getSavedAnnotationColor)
  const [annotationMarks, setAnnotationMarks] = useState([])
  const [draftAnnotation, setDraftAnnotation] = useState(null)
  const annotationDragRef = useRef(null)
  const annotationFadeTimersRef = useRef(new Map())
  const annotationColor = getAnnotationColor(annotationColorId)
  const boardRef = useRef(null)
  const playerTimerRef = useRef(null)
  const initialFenRef = useRef(null)
  const moveHistoryRef = useRef(null)
  if (initialFenRef.current === null) {
    const initialHistory = externalGame?.history({ verbose: true }) || []
    initialFenRef.current = initialFen || externalGame?.getHeaders?.().FEN || (initialHistory.length ? DEFAULT_START_FEN : externalGame?.fen() || DEFAULT_START_FEN)
    moveHistoryRef.current = initialHistory
  }
  const externalFenRef = useRef(externalGame?.fen() || null)
  const variantRef = useRef(chess960)
  const playerColor = orientation === 'black' || orientation === 'b' ? 'b' : 'w'

  const fadeAnnotation = useCallback((key) => {
    clearTimeout(annotationFadeTimersRef.current.get(key))
    setAnnotationMarks(previous => previous.map(mark => getAnnotationKey(mark) === key ? { ...mark, fading: true } : mark))
    const timeoutId = window.setTimeout(() => {
      setAnnotationMarks(previous => previous.filter(mark => getAnnotationKey(mark) !== key || !mark.fading))
      annotationFadeTimersRef.current.delete(key)
    }, 150)
    annotationFadeTimersRef.current.set(key, timeoutId)
  }, [])

  const clearAnnotationMarks = useCallback(() => {
    annotationMarks.forEach(mark => fadeAnnotation(getAnnotationKey(mark)))
  }, [annotationMarks, fadeAnnotation])

  const toggleAnnotationMark = useCallback((mark) => {
    const key = getAnnotationKey(mark)
    const existing = annotationMarks.find(item => getAnnotationKey(item) === key)
    if (!existing) {
      setAnnotationMarks(previous => [...previous, { ...mark, fading: false }])
      return
    }
    const timeoutId = annotationFadeTimersRef.current.get(key)
    if (existing.fading) {
      clearTimeout(timeoutId)
      annotationFadeTimersRef.current.delete(key)
      setAnnotationMarks(previous => previous.map(item => getAnnotationKey(item) === key ? { ...item, fading: false } : item))
      return
    }
    fadeAnnotation(key)
  }, [annotationMarks, fadeAnnotation])

  useEffect(() => () => {
    annotationFadeTimersRef.current.forEach(timeoutId => clearTimeout(timeoutId))
  }, [])

  // Load piece SVGs when piece set changes
  useEffect(() => {
    const loadPieces = async () => {
      setPiecesLoading(true)
      const pieces = await loadPieceSet(pieceSet)
      setLoadedPieces(pieces)
      setPiecesLoading(false)
    }
    loadPieces()
  }, [pieceSet])

  useEffect(() => {
    const updatePieceSet = (event) => setPieceSet(event.detail || getSavedPieceSet())
    window.addEventListener('komaru:piece-set-change', updatePieceSet)
    return () => window.removeEventListener('komaru:piece-set-change', updatePieceSet)
  }, [])

  useEffect(() => {
    const updateAnnotationColor = (event) => setAnnotationColorId(event.detail || getSavedAnnotationColor())
    window.addEventListener('komaru:annotation-color-change', updateAnnotationColor)
    return () => window.removeEventListener('komaru:annotation-color-change', updateAnnotationColor)
  }, [])

  const lastMoveRef = useRef(getBoardMove(moveHistoryRef.current?.at(-1) || null, chess960))
  const completeMoveRef = useRef(null)

  // Sync external positions by FEN, not by Chess object identity, so clock renders keep premoves intact.
  useEffect(() => {
    if (!externalGame) return
    const fen = externalGame.fen()
    if (fen === externalFenRef.current && variantRef.current === chess960) return
    const previousPlyCount = moveHistoryRef.current?.length || 0
    externalFenRef.current = fen
    variantRef.current = chess960
    const history = externalGame.history({ verbose: true })
    lastSoundedPlyRef.current = Math.min(lastSoundedPlyRef.current, history.length)
    if (history.length === 0) {
      initialFenRef.current = fen
      moveHistoryRef.current = []
      setPremove(PREMOVE_NONE)
      setPremoveLegal(false)
    } else {
      initialFenRef.current = externalGame.getHeaders?.().FEN || initialFenRef.current || DEFAULT_START_FEN
      moveHistoryRef.current = history
    }
    setGame(externalGame)
    // A new position from the parent (next puzzle, new game) must never inherit the previous game's end state.
    if (!externalGame.isGameOver()) { setGameOver(false); setResult(null) }
    setMoveHistory(history.map(m => m.san))
    const latestMove = history.at(-1) || null
    if (enableSounds && !analysisMode && latestMove && history.length > previousPlyCount && history.length > lastSoundedPlyRef.current) {
      // Opponent / bot move arrived from the parent: same sound rules as for the player's own moves.
      if (externalGame.isCheckmate()) playGameEnd(latestMove.color === playerColor)
      else if (externalGame.isDraw() || externalGame.isStalemate()) playDraw()
      else if (externalGame.inCheck()) playCheck()
      else if (latestMove.flags.includes('p')) playPromotion()
      else if (latestMove.flags.includes('k') || latestMove.flags.includes('q')) playCastle()
      else if (latestMove.flags.includes('c') || latestMove.flags.includes('e')) playCapture()
      else playMove()
    }
    lastSoundedPlyRef.current = history.length
    const boardMove = getBoardMove(latestMove, chess960)
    lastMoveRef.current = boardMove
    setLastAnimationMove(boardMove)
    setAnimationKey(previous => previous + 1)
    setSelectedSquare(null)
    setLegalMoves([])
  }, [externalGame, chess960])

  useEffect(() => {
    if (externalWhiteTime !== undefined) setWhiteTime(externalWhiteTime)
  }, [externalWhiteTime])

  useEffect(() => {
    if (externalBlackTime !== undefined) setBlackTime(externalBlackTime)
  }, [externalBlackTime])

  useEffect(() => setIsFlipped(flipped), [flipped])

  useEffect(() => {
    if (externalClockRunning !== undefined) setClockRunning(externalClockRunning)
  }, [externalClockRunning])

  useEffect(() => {
    if (timeControl.id !== currentTimeControl.id) {
      setCurrentTimeControl(timeControl)
      setWhiteTime(timeControl.initial)
      setBlackTime(timeControl.initial)
      setClockRunning(false)
    }
  }, [timeControl])

  // Notify parent of time changes
  useEffect(() => {
    if (onTimeChange) {
      onTimeChange({ whiteTime, blackTime })
    }
  }, [whiteTime, blackTime, onTimeChange])

  useEffect(() => {
    if (onClockRunningChange) {
      onClockRunningChange(clockRunning)
    }
  }, [clockRunning, onClockRunningChange])

  const getPieceKeyMemo = useCallback((piece) => getPieceKey(piece), [])

  const handleSquareClick = useCallback((square) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      if (suppressClickTimerRef.current !== null) window.clearTimeout(suppressClickTimerRef.current)
      suppressClickTimerRef.current = null
      return
    }
    if ((gameOver && !analysisMode) || gameDisabled || (analysisMode && game.isGameOver())) return
    if (!game.get(square)) clearAnnotationMarks()
    const activeColor = analysisMode ? game.turn() : playerColor
    const isMyTurn = game.turn() === activeColor

    if (promotionSquare) return

    if (!isMyTurn) {
      if (!boardPrefs.premoves) {
        setPremove(PREMOVE_NONE)
        setPremoveLegal(false)
        setSelectedSquare(null)
        setLegalMoves([])
        return
      }
      const clearPremove = () => {
        setPremove(PREMOVE_NONE)
        setPremoveLegal(false)
        setSelectedSquare(null)
        setLegalMoves([])
      }
      const piece = game.get(square)
      if (premove?.from && !premove.to && square === premove.from) {
        setPremove(PREMOVE_NONE)
        setPremoveLegal(false)
        setSelectedSquare(null)
        setLegalMoves([])
        return
      }
      if (premove?.from && !premove.to && square !== premove.from && premove.legalTargets.includes(square)) {
        const nextPremove = { ...premove, to: square }
        setPremove(nextPremove)
        setSelectedSquare(null)
        setLegalMoves([])
        onPremove?.(nextPremove)
        playPremove()
        return
      }
      if (piece?.color === playerColor) {
        const moves = getPremoveMoves(game, square, playerColor, chess960)
        if (moves.length) {
          const legalTargets = moves.map(move => move.to)
          setSelectedSquare(square)
          setLegalMoves(legalTargets)
          setPremove({ from: square, to: null, legalTargets })
          setPremoveLegal(true)
          return
        }
      }
      clearPremove()
      return
    }

    if (premove?.from) {
      setPremove(PREMOVE_NONE)
      setPremoveLegal(false)
    }
    if (selectedSquare) {
      const previewGame = createChessGame(game.fen(), { chess960 })
      const movingPiece = game.get(selectedSquare)
      const moveOptions = { from: selectedSquare, to: square }
      if (movingPiece?.type === 'p' && ['1', '8'].includes(square[1])) moveOptions.promotion = 'q'
      const move = tryMove(previewGame, moveOptions)
      if (move) {
        if (move.flags.includes('p') && (move.to[1] === '8' || move.to[1] === '1') && !boardPrefs.autoQueen) {
          setPromotionSquare({ from: selectedSquare, to: square, color: movingPiece.color })
          setSelectedSquare(null)
          setLegalMoves([])
          return
        }
        completeMoveRef.current?.(move)
        return
      }
      const piece = game.get(square)
      if (selectedSquare !== square && piece?.color === activeColor) {
        setSelectedSquare(square)
        setLegalMoves(game.moves({ square, verbose: true }).map(candidate => candidate.to))
      } else {
        setSelectedSquare(null)
        setLegalMoves([])
      }
      return
    }

    const piece = game.get(square)
    if (piece?.color === activeColor) {
      setSelectedSquare(square)
      setLegalMoves(game.moves({ square, verbose: true }).map(candidate => candidate.to))
    }
  }, [game, playerColor, selectedSquare, gameOver, gameDisabled, analysisMode, promotionSquare, premove, onPremove, playPremove, clearAnnotationMarks, chess960, boardPrefs.premoves])

  const completeMove = useCallback((move, options = {}) => {
    // Optional move confirmation: first request previews, the explicit button applies it.
    if (!options.confirmed && boardPrefs.moveConfirmation && !analysisMode) {
      setPendingMove(move)
      setSelectedSquare(null)
      setLegalMoves([])
      return
    }
    const { game: newGame, move: appliedMove } = applyChessMoveWithHistory(
      initialFenRef.current || DEFAULT_START_FEN,
      moveHistoryRef.current || [],
      move,
      { chess960 },
    )
    if (!appliedMove) return
    const boardMove = getBoardMove(appliedMove, chess960)
    if (!analysisMode && externalClockRunning === undefined && !clockRunning) setClockRunning(true)

    moveHistoryRef.current = newGame.history({ verbose: true })
    lastSoundedPlyRef.current = moveHistoryRef.current.length
    externalFenRef.current = newGame.fen()
    setGame(newGame)
    setMoveHistory(moveHistoryRef.current.map(item => item.san))
    lastMoveRef.current = boardMove
    setLastAnimationMove(boardMove)

    if (!analysisMode && currentTimeControl.increment > 0) playerTimerRef.current?.addIncrement(appliedMove.color, currentTimeControl.increment)

    if (enableSounds && !analysisMode && !newGame.inCheck()) {
      if (appliedMove.flags.includes('p')) playPromotion()
      else if (appliedMove.flags.includes('k') || appliedMove.flags.includes('q')) playCastle()
      else if (appliedMove.flags.includes('c') || appliedMove.flags.includes('e')) playCapture()
      else playMove()
    }

    if (newGame.isCheckmate()) {
      setGameOver(true)
      setResult(appliedMove.color === 'w' ? 'white' : 'black')
      if (!analysisMode) setClockRunning(false)
      if (enableSounds && !analysisMode) playGameEnd(appliedMove.color === playerColor)
      onGameEnd?.({ result: appliedMove.color === 'w' ? 'white' : 'black', reason: 'checkmate' })
    } else if (newGame.isDraw() || newGame.isStalemate() || newGame.isThreefoldRepetition()) {
      setGameOver(true)
      setResult('draw')
      if (!analysisMode) setClockRunning(false)
      if (enableSounds && !analysisMode) playDraw()
      onGameEnd?.({ result: 'draw', reason: newGame.isStalemate() ? 'stalemate' : 'draw' })
    } else if (newGame.inCheck() && enableSounds && !analysisMode) playCheck()

    setAnimationKey(prev => prev + 1)
    onMove?.(appliedMove, newGame.fen(), playerTimerRef.current?.getTimes?.(), moveHistoryRef.current, initialFenRef.current)
    if (premove && premove.from === appliedMove.from && premove.to === appliedMove.to) {
      setPremove(PREMOVE_NONE)
      setPremoveLegal(false)
    }
    setSelectedSquare(null)
    setLegalMoves([])
    setPendingMove(null)
    setPromotionSquare(null)
  }, [currentTimeControl.increment, externalClockRunning, clockRunning, playerColor, enableSounds, analysisMode, playMove, playCapture, playCastle, playCheck, playPromotion, playGameEnd, playDraw, onMove, onGameEnd, premove, chess960, boardPrefs.moveConfirmation])
  completeMoveRef.current = completeMove

  useEffect(() => {
    if (!externalGame || isOpponentTurn || !premove?.to || game.turn() !== playerColor || game.fen() !== externalGame.fen()) return
    const previewGame = createChessGame(game.fen(), { chess960 })
    const sourcePiece = game.get(premove.from)
    const moveOptions = { from: premove.from, to: premove.to }
    if (sourcePiece?.type === 'p' && ['1', '8'].includes(premove.to[1])) moveOptions.promotion = 'q'
    const move = tryMove(previewGame, moveOptions)
    if (move) completeMove(move)
    else {
      setPremove(PREMOVE_NONE)
      setPremoveLegal(false)
    }
  }, [externalGame, game, premove, playerColor, isOpponentTurn, completeMove, chess960])

  const handleUndo = useCallback(() => {
    const history = moveHistoryRef.current || []
    if (!history.length) return
    const nextHistory = history.slice(0, -1)
    const newGame = replayChessHistory(initialFenRef.current || DEFAULT_START_FEN, nextHistory, { chess960 })
    moveHistoryRef.current = newGame.history({ verbose: true })
    externalFenRef.current = newGame.fen()
    lastMoveRef.current = getBoardMove(moveHistoryRef.current.at(-1) || null, chess960)
    setLastAnimationMove(null)
    setGame(newGame)
    setMoveHistory(moveHistoryRef.current.map(move => move.san))
    setSelectedSquare(null)
    setLegalMoves([])
    setPremove(PREMOVE_NONE)
    setPremoveLegal(false)
    setGameOver(false)
    setResult(null)
    setClockRunning(false)
    setAnimationKey(prev => prev + 1)
    onMove?.(null, newGame.fen(), undefined, moveHistoryRef.current, initialFenRef.current)
  }, [onMove, chess960])

  const handleReset = useCallback(() => {
    const newGame = createChessGame(initialFenRef.current || DEFAULT_START_FEN, { chess960 })
    moveHistoryRef.current = []
    externalFenRef.current = newGame.fen()
    setGame(newGame)
    setMoveHistory([])
    setSelectedSquare(null)
    setLegalMoves([])
    setPremove(PREMOVE_NONE)
    setPremoveLegal(false)
    setWhiteTime(currentTimeControl.initial)
    setBlackTime(currentTimeControl.initial)
    setClockRunning(false)
    setGameOver(false)
    setResult(null)
    setAnimationKey(prev => prev + 1)
    lastMoveRef.current = null
    setLastAnimationMove(null)
    onMove?.(null, newGame.fen(), undefined, moveHistoryRef.current, initialFenRef.current)
  }, [currentTimeControl.initial, onMove, chess960])

  const handleFlip = useCallback(() => {
    setIsFlipped(prev => !prev)
    setLastAnimationMove(null)
  }, [])

  const handleTimeControlChange = useCallback((tc) => {
    setCurrentTimeControl(tc)
    setWhiteTime(tc.initial)
    setBlackTime(tc.initial)
    setClockRunning(false)
  }, [])

  const handleClockTick = useCallback((winner) => {
    setGameOver(true)
    setResult(winner)
    setClockRunning(false)
    playGameEnd((winner === 'white' ? 'w' : 'b') === playerColor)
    onGameEnd?.({ result: winner, reason: 'timeout' })
  }, [playGameEnd, onGameEnd, playerColor])

  const handlePromotion = useCallback((piece) => {
    if (!promotionSquare || (gameOver && !analysisMode) || gameDisabled || (analysisMode && game.isGameOver())) return
    const previewGame = createChessGame(game.fen(), { chess960 })
    const move = tryMove(previewGame, {
      from: promotionSquare.from,
      to: promotionSquare.to,
      promotion: piece,
    })
    if (move) {
      completeMove(move)
    }
    setPromotionSquare(null)
    setPremove(PREMOVE_NONE)
    setPremoveLegal(false)
  }, [game, promotionSquare, completeMove, gameOver, gameDisabled, chess960, analysisMode])

  // Generate squares for rendering
  const effectiveEnd = !showEndEffect ? null : endState || (gameOver && result && !analysisMode ? { result, reason: game.isCheckmate() ? 'checkmate' : result === 'draw' ? 'draw' : 'timeout' } : null)
  const endResult = effectiveEnd?.result || null
  const endReason = effectiveEnd?.reason || null
  const kingEndInfo = useMemo(() => getKingEndInfo(game, endResult ? { result: endResult, reason: endReason } : null), [game, endResult, endReason])
  const endTones = useMemo(() => Object.fromEntries(kingEndInfo.map(king => [king.square, END_TONES[king.kind]])), [kingEndInfo])
  const squares = useMemo(() => {
    const sqs = []
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        // When NOT flipped: white at bottom (rank 1), a-file on left
        // When flipped: black at bottom (rank 8), h-file on left
        // (row, col) is the VISUAL position (0,0 = top-left). The square shown there follows coordsToSquare();
        // the visual position must not be flipped a second time, otherwise the board never turns for black.
        const file = String.fromCharCode(97 + (isFlipped ? 7 - col : col))
        const rank = isFlipped ? row + 1 : 8 - row
        const square = `${file}${rank}`
        sqs.push({ square, row, col, file, rank })
      }
    }
    return sqs
  }, [isFlipped])

  const pieceAnimations = useMemo(() => {
    if (!lastAnimationMove) return {}
    const flags = lastAnimationMove.flags || ''
    const moves = [{ from: lastAnimationMove.from, to: lastAnimationMove.displayTo || lastAnimationMove.to }]
    if (flags.includes('k') || flags.includes('q')) {
      const rank = lastAnimationMove.color === 'w' ? '1' : '8'
      moves.push({
        from: lastAnimationMove.rookFrom || `${flags.includes('k') ? 'h' : 'a'}${rank}`,
        to: lastAnimationMove.rookTo || `${flags.includes('k') ? 'f' : 'd'}${rank}`,
      })
    }
    return Object.fromEntries(moves.map((move, index) => {
      const from = squareToCoords(move.from, isFlipped)
      const to = squareToCoords(move.to, isFlipped)
      return [move.to, {
        dx: (from.col - to.col) * SQUARE_SIZE,
        dy: (from.row - to.row) * SQUARE_SIZE,
        key: `${animationKey}-${move.to}-${index}`,
      duration: animationMs,
      }]
    }))
  }, [lastAnimationMove, isFlipped, animationKey, animationMs])

  const getSquareFromPointer = useCallback((event) => {
    const rect = boardRef.current?.getBoundingClientRect()
    if (!rect || rect.width === 0 || rect.height === 0) return null
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) return null
    const col = Math.min(7, Math.floor((x / rect.width) * 8))
    const row = Math.min(7, Math.floor((y / rect.height) * 8))
    return coordsToSquare(row, col, isFlipped)
  }, [isFlipped])

  const handlePiecePointerDown = useCallback((event) => {
    if (event.button !== 0 || event.isPrimary === false) return
    if ((gameOver && !analysisMode) || gameDisabled || promotionSquare || game.isGameOver()) return
    const from = getSquareFromPointer(event)
    if (!from) return
    const piece = game.get(from)
    const isPremoveDrag = !analysisMode && game.turn() !== playerColor
    if (isPremoveDrag && !boardPrefs.premoves) return
    const activeColor = isPremoveDrag ? playerColor : analysisMode ? game.turn() : playerColor
    if (!piece || piece.color !== activeColor) return
    const legalMovesForPiece = isPremoveDrag
      ? getPremoveMoves(game, from, playerColor, chess960)
      : game.moves({ square: from, verbose: true })
    if (!legalMovesForPiece.length) return
    event.preventDefault()
    const pieceKey = getPieceKey(piece)
    const bounds = boardRef.current?.getBoundingClientRect()
    const drag = {
      pointerId: event.pointerId,
      from,
      pieceKey,
      pieceUrl: loadedPieces[pieceKey] || getPieceAssetUrl(pieceSet, pieceKey),
      pieceFilter: pieceSetStyle.filter,
      cellSize: bounds?.width ? bounds.width / 8 : SQUARE_SIZE,
      clientX: event.clientX,
      clientY: event.clientY,
      targetSquare: from,
      legalTargets: legalMovesForPiece.map(move => move.to),
      isPremove: isPremoveDrag,
    }
    draggedPieceRef.current = drag
    setDraggedPiece(drag)
    setSelectedSquare(from)
    setLegalMoves(drag.legalTargets)
    if (isPremoveDrag) {
      const nextPremove = { from, to: null, legalTargets: drag.legalTargets }
      setPremove(nextPremove)
      setPremoveLegal(true)
    } else if (premove) {
      setPremove(PREMOVE_NONE)
      setPremoveLegal(false)
    }
    try { boardRef.current?.setPointerCapture(event.pointerId) } catch {}
  }, [game, playerColor, gameOver, gameDisabled, analysisMode, promotionSquare, getSquareFromPointer, chess960, loadedPieces, pieceSet, pieceSetStyle.filter, premove, boardPrefs.premoves])

  const handlePiecePointerMove = useCallback((event) => {
    const current = draggedPieceRef.current
    if (!current || current.pointerId !== event.pointerId) return
    event.preventDefault()
    const next = { ...current, clientX: event.clientX, clientY: event.clientY, targetSquare: getSquareFromPointer(event) }
    draggedPieceRef.current = next
    setDraggedPiece(next)
  }, [getSquareFromPointer])

  const handlePiecePointerUp = useCallback((event) => {
    const drag = draggedPieceRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    event.preventDefault()
    const target = getSquareFromPointer(event)
    draggedPieceRef.current = null
    setDraggedPiece(null)
    suppressClickRef.current = true
    if (suppressClickTimerRef.current !== null) window.clearTimeout(suppressClickTimerRef.current)
    suppressClickTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = false
      suppressClickTimerRef.current = null
    }, 0)
    try { boardRef.current?.releasePointerCapture(event.pointerId) } catch {}

    if (drag.isPremove) {
      if (target && target !== drag.from && drag.legalTargets.includes(target)) {
        const nextPremove = { from: drag.from, to: target, legalTargets: drag.legalTargets }
        setPremove(nextPremove)
        setPremoveLegal(true)
        setSelectedSquare(null)
        setLegalMoves([])
        onPremove?.(nextPremove)
        playPremove()
      } else {
        const nextPremove = { from: drag.from, to: null, legalTargets: drag.legalTargets }
        setPremove(nextPremove)
        setPremoveLegal(true)
        setSelectedSquare(drag.from)
        setLegalMoves(drag.legalTargets)
      }
      return
    }

    const canMove = target && target !== drag.from && drag.legalTargets.includes(target)
    const hasTurn = analysisMode || game.turn() === playerColor
    if (!canMove || (gameOver && !analysisMode) || gameDisabled || (analysisMode && game.isGameOver()) || !hasTurn) {
      setSelectedSquare(drag.from)
      setLegalMoves(drag.legalTargets)
      return
    }
    const movingPiece = game.get(drag.from)
    const previewGame = createChessGame(game.fen(), { chess960 })
    const moveOptions = { from: drag.from, to: target }
    if (movingPiece?.type === 'p' && ['1', '8'].includes(target[1])) moveOptions.promotion = 'q'
    const move = tryMove(previewGame, moveOptions)
    if (!move) {
      setSelectedSquare(drag.from)
      setLegalMoves(drag.legalTargets)
      return
    }
    if (move.flags.includes('p') && (move.to[1] === '8' || move.to[1] === '1') && !boardPrefs.autoQueen) {
      setPromotionSquare({ from: drag.from, to: target, color: movingPiece.color })
      setSelectedSquare(null)
      setLegalMoves([])
      return
    }
    completeMoveRef.current?.(move)
  }, [getSquareFromPointer, onPremove, playPremove, gameOver, analysisMode, gameDisabled, game, playerColor, chess960, boardPrefs.autoQueen])

  const handlePiecePointerCancel = useCallback((event) => {
    const drag = draggedPieceRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    draggedPieceRef.current = null
    setDraggedPiece(null)
    setSelectedSquare(drag.from)
    setLegalMoves(drag.legalTargets)
    try { boardRef.current?.releasePointerCapture(event.pointerId) } catch {}
  }, [])

  useEffect(() => {
    window.addEventListener('pointerup', handlePiecePointerUp)
    window.addEventListener('pointercancel', handlePiecePointerCancel)
    return () => {
      window.removeEventListener('pointerup', handlePiecePointerUp)
      window.removeEventListener('pointercancel', handlePiecePointerCancel)
      if (suppressClickTimerRef.current !== null) window.clearTimeout(suppressClickTimerRef.current)
    }
  }, [handlePiecePointerUp, handlePiecePointerCancel])

  const handleAnnotationPointerDown = useCallback((event) => {
    if (event.button !== 2) return
    event.preventDefault()
    const square = getSquareFromPointer(event)
    if (!square) return
    if (premove) {
      setPremove(PREMOVE_NONE)
      setPremoveLegal(false)
      setSelectedSquare(null)
      setLegalMoves([])
    }
    annotationDragRef.current = { pointerId: event.pointerId, from: square, to: square }
    setDraftAnnotation({ type: 'arrow', from: square, to: square, preview: true })
    try { boardRef.current?.setPointerCapture(event.pointerId) } catch {}
  }, [getSquareFromPointer, premove])

  const handleAnnotationPointerMove = useCallback((event) => {
    const drag = annotationDragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    event.preventDefault()
    const square = getSquareFromPointer(event)
    if (!square || square === drag.to) return
    drag.to = square
    setDraftAnnotation({ type: 'arrow', from: drag.from, to: square, preview: true })
  }, [getSquareFromPointer])

  const handleAnnotationPointerUp = useCallback((event) => {
    const drag = annotationDragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    event.preventDefault()
    const square = getSquareFromPointer(event) || drag.to
    annotationDragRef.current = null
    setDraftAnnotation(null)
    if (drag.from === square) toggleAnnotationMark({ type: 'circle', square })
    else toggleAnnotationMark({ type: 'arrow', from: drag.from, to: square })
    try { boardRef.current?.releasePointerCapture(event.pointerId) } catch {}
  }, [getSquareFromPointer, toggleAnnotationMark])

  const handleAnnotationPointerCancel = useCallback((event) => {
    const drag = annotationDragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    annotationDragRef.current = null
    setDraftAnnotation(null)
  }, [])

  const isLastMove = useCallback((sq) => {
    if (!lastMoveRef.current) return false
    const move = lastMoveRef.current
    return [move.from, move.to, move.displayTo, move.rookFrom, move.rookTo].includes(sq)
  }, [])

  const isKingInCheck = useCallback((sq) => {
    const piece = game.get(sq)
    return game.inCheck() && piece && piece.type === 'k' && piece.color === game.turn()
  }, [game])

  // Check if a square is a premove target
  const isPremoveTarget = useCallback((sq) => {
    return premove && premove.to === sq && premoveLegal
  }, [premove, premoveLegal])

  // Check if a square is a premove source
  const isPremoveSource = useCallback((sq) => {
    return premove && premove.from === sq && premoveLegal
  }, [premove, premoveLegal])

  // Check if a square is a premove legal move
  const isPremoveLegal = useCallback((sq) => {
    return premove && premove.legalTargets?.includes(sq) && !premove.to && premoveLegal
  }, [premove, premoveLegal])

  const boardColors = getBoardColors()
  const captureSummary = useMemo(() => {
    const pieces = { w: [], b: [] }
    const values = { w: 0, b: 0 }
    for (const move of game.history({ verbose: true })) {
      if (!move.captured) continue
      const capturedColor = move.color === 'w' ? 'b' : 'w'
      pieces[move.color].push(CAPTURE_GLYPHS[capturedColor][move.captured])
      values[move.color] += PIECE_VALUES[move.captured] || 0
    }
    const whiteMaterial = values.w - values.b
    return { pieces, whiteMaterial, blackMaterial: -whiteMaterial }
  }, [game])
  const handleSquareContextMenu = useCallback((event, square) => {
    event.preventDefault()
    if (premove) {
      setPremove(PREMOVE_NONE)
      setPremoveLegal(false)
      setSelectedSquare(null)
      setLegalMoves([])
    } else onRightClick?.(square)
  }, [premove, onRightClick])

  return (
    <div className="flex flex-col items-center gap-6 w-full max-w-4xl px-4">
      <PlayerTimer
        ref={playerTimerRef}
        lowTimeColor={enableSounds && !analysisMode && !gameOver ? playerColor : null}
        whiteTime={whiteTime}
        blackTime={blackTime}
        activeColor={game.turn()}
        isRunning={clockRunning && !gameOver}
        onTimeUp={handleClockTick}
        onTimeChange={onTimeChange}
        increment={currentTimeControl.increment}
        initialTime={currentTimeControl.initial}
        whiteName={whiteName}
        blackName={blackName}
        whiteAvatar={whiteAvatar}
        blackAvatar={blackAvatar}
        whiteFlag={whiteFlag}
        blackFlag={blackFlag}
        whiteRating={whiteRating}
        blackRating={blackRating}
        whiteMaterial={captureSummary.whiteMaterial}
        blackMaterial={captureSummary.blackMaterial}
        whiteCapturedPieces={captureSummary.pieces.w}
        blackCapturedPieces={captureSummary.pieces.b}
        boardLayout={showTimerSidebar}
        flipped={isFlipped}
      >
        <div className={`komaru-board-frame relative min-w-0 komaru-board-size-${boardSize}`} style={{ aspectRatio: '1 / 1', marginBottom: showCoords && boardPrefs.coordsPosition === 'outside' ? 20 : 0, marginLeft: showCoords && boardPrefs.coordsPosition === 'outside' ? 'auto' : undefined }}>
          {pendingMove && (
            <div data-testid="move-confirm-bar" className="absolute left-1/2 top-2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-xl border border-komaru-accent/40 bg-komaru-card/95 px-2 py-1.5 shadow-xl backdrop-blur">
              <button type="button" data-testid="move-confirm-accept" onClick={() => { const move = pendingMove; setPendingMove(null); completeMove(move, { confirmed: true }) }} className="rounded-lg bg-komaru-accent px-3 py-1 text-xs font-bold text-white">{'Подтвердить ход'}</button>
              <button type="button" data-testid="move-confirm-cancel" onClick={() => setPendingMove(null)} className="rounded-lg px-2 py-1 text-xs font-semibold text-komaru-textMuted hover:text-komaru-text">{'Отмена'}</button>
            </div>
          )}
          {(showEvalBar && evalBarEnabled) && <EvaluationBar evaluation={evaluation} />}
          <div data-testid="board-square-grid" className={`komaru-board-grid relative w-full min-w-0 border-4 rounded-xl shadow-2xl transition-all duration-300 ${
            game.turn() === 'w' && clockRunning ? 'border-komaru-accent shadow-komaru-accent/20' : 'border-komaru-border'
          }`}>
            {squares.map(({ square, row, col }) => <div key={`base-${square}`} data-board-cell={square} aria-hidden="true" className="komaru-board-cell" style={{ backgroundColor: (row + col) % 2 === 0 ? boardColors.light : boardColors.dark }} />)}
            <svg
              ref={boardRef}
              data-testid="chessboard"
              data-fen={game.fen()}
              data-flipped={isFlipped}
              width={BOARD_SIZE}
              height={BOARD_SIZE}
              viewBox={`0 0 ${BOARD_SIZE} ${BOARD_SIZE}`}
              style={{ position: 'absolute', inset: 0, display: 'block', width: '100%', height: '100%', maxWidth: '100%', aspectRatio: '1 / 1' }}
              className="touch-none z-10"
              draggable={false}
              onDragStart={(event) => event.preventDefault()}
              onPointerDown={(event) => { handleAnnotationPointerDown(event); handlePiecePointerDown(event) }}
              onPointerMove={(event) => { handleAnnotationPointerMove(event); handlePiecePointerMove(event) }}
              onPointerUp={handleAnnotationPointerUp}
              onPointerCancel={(event) => { handleAnnotationPointerCancel(event); handlePiecePointerCancel(event) }}
              onContextMenu={(event) => event.preventDefault()}
            >
              <defs>
                <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
                  <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
                  <feMerge>
                    <feMergeNode in="coloredBlur"/>
                    <feMergeNode in="SourceGraphic"/>
                  </feMerge>
                </filter>
                <filter id="pieceGlow" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="1.5" result="blur"/>
                  <feMerge>
                    <feMergeNode in="blur"/>
                    <feMergeNode in="SourceGraphic"/>
                  </feMerge>
                </filter>
                <radialGradient id="lastMoveGradient" cx="50%" cy="50%" r="75%">
                  <stop offset="0%" stopColor={boardPrefs.arrowColor} stopOpacity=".34" />
                  <stop offset="72%" stopColor={boardPrefs.arrowColor} stopOpacity=".18" />
                  <stop offset="100%" stopColor={boardPrefs.arrowColor} stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Board squares */}
              {squares.map(({ square, row, col }) => {
                const piece = game.get(square)
                const pieceKey = getPieceKeyMemo(piece)
                const isSelected = selectedSquare === square
                const isLegal = legalMoves.includes(square)
                const isLast = isLastMove(square)
                const isCheckSquare = isKingInCheck(square)
                const isHighlighted = highlightSquares.includes(square)
                const isPremoveFrom = isPremoveSource(square)
                const isPremoveTo = isPremoveTarget(square)
                const isPremoveLegalSquare = isPremoveLegal(square)
                const isDraggedSource = draggedPiece?.from === square
                const isDragTarget = draggedPiece?.targetSquare === square && square !== draggedPiece.from
                const fillColor = isCheckSquare ? COLORS.check : isSelected || isPremoveFrom || isPremoveTo || isHighlighted || isDragTarget ? annotationColor : 'transparent'
                const squareQualityBadge = moveQualityBadge?.square === square ? moveQualityBadge : null
                const filter = isSelected || isPremoveFrom || isPremoveTo || isHighlighted || isCheckSquare || isDragTarget ? 'url(#glow) drop-shadow(0 0 4px var(--komaru-highlight-glow-color, transparent))' : null
                const activeColor = analysisMode ? game.turn() : playerColor
                const cursor = piece && piece.color === activeColor && !gameOver && !gameDisabled ? 'grab' : 'default'
                return <BoardSquare key={square} square={square} row={row} col={col} fillColor={fillColor} filter={filter} pieceType={piece?.type} pieceKey={pieceKey} pieceSvg={pieceKey ? loadedPieces[pieceKey] : null} pieceFilter={pieceSetStyle.filter} pieceAnimation={pieceAnimations[square]} isSelected={isSelected} isLegal={isLegal} isLast={isLast && boardPrefs.highlightLast} isCheckSquare={isCheckSquare} endTone={endTones[square]} lastMoveStyle={boardPrefs.highlightStyle} isPremoveFrom={isPremoveFrom} isPremoveTo={isPremoveTo} isPremoveLegalSquare={isPremoveLegalSquare} isDraggedSource={isDraggedSource} isDragTarget={isDragTarget} qualityBadge={squareQualityBadge} annotationColor={annotationColor} cursor={cursor} onSquareClick={handleSquareClick} onSquareContextMenu={handleSquareContextMenu} />
              })}

              <KingResultMarks kings={kingEndInfo} reason={endReason} flipped={isFlipped} />

              {/* Analysis, hint, and threat arrows use distinct colors and data tags. */}
              {arrows.map((arrow, index) => <BoardArrow key={`analysis-${arrow.id || index}-${arrow.from}-${arrow.to}`} arrow={arrow} flipped={isFlipped} widthScale={arrowScale} kind="analysis" fallbackColor={boardPrefs.arrowColor} />)}
              {threatArrows.map((arrow, index) => <BoardArrow key={`threat-${arrow.id || index}-${arrow.from}-${arrow.to}`} arrow={arrow} flipped={isFlipped} widthScale={arrowScale} kind="threat" fallbackColor="#F43F5E" />)}
              {hintArrows.map((arrow, index) => <BoardArrow key={`hint-${arrow.id || index}-${arrow.from}-${arrow.to}`} arrow={arrow} flipped={isFlipped} widthScale={arrowScale} kind="hint" fallbackColor="#22C55E" />)}

              {/* Right-click arrows for analysis/navigation - SVG layer */}
              {rightClickArrows.map((arrow, i) => {
                const square = arrow.square
                const piece = game.get(square)
                const pieceKey = getPieceKeyMemo(piece)
                const coords = squareToCoords(square, isFlipped)
                const x = coords.col * SQUARE_SIZE + SQUARE_SIZE / 2
                const y = coords.row * SQUARE_SIZE + SQUARE_SIZE / 2
                const color = arrow.color || annotationColor

                return (
                  <g key={i} style={{ pointerEvents: 'none' }}>
                    <circle
                      cx={x}
                      cy={y}
                      r={SQUARE_SIZE * 0.25}
                      fill={color}
                      opacity="0.4"
                    />
                    <polygon
                      points={`${x},${y} ${x - 8},${y - 12} ${x + 8},${y - 12}`}
                      fill={color}
                      opacity="0.6"
                    />
                  </g>
                )
              })}

              {annotationMarks.map(mark => <AnnotationMark key={getAnnotationKey(mark)} mark={mark} flipped={isFlipped} color={annotationColor} widthScale={arrowScale} />)}
              {draftAnnotation && <AnnotationMark key="draft-annotation" mark={draftAnnotation} flipped={isFlipped} color={annotationColor} widthScale={arrowScale} />}

              {/* Coordinates */}
              {showCoords && boardPrefs.coordsPosition === 'inside' && [...Array(8)].map((_, i) => {
                // When NOT flipped: ranks 8 at top (i=0) to 1 at bottom (i=7), files a at left to h at right
                // When flipped: ranks 1 at top (i=0) to 8 at bottom (i=7), files h at left to a at right
                const displayRank = isFlipped ? i + 1 : 8 - i
                const displayFile = isFlipped ? String.fromCharCode(104 - i) : String.fromCharCode(97 + i)
                // SVG y coordinate: top (i=0) is y=0, bottom (i=7) is y=BOARD_SIZE
                const rankY = i * SQUARE_SIZE + SQUARE_SIZE - 10
                // SVG x coordinate: left (i=0) to right (i=7)
                const fileX = i * SQUARE_SIZE + SQUARE_SIZE - 18
                const rankSquareColor = i % 2 === 0 ? boardColors.light : boardColors.dark
                const fileSquareColor = (7 + i) % 2 === 0 ? boardColors.light : boardColors.dark
                return (
                  <g key={`coordinate-labels-${i}`}>
                    <text
                      key={`rank-${i}`}
                      x={10}
                      y={rankY}
                      fontSize="12"
                      fill={getBoardLabelColor(rankSquareColor)}
                      fontFamily="system-ui, sans-serif"
                      fontWeight="600"
                    >
                      {displayRank}
                    </text>
                    <text
                      key={`file-${i}`}
                      x={fileX}
                      y={BOARD_SIZE - 8}
                      fontSize="12"
                      fill={getBoardLabelColor(fileSquareColor)}
                      fontFamily="system-ui, sans-serif"
                      fontWeight="600"
                    >
                      {displayFile}
                    </text>
                  </g>
                )
              })}
            </svg>
            {showCoords && boardPrefs.coordsPosition === 'outside' && (
              <>
                <div aria-hidden="true" data-testid="coords-outside-ranks" className="pointer-events-none absolute -left-5 top-0 flex h-full w-4 flex-col text-[11px] font-semibold text-komaru-textMuted">
                  {(isFlipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1]).map(rank => <span key={rank} className="flex flex-1 items-center justify-center">{rank}</span>)}
                </div>
                <div aria-hidden="true" data-testid="coords-outside-files" className="pointer-events-none absolute -bottom-5 left-0 flex h-4 w-full text-[11px] font-semibold text-komaru-textMuted">
                  {(isFlipped ? ['h', 'g', 'f', 'e', 'd', 'c', 'b', 'a'] : ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']).map(file => <span key={file} className="flex flex-1 items-center justify-center">{file}</span>)}
                </div>
              </>
            )}
            {draggedPiece && createPortal(<img
              data-testid="piece-drag-overlay"
              data-drag-from={draggedPiece.from}
              data-drag-target={draggedPiece.targetSquare || ''}
              src={draggedPiece.pieceUrl}
              alt=""
              aria-hidden="true"
              draggable={false}
              onDragStart={(event) => event.preventDefault()}
              className="pointer-events-none select-none"
              style={{
                position: 'fixed',
                left: 0,
                top: 0,
                width: draggedPiece.cellSize * 0.88,
                height: draggedPiece.cellSize * 0.88,
                // Strictly under the cursor tip: pure GPU transform, no
                // reliance on parent rects or ancestor CSS transforms
                // (the overlay is portaled to <body> on purpose).
                transform: `translate3d(${draggedPiece.clientX - (draggedPiece.cellSize * 0.88) / 2}px, ${draggedPiece.clientY - (draggedPiece.cellSize * 0.88) / 2}px, 0) scale(1.08)`,
                pointerEvents: 'none',
                userSelect: 'none',
                WebkitUserDrag: 'none',
                zIndex: 9999,
                objectFit: 'contain',
                filter: draggedPiece.pieceFilter !== 'none' ? draggedPiece.pieceFilter : undefined,
              }}
            />, document.body)}
          </div>
          {promotionSquare && <div className="absolute inset-0 z-30 flex items-center justify-center rounded-lg bg-black/60" role="dialog" aria-label="Choose promotion piece" onClick={() => { setPromotionSquare(null); setSelectedSquare(null); setLegalMoves([]) }}>
            <div className="grid grid-cols-4 gap-2 rounded-xl border border-komaru-border bg-komaru-card p-3 shadow-2xl" onClick={(event) => event.stopPropagation()}>
              {['q', 'r', 'b', 'n'].map(piece => {
                const pieceKey = `${promotionSquare.color || playerColor}${piece.toUpperCase()}`
                return <button key={piece} type="button" className="flex h-16 w-16 items-center justify-center rounded-lg bg-komaru-bg hover:bg-komaru-accent/15" aria-label={`Promote to ${piece}`} onClick={() => handlePromotion(piece)}>
                  {loadedPieces[pieceKey] ? <img src={loadedPieces[pieceKey]} alt="" className="h-12 w-12 object-contain" /> : <span className="text-2xl font-bold text-komaru-text">{piece.toUpperCase()}</span>}
                </button>
              })}
            </div>
          </div>}
        </div>
      </PlayerTimer>
    </div>
  )
}

export default memo(ChessBoard)