import { useMemo } from 'react'
import { Chess } from 'chess.js'

const PIECES = {
  wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
  bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟',
}

export default function MiniBoard({ fen, highlights = [], label }) {
  const game = useMemo(() => new Chess(fen), [fen])
  const highlighted = useMemo(() => new Set(highlights), [highlights])
  const cells = game.board().flatMap((rank, row) => rank.map((piece, col) => {
    const square = `${String.fromCharCode(97 + col)}${8 - row}`
    const pieceKey = piece ? `${piece.color}${piece.type.toUpperCase()}` : null
    return { square, piece, pieceKey, row, col }
  }))

  return (
    <div
      aria-label={label}
      className="komaru-board-grid w-40 shrink-0 overflow-hidden rounded-lg border border-komaru-border shadow-lg"
      data-testid="glossary-mini-board"
      role="img"
    >
      {cells.map(({ square, piece, pieceKey, row, col }) => (
        <div
          key={square}
          className={`komaru-board-cell ${((row + col) % 2 === 0) ? 'board-square-light' : 'board-square-dark'} ${highlighted.has(square) ? 'ring-2 ring-inset ring-komaru-accent' : ''}`}
          title={square}
        >
          {piece && <span className={`select-none text-[1.65rem] leading-none ${piece.color === 'w' ? 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]' : 'text-komaru-bg drop-shadow-[0_1px_1px_rgba(255,255,255,0.35)]'}`}>{PIECES[pieceKey]}</span>}
        </div>
      ))}
    </div>
  )
}
