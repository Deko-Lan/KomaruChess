import { Chess } from 'chess.js'

function moveOptions(move) {
  const options = { from: move.from, to: move.to }
  if (move.promotion) options.promotion = move.promotion
  return options
}

export function replayChessHistory(startFen, moves = []) {
  const game = new Chess(startFen)
  for (const move of moves) game.move(moveOptions(move))
  return game
}

export function applyChessMoveWithHistory(startFen, moves, move) {
  const game = replayChessHistory(startFen, moves)
  const appliedMove = game.move(moveOptions(move))
  return { game, move: appliedMove }
}
