import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { applyChessMoveWithHistory } from '../src/utils/chessHistory.js'

const startFen = new Chess().fen()
let current = new Chess(startFen)
let committed = applyChessMoveWithHistory(startFen, [], current.move({ from: 'e2', to: 'e4' }))
assert.equal(committed.game.history().join(' '), 'e4')
current = new Chess(committed.game.fen())
committed = applyChessMoveWithHistory(startFen, committed.game.history({ verbose: true }), current.move({ from: 'e7', to: 'e5' }))
assert.equal(committed.game.history().join(' '), 'e4 e5')
current = new Chess(committed.game.fen())
committed = applyChessMoveWithHistory(startFen, committed.game.history({ verbose: true }), current.move({ from: 'g1', to: 'f3' }))
assert.equal(committed.game.history().join(' '), 'e4 e5 Nf3')

const promotionFen = '7k/P7/8/8/8/8/8/7K w - - 0 1'
for (const promotion of ['q', 'r', 'b', 'n']) {
  const preview = new Chess(promotionFen)
  const move = preview.move({ from: 'a7', to: 'a8', promotion })
  const result = applyChessMoveWithHistory(promotionFen, [], move)
  assert.equal(result.game.get('a8').type, promotion)
  assert.equal(result.game.history().length, 1)
}
let repetitionHistory = []
let repeatedGame = new Chess(startFen)
for (const san of ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']) {
  const preview = new Chess(repeatedGame.fen())
  const move = preview.move(san)
  const result = applyChessMoveWithHistory(startFen, repetitionHistory, move)
  repeatedGame = result.game
  repetitionHistory = repeatedGame.history({ verbose: true })
}
assert.equal(repeatedGame.isThreefoldRepetition(), true)
console.log('Verified single commits, preserved repetition history, and all four promotion choices.')
