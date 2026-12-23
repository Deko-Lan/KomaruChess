import { Chess as StandardChess } from 'chess.js'
import { Chess as ChessMjs } from 'chess.mjs'
import { Chess960 } from 'chess.mjs/src/Chess960.js'

function withCheckAlias(game) {
  if (typeof game.inCheck !== 'function' && typeof game.isCheck === 'function') {
    game.inCheck = game.isCheck.bind(game)
  }
  game.__komaruStartFen = game.fen()
  return game
}

export function createChessGame(fen, { chess960 = false } = {}) {
  if (chess960) {
    const game = fen ? new ChessMjs(fen, { chess960: true }) : new ChessMjs({ chess960: true })
    return withCheckAlias(game)
  }
  return withCheckAlias(new StandardChess(fen || undefined))
}

export function validateChessFen(fen, { chess960 = false } = {}) {
  if (typeof fen !== 'string' || !fen.trim()) return { valid: false, error: 'FEN is empty.' }
  try {
    const game = createChessGame(fen.trim(), { chess960 })
    return { valid: true, fen: game.fen() }
  } catch (error) {
    return { valid: false, error: error instanceof Error ? error.message : 'Invalid FEN.' }
  }
}

export { Chess960 }
