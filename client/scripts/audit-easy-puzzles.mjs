import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { createChessGame } from '../src/utils/chessVariant.js'
import { searchBotMove } from '../src/utils/botSearch.js'
import { EASY_PUZZLES } from '../src/utils/easyPuzzles.js'

const ids = new Set()
for (const puzzle of EASY_PUZZLES) {
  assert.ok(!ids.has(puzzle.id), `duplicate puzzle id ${puzzle.id}`)
  ids.add(puzzle.id)
  const game = new Chess(puzzle.fen)
  assert.equal(game.turn(), puzzle.fen.split(' ')[1], `side to move in ${puzzle.id}`)
  // The first move must be the engine's top choice, so the "only correct" answer is really the best one.
  const { move } = searchBotMove(createChessGame(puzzle.fen), { rating: 2800 }, { maxDepth: 8, maxTimeMs: 600, noiseCp: 0, randomMoves: false, disableOpeningBook: true })
  const probe = new Chess(puzzle.fen)
  assert.equal(probe.move({ from: move.from, to: move.to, promotion: move.promotion }).san, puzzle.solution[0], `engine prefers a different first move in puzzle ${puzzle.id}`)
  for (const san of puzzle.solution) assert.ok(game.move(san), `illegal move ${san} in puzzle ${puzzle.id}`)
  if (puzzle.themes.includes('mate')) assert.ok(game.isCheckmate(), `puzzle ${puzzle.id} must end in checkmate`)
}
console.log(`PASS ${EASY_PUZZLES.length} easy puzzles: legal lines, engine-confirmed first moves, mates end in checkmate`)
