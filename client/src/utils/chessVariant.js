// Chess variant support module
// Provides createChessGame, validateChessFen and chess.js integration

// Import chess.js StandardChess (named export)
import { Chess as StandardChess } from 'chess.js'

// Export createChessGame function
export function createChessGame(fen, { chess960 = false } = {}) {
  if (chess960) {
    try {
      // Try to use Chess960 from chess.mjs
      const Chess960Module = require('chess.mjs/src/Chess960.js')
      const Chess960 = Chess960Module.Chess960
      const game = fen ? new Chess960(fen, { chess960: true }) : new Chess960({ chess960: true })
      return game
    } catch {
      // Fallback to standard chess.js
      return new StandardChess(fen || undefined)
    }
  }
  return new StandardChess(fen || undefined)
}

// Export validateChessFen function
export function validateChessFen(fen, { chess960 = false } = {}) {
  if (typeof fen !== 'string' || !fen.trim()) return { valid: false, error: 'FEN is empty.' }
  try {
    const game = createChessGame(fen.trim(), { chess960 })
    return { valid: true, fen: game.fen() }
  } catch (error) {
    return { valid: false, error: error instanceof Error ? error.message : 'Invalid FEN.' }
  }
}

// Export StandardChess as named export for direct access if needed
export { StandardChess }

// Export Chess class as default export for backwards compatibility
export default StandardChess