import { useState, useRef, useCallback, useEffect, useMemo } from 'react'
import { Chess } from 'chess.js'
import { RotateCw, Undo2, RotateCcw, Volume2, VolumeX, Crown, Download } from 'lucide-react'
import { PlayerTimer } from './PlayerTimer'
import { TIME_CONTROLS } from './GameClock'
import {
  SQUARE_SIZE, BOARD_SIZE, COLORS, getPieceKey,
  squareToCoords, coordsToSquare
} from '../utils/chess'
import { useAudio } from '../hooks/useAudio'
import { loadPieceSet, getSavedPieceSet, savePieceSet, PIECE_SETS, DEFAULT_PIECE_SET } from '../utils/pieceSets'

const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

// Premove state structure
const PREMOVE_NONE = null

function ChessBoard({
  game: externalGame,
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
  evaluation = null,
  bestLines = [],
  arrows = [],
  lastMove = null,
  check = false,
  highlightSquares = [],
  showTimerSidebar = true,
  // Premove callbacks
  onPremove = null,
  isOpponentTurn = false,
  rightClickArrows = [],
  onRightClick = null,
} = {}) {
  const [game, setGame] = useState(() => externalGame || new Chess())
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
  const [pendingMove, setPendingMove] = useState(null)
  const [promotionSquare, setPromotionSquare] = useState(null)
  const [piecePositions, setPiecePositions] = useState({})
  // Premove state
  const [premove, setPremove] = useState(PREMOVE_NONE)
  const [premoveLegal, setPremoveLegal] = useState(false)
  const [pieceSet, setPieceSet] = useState(getSavedPieceSet())
  const [loadedPieces, setLoadedPieces] = useState({})
  const [piecesLoading, setPiecesLoading] = useState(false)
  const boardRef = useRef(null)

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
  const lastMoveRef = useRef(null)

  const {
    playMove, playCapture, playCheck, playGameEnd, playDraw,
    setEnabled: setAudioEnabled
  } = useAudio()

  // Calculate material balance from current board state
  const materialBalance = useMemo(() => {
    const board = game.board()
    let whiteMaterial = 0
    let blackMaterial = 0

    for (let rank = 0; rank < 8; rank++) {
      for (let file = 0; file < 8; file++) {
        const piece = board[rank][file]
        if (piece) {
          const value = PIECE_VALUES[piece.type] || 0
          if (piece.color === 'w') {
            whiteMaterial += value
          } else {
            blackMaterial += value
          }
        }
      }
    }
    return whiteMaterial - blackMaterial
  }, [game])

  useEffect(() => {
    setAudioEnabled(enableSounds)
  }, [enableSounds, setAudioEnabled])

  // Sync with external props
  useEffect(() => {
    if (externalGame) {
      setGame(externalGame)
      const history = externalGame.history({ verbose: true })
      setMoveHistory(history.map(m => m.san))
      lastMoveRef.current = history.length > 0 ? history[history.length - 1] : null
      // Clear premove when external game changes
      setPremove(PREMOVE_NONE)
      setPremoveLegal(false)
      setSelectedSquare(null)
      setLegalMoves([])
    }
  }, [externalGame])

  useEffect(() => {
    if (externalWhiteTime !== undefined) setWhiteTime(externalWhiteTime)
  }, [externalWhiteTime])

  useEffect(() => {
    if (externalBlackTime !== undefined) setBlackTime(externalBlackTime)
  }, [externalBlackTime])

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
    if (gameOver || analysisMode) return

    const isMyTurn = !isOpponentTurn

    // Handle promotion selection
    if (promotionSquare) {
      const piece = promotionSquare.piece
      const from = promotionSquare.from
      const to = promotionSquare.to

      if (square === to) {
        // Confirm promotion
        const move = game.move({
          from,
          to,
          promotion: piece,
        })
        if (move) {
          completeMove(move)
        }
      }
      setPromotionSquare(null)
      return
    }

    if (selectedSquare) {
      const move = game.move({
        from: selectedSquare,
        to: square,
        promotion: 'q', // Default to queen, will handle promotion UI separately
      })

      if (move) {
        // Check for promotion
        if (move.flags.includes('p') && (move.to[1] === '8' || move.to[1] === '1')) {
          // Show promotion dialog
          setPromotionSquare({ from: selectedSquare, to: square, piece: 'q' })
          setSelectedSquare(null)
          setLegalMoves([])
          return
        }
        completeMove(move)
        return
      }

      if (selectedSquare === square) {
        setSelectedSquare(null)
        setLegalMoves([])
      } else {
        const piece = game.get(square)
        if (piece && piece.color === game.turn()) {
          setSelectedSquare(square)
          const moves = game.moves({ square, verbose: true })
          setLegalMoves(moves.map(m => m.to))
        } else {
          setSelectedSquare(null)
          setLegalMoves([])
        }
      }
    } else {
      const piece = game.get(square)
      if (isMyTurn) {
        // Normal move selection on my turn
        if (piece && piece.color === game.turn()) {
          setSelectedSquare(square)
          const moves = game.moves({ square, verbose: true })
          setLegalMoves(moves.map(m => m.to))
        }
      } else {
        // Premove selection on opponent's turn
        if (piece && piece.color === game.turn()) {
          // Select own piece for premove
          setSelectedSquare(square)
          const moves = game.moves({ square, verbose: true })
          const legalTargets = moves.map(m => m.to)
          setLegalMoves(legalTargets)
          setPremove({ from: square, to: null, legalTargets })
          setPremoveLegal(true)
        } else if (premove && premove.from) {
          // Select target square for premove
          if (premove.legalTargets.includes(square)) {
            const newPremove = { ...premove, to: square }
            setPremove(newPremove)
            setPremoveLegal(true)
            // Execute premove callback
            onPremove?.(newPremove)
          } else {
            setPremove(PREMOVE_NONE)
            setPremoveLegal(false)
            setSelectedSquare(null)
            setLegalMoves([])
          }
        }
      }
    }
  }, [game, selectedSquare, gameOver, analysisMode, promotionSquare, isOpponentTurn, premove, onPremove])

  const completeMove = useCallback((move) => {
    const newGame = new Chess(game.fen())
    newGame.move(move)

    setGame(newGame)
    setMoveHistory(prev => [...prev, move.san])
    lastMoveRef.current = move

    // Add increment to the player who just moved
    const inc = currentTimeControl.increment
    if (move.color === 'w') {
      setWhiteTime(prev => prev + inc)
    } else {
      setBlackTime(prev => prev + inc)
    }

    // Play sound
    if (move.flags.includes('c') || move.flags.includes('e')) {
      playCapture()
    } else {
      playMove()
    }

    // Check game end
    if (newGame.inCheckmate()) {
      setGameOver(true)
      setResult(move.color === 'w' ? 'white' : 'black')
      setClockRunning(false)
      playGameEnd(move.color === 'w')
      onGameEnd?.({ result: move.color === 'w' ? 'white' : 'black', reason: 'checkmate' })
    } else if (newGame.inDraw() || newGame.inStalemate() || newGame.inThreefoldRepetition()) {
      setGameOver(true)
      setResult('draw')
      setClockRunning(false)
      playDraw()
      onGameEnd?.({ result: 'draw', reason: newGame.inStalemate() ? 'stalemate' : 'draw' })
    } else if (newGame.inCheck()) {
      playCheck()
    }

    // Trigger animation
    setAnimationKey(prev => prev + 1)

    // Notify parent
    onMove?.(move, newGame.fen())

    // Clear premove if it was used
    if (premove && premove.from === move.from && premove.to === move.to) {
      setPremove(PREMOVE_NONE)
      setPremoveLegal(false)
    }

    setSelectedSquare(null)
    setLegalMoves([])
    setPendingMove(null)
  }, [game, currentTimeControl.increment, playMove, playCapture, playCheck, playGameEnd, playDraw, onMove, onGameEnd, premove])

  const handleUndo = useCallback(() => {
    const move = game.undo()
    if (move) {
      setMoveHistory(prev => prev.slice(0, -1))
      setSelectedSquare(null)
      setLegalMoves([])
      setPremove(PREMOVE_NONE)
      setPremoveLegal(false)
      setGameOver(false)
      setResult(null)
      setClockRunning(false)
      setAnimationKey(prev => prev + 1)
      onMove?.(null, game.fen())
    }
  }, [game, onMove])

  const handleReset = useCallback(() => {
    setGame(new Chess())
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
    onMove?.(null, new Chess().fen())
  }, [currentTimeControl.initial, onMove])

  const handleFlip = useCallback(() => {
    setIsFlipped(prev => !prev)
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
    playGameEnd(winner === 'white')
    onGameEnd?.({ result: winner, reason: 'timeout' })
  }, [playGameEnd, onGameEnd])

  const handlePromotion = useCallback((piece) => {
    if (!promotionSquare) return
    const move = game.move({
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
  }, [game, promotionSquare, completeMove])

  // Generate squares for rendering
  const squares = useMemo(() => {
    const sqs = []
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        // When NOT flipped: white at bottom (rank 1), a-file on left
        // When flipped: black at bottom (rank 8), h-file on left
        // The SVG renders from top-left, so we need to map board coordinates to SVG coordinates
        const displayRow = isFlipped ? 7 - row : row
        const displayCol = isFlipped ? 7 - col : col
        const file = String.fromCharCode(97 + (isFlipped ? 7 - col : col))
        const rank = isFlipped ? row + 1 : 8 - row
        const square = `${file}${rank}`
        sqs.push({ square, row: displayRow, col: displayCol, file, rank })
      }
    }
    return sqs
  }, [isFlipped])

  const isLastMove = useCallback((sq) => {
    if (!lastMoveRef.current) return false
    return lastMoveRef.current.from === sq || lastMoveRef.current.to === sq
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

  return (
    <div className="flex flex-col items-center gap-6 w-full max-w-4xl px-4">
      {/* Board with Player Timers on Left Sidebar */}
      <div className="flex items-start gap-6 w-full justify-center flex-wrap">
        {/* Left Sidebar - Player Timers */}
        <div className="w-48 flex flex-col items-center">
          <PlayerTimer
            whiteTime={whiteTime}
            blackTime={blackTime}
            activeColor={game.turn()}
            isRunning={clockRunning && !gameOver}
            onTimeUp={handleClockTick}
            increment={currentTimeControl.increment}
            initialTime={currentTimeControl.initial}
            whiteName="White"
            blackName="Black"
            vertical={true}
            compact={false}
          />
        </div>

        <div className="relative">
          <div className={`border-4 rounded-xl shadow-2xl transition-all duration-300 ${
            game.turn() === 'w' && clockRunning ? 'border-komaru-accent shadow-komaru-accent/20' : 'border-komaru-border'
          }`}>
            <svg
              ref={boardRef}
              width={BOARD_SIZE}
              height={BOARD_SIZE}
              viewBox={`0 0 ${BOARD_SIZE} ${BOARD_SIZE}`}
              style={{ display: 'block' }}
              className="touch-none"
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
                const isArrowFrom = arrows.some(a => a.from === square)
                const isArrowTo = arrows.some(a => a.to === square)
                // Premove states
                const isPremoveFrom = isPremoveSource(square)
                const isPremoveTo = isPremoveTarget(square)
                const isPremoveLegalSquare = isPremoveLegal(square)

                const baseColor = (row + col) % 2 === 0 ? 'var(--board-light, #E0F2FE)' : 'var(--board-dark, #0284C7)'
                let fillColor = baseColor
                let filter = null
                let stroke = 'none'
                let strokeWidth = 0
                const accentColor = 'var(--accent-primary, #00B4D8)'

                // Priority: Selected > Premove source/target > Legal move > Highlighted > Last move > Check > Base
                if (isSelected) {
                  fillColor = 'rgba(56, 189, 248, 0.35)' // bg-sky-400/35
                  filter = 'url(#glow)'
                } else if (isPremoveFrom) {
                  fillColor = accentColor
                  filter = 'url(#glow)'
                } else if (isPremoveTo) {
                  fillColor = accentColor
                  filter = 'url(#glow)'
                } else if (isLegal && piece) {
                  fillColor = COLORS.legalOccupied
                  filter = 'url(#glow)'
                } else if (isLegal && !piece) {
                  fillColor = COLORS.legalEmpty
                } else if (isPremoveLegalSquare) {
                  fillColor = accentColor
                } else if (isHighlighted) {
                  fillColor = accentColor
                  filter = 'url(#glow)'
                } else if (isLast) {
                  fillColor = COLORS.lastMove
                } else if (isCheckSquare) {
                  fillColor = COLORS.check
                  filter = 'url(#glow)'
                }

                // Right-click arrow indicator for analysis/navigation
                const isRightClickTarget = rightClickArrows.some(arrow => arrow.square === square)
                const rightClickArrowColor = isRightClickTarget ? accentColor : 'none'

                return (
                  <g key={square} filter={filter}>
                    <rect
                      x={col * SQUARE_SIZE}
                      y={row * SQUARE_SIZE}
                      width={SQUARE_SIZE}
                      height={SQUARE_SIZE}
                      fill={fillColor}
                      stroke={stroke}
                      strokeWidth={strokeWidth}
                      onClick={() => handleSquareClick(square)}
                      onContextMenu={(e) => {
                        e.preventDefault()
                        onRightClick?.(square)
                      }}
                      style={{
                        cursor: piece && piece.color === game.turn() && !gameOver && !analysisMode ? 'pointer' : 'default',
                        transition: 'fill 0.1s ease, filter 0.1s ease',
                      }}
                    />

                    {/* Legal move indicators - Lichess style */}
                    {/* Empty square: circle */}
                    {isLegal && !piece && !isSelected && !isPremoveFrom && !isPremoveTo && (
                      <circle
                        cx={col * SQUARE_SIZE + SQUARE_SIZE / 2}
                        cy={row * SQUARE_SIZE + SQUARE_SIZE / 2}
                        r={SQUARE_SIZE * 0.12}
                        fill={accentColor}
                        opacity="0.5"
                      />
                    )}

                    {/* Occupied square: ring */}
                    {isLegal && piece && !isSelected && !isPremoveFrom && !isPremoveTo && (
                      <circle
                        cx={col * SQUARE_SIZE + SQUARE_SIZE / 2}
                        cy={row * SQUARE_SIZE + SQUARE_SIZE / 2}
                        r={SQUARE_SIZE * 0.38}
                        fill="none"
                        stroke={accentColor}
                        strokeWidth="3"
                        opacity="0.6"
                      />
                    )}

                    {/* Premove indicators - Lichess style (slightly different opacity) */}
                    {isPremoveLegalSquare && !piece && (
                      <circle
                        cx={col * SQUARE_SIZE + SQUARE_SIZE / 2}
                        cy={row * SQUARE_SIZE + SQUARE_SIZE / 2}
                        r={SQUARE_SIZE * 0.12}
                        fill={accentColor}
                        opacity="0.35"
                      />
                    )}

                    {isPremoveLegalSquare && piece && (
                      <circle
                        cx={col * SQUARE_SIZE + SQUARE_SIZE / 2}
                        cy={row * SQUARE_SIZE + SQUARE_SIZE / 2}
                        r={SQUARE_SIZE * 0.38}
                        fill="none"
                        stroke={accentColor}
                        strokeWidth="3"
                        opacity="0.45"
                      />
                    )}

                    {/* Check indicator on king - red radial gradient */}
                    {isCheckSquare && piece && piece.type === 'k' && (
                      <>
                        <defs>
                          <radialGradient id={`check-gradient-${square}`} cx="50%" cy="50%" r="50%">
                            <stop offset="0%" stopColor="#EF4444" stopOpacity="0.4" />
                            <stop offset="70%" stopColor="#EF4444" stopOpacity="0.15" />
                            <stop offset="100%" stopColor="#EF4444" stopOpacity="0" />
                          </radialGradient>
                        </defs>
                        <circle
                          cx={col * SQUARE_SIZE + SQUARE_SIZE / 2}
                          cy={row * SQUARE_SIZE + SQUARE_SIZE / 2}
                          r={SQUARE_SIZE * 0.45}
                          fill={`url(#check-gradient-${square})`}
                          style={{ filter: 'url(#glow)' }}
                        />
                        <circle
                          cx={col * SQUARE_SIZE + SQUARE_SIZE / 2}
                          cy={row * SQUARE_SIZE + SQUARE_SIZE / 2}
                          r={SQUARE_SIZE * 0.42}
                          fill="none"
                          stroke="#EF4444"
                          strokeWidth="3"
                          opacity="0.9"
                          style={{ filter: 'url(#glow)' }}
                        />
                      </>
                    )}

                    {/* Pieces */}
                    {piece && pieceKey && loadedPieces[pieceKey] && (
                      <image
                        x={col * SQUARE_SIZE + 4}
                        y={row * SQUARE_SIZE + 4}
                        width={SQUARE_SIZE - 8}
                        height={SQUARE_SIZE - 8}
                        href={loadedPieces[pieceKey]}
                        style={{
                          pointerEvents: 'none',
                          transition: 'transform 0.15s cubic-bezier(0.4, 0, 0.2, 1)',
                          filter: (isSelected || isPremoveFrom) ? 'url(#pieceGlow)' : 'none',
                          transformOrigin: 'center center',
                          opacity: isPremoveFrom ? 0.7 : 1,
                        }}
                      />
                    )}
                  </g>
                )
              })}

              {/* Arrows for analysis */}
              {arrows.map((arrow, i) => {
                const fromCoords = squareToCoords(arrow.from, isFlipped)
                const toCoords = squareToCoords(arrow.to, isFlipped)
                const x1 = fromCoords.col * SQUARE_SIZE + SQUARE_SIZE / 2
                const y1 = fromCoords.row * SQUARE_SIZE + SQUARE_SIZE / 2
                const x2 = toCoords.col * SQUARE_SIZE + SQUARE_SIZE / 2
                const y2 = toCoords.row * SQUARE_SIZE + SQUARE_SIZE / 2
                const angle = Math.atan2(y2 - y1, x2 - x1)
                const headLen = 16
                const color = arrow.color || accentColor

                return (
                  <g key={i} style={{ filter: 'url(#glow)' }}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2 - Math.cos(angle) * (SQUARE_SIZE * 0.15)}
                      y2={y2 - Math.sin(angle) * (SQUARE_SIZE * 0.15)}
                      stroke={color}
                      strokeWidth={4}
                      strokeLinecap="round"
                      opacity="0.8"
                    />
                    <polygon
                      points={`${x2},${y2} ${x2 - headLen * Math.cos(angle - Math.PI/6)},${y2 - headLen * Math.sin(angle - Math.PI/6)} ${x2 - headLen * Math.cos(angle + Math.PI/6)},${y2 - headLen * Math.sin(angle + Math.PI/6)}`}
                      fill={color}
                      opacity="0.9"
                    />
                  </g>
                )
              })}

              {/* Right-click arrows for analysis/navigation - SVG layer */}
              {rightClickArrows.map((arrow, i) => {
                const square = arrow.square
                const piece = game.get(square)
                const pieceKey = getPieceKeyMemo(piece)
                const coords = squareToCoords(square, isFlipped)
                const x = coords.col * SQUARE_SIZE + SQUARE_SIZE / 2
                const y = coords.row * SQUARE_SIZE + SQUARE_SIZE / 2
                const color = arrow.color || accentColor

                return (
                  <g key={i} style={{ pointerEvents: 'none', filter: 'url(#glow)' }}>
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

              {/* Coordinates */}
              {showCoords && [...Array(8)].map((_, i) => {
                // When NOT flipped: ranks 8 at top (i=0) to 1 at bottom (i=7), files a at left to h at right
                // When flipped: ranks 1 at top (i=0) to 8 at bottom (i=7), files h at left to a at right
                const displayRank = isFlipped ? i + 1 : 8 - i
                const displayFile = isFlipped ? String.fromCharCode(104 - i) : String.fromCharCode(97 + i)
                // SVG y coordinate: top (i=0) is y=0, bottom (i=7) is y=BOARD_SIZE
                const rankY = i * SQUARE_SIZE + SQUARE_SIZE - 10
                // SVG x coordinate: left (i=0) to right (i=7)
                const fileX = i * SQUARE_SIZE + SQUARE_SIZE - 18
                return (
                  <>
                    <text
                      key={`rank-${i}`}
                      x={10}
                      y={rankY}
                      fontSize="12"
                      fill="#64748B"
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
                      fill="#64748B"
                      fontFamily="system-ui, sans-serif"
                      fontWeight="600"
                    >
                      {displayFile}
                    </text>
                  </>
                )
              })}
            </svg>
          </div>
        </div>
      </div>

      {/* Evaluation Bar (Analysis Mode) */}
      {analysisMode && evaluation !== null && (
        <div className="w-full max-w-4xl">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-komaru-accent to-komaru-accentDark flex items-center justify-center">
              <Crown className="w-5 h-5 text-komaru-bg" />
            </div>
            <span className="text-sm font-medium text-komaru-textMuted">Stockfish Analysis</span>
            <span className="text-xs px-2 py-1 bg-komaru-bg rounded border border-komaru-border text-komaru-accent font-mono">
              Depth: {evaluation.depth || '—'}
            </span>
          </div>
          <div className="relative h-3 bg-komaru-bg rounded-full overflow-hidden border border-komaru-border">
            <div
              className="absolute top-0 bottom-0 bg-gradient-to-r from-komaru-accent to-komaru-accentLight rounded-full transition-all duration-500"
              style={{ width: `${Math.max(0, Math.min(100, 50 + (evaluation.score || 0) * 5))}%` }}
            />
          </div>
        </div>
      )}

      {/* Controls */}
      <div className="flex items-center gap-3 flex-wrap justify-center">
        <button
          onClick={handleUndo}
          disabled={moveHistory.length === 0 || gameOver || analysisMode}
          className="btn-secondary flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Undo2 className="w-5 h-5" />
          Undo
        </button>

        <button
          onClick={() => setClockRunning(!clockRunning)}
          disabled={gameOver || analysisMode}
          className={`btn-primary flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed ${clockRunning ? 'bg-komaru-accentHover' : ''}`}
        >
          {clockRunning ? (
            <>
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="6" y="4" width="4" height="16" />
                <rect x="14" y="4" width="4" height="16" />
              </svg>
              Pause
            </>
          ) : (
            <>
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="5 3 19 12 5 21" />
              </svg>
              Play
            </>
          )}
        </button>

        <button
          onClick={handleReset}
          disabled={analysisMode}
          className="btn-outline flex items-center gap-2"
        >
          <RotateCcw className="w-5 h-5" />
          New Game
        </button>

        <button
          onClick={handleFlip}
          className="btn-outline flex items-center gap-2"
        >
          <RotateCw className="w-5 h-5" />
          Flip
        </button>

        <button
          onClick={() => setAudioEnabled(!enableSounds)}
          className={`btn-ghost p-2 rounded-lg ${enableSounds ? 'text-komaru-accent' : 'text-komaru-textMuted'}`}
          aria-label={enableSounds ? 'Disable sounds' : 'Enable sounds'}
        >
          {enableSounds ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
        </button>

        {analysisMode && (
          <button
            onClick={() => {
              const pgn = game.pgn()
              const blob = new Blob([pgn], { type: 'application/x-chess-pgn' })
              const url = URL.createObjectURL(blob)
              const a = document.createElement('a')
              a.href = url
              a.download = `game-${Date.now()}.pgn`
              a.click()
              URL.revokeObjectURL(url)
            }}
            className="btn-ghost flex items-center gap-2"
          >
            <Download className="w-5 h-5" />
            PGN
          </button>
        )}
      </div>

      {/* Game Status */}
      <div className="flex items-center gap-4 text-sm flex-wrap justify-center">
        {!gameOver && !analysisMode ? (
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-komaru-accent animate-pulse" />
            Turn: <strong className="text-komaru-text capitalize">{game.turn() === 'w' ? 'White' : 'Black'}</strong>
          </span>
        ) : analysisMode ? (
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-komaru-accent" />
            <strong className="text-komaru-text">Analysis Mode</strong>
          </span>
        ) : (
          <span className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-komaru-textMuted" />
            <strong className="text-komaru-text">
              {result === 'draw' ? 'Draw' : `${result === 'white' ? 'White' : 'Black'} wins!`}
            </strong>
          </span>
        )}
        {game.inCheck() && !gameOver && !analysisMode && (
          <span className="text-komaru-accent font-medium flex items-center gap-1">
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
            Check
          </span>
        )}
        {pieceSet !== DEFAULT_PIECE_SET && (
          <span className="flex items-center gap-1 px-2 py-1 bg-komaru-accent/10 border border-komaru-accent/30 rounded-lg text-komaru-accent text-xs font-medium">
            <span className="uppercase">{pieceSet}</span>
          </span>
        )}
        {/* Premove indicator */}
        {premove && premoveLegal && isOpponentTurn && (
          <span className="flex items-center gap-1 px-2 py-1 bg-komaru-accent/10 border border-komaru-accent/30 rounded-lg text-komaru-accent text-xs font-medium">
            <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polygon points="5 3 19 12 5 21" />
            </svg>
            Premove: {premove.from}–{premove.to}
          </span>
        )}
        {materialBalance !== 0 && (
          <span className={`text-sm font-mono ${materialBalance > 0 ? 'text-green-400' : 'text-red-400'}`}>
            {materialBalance > 0 ? '+' : ''}{materialBalance}
          </span>
        )}
      </div>

      {/* Promotion Dialog */}
      {promotionSquare && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 backdrop-blur-sm">
          <div className="bg-komaru-card border border-komaru-border rounded-xl p-6 flex gap-3">
            {['q', 'r', 'b', 'n'].map(piece => {
              const promoPieceKey = `${game.turn() === 'w' ? 'w' : 'b'}${piece.toUpperCase()}`
              return (
                <button
                  key={piece}
                  onClick={() => handlePromotion(piece)}
                  className="w-16 h-16 bg-komaru-bg border border-komaru-border rounded-lg hover:border-komaru-accent hover:bg-komaru-border transition-all flex items-center justify-center"
                >
                  {loadedPieces && loadedPieces[promoPieceKey] ? (
                    <image
                      x="6"
                      y="6"
                      width="64"
                      height="64"
                      href={loadedPieces[promoPieceKey]}
                      style={{ pointerEvents: 'none' }}
                    />
                  ) : null}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Move History */}
      <div className="w-full max-w-4xl">
        <h3 className="text-lg font-semibold text-komaru-text mb-3">Move History</h3>
        <div className="card max-h-64 overflow-y-auto scrollbar-thin">
          <div className="grid grid-cols-2 gap-1">
            {moveHistory.map((san, index) => {
              const moveNumber = Math.floor(index / 2) + 1
              const isWhiteMove = index % 2 === 0
              return (
                <div key={index} className="flex items-center gap-2 py-1.5 px-2 hover:bg-komaru-border rounded transition-colors">
                  {isWhiteMove && (
                    <span className="text-komaru-textDim w-8 text-right font-mono text-sm">
                      {moveNumber}.
                    </span>
                  )}
                  <span className="font-mono text-sm text-komaru-text font-medium">
                    {san}
                  </span>
                </div>
              )
            })}
          </div>
          {moveHistory.length === 0 && (
            <div className="text-center text-komaru-textDim py-8">
              No moves yet. White to move.
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default ChessBoard