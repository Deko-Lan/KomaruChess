import { createChessGame } from './chessVariant.js'

function moveOptions(move) {
  const options = { from: move.from, to: move.to }
  if (move.promotion) options.promotion = move.promotion
  return options
}

export function replayChessHistory(startFen, moves = [], options = {}) {
  const game = createChessGame(startFen, options)
  for (const move of moves) game.move(moveOptions(move))
  return game
}

export function applyChessMoveWithHistory(startFen, moves, move, options = {}) {
  const game = replayChessHistory(startFen, moves, options)
  const appliedMove = game.move(moveOptions(move))
  return { game, move: appliedMove }
}
