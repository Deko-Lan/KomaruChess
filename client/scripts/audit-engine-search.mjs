import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { getBotSearchProfile, searchBotMove } from '../src/utils/botSearch.js'

const ratings = Array.from({ length: 20 }, (_, index) => 200 + index * 200)
const profiles = ratings.map(rating => getBotSearchProfile({ rating }))
assert.equal(profiles[0].rating, 200)
assert.equal(profiles.at(-1).rating, 4_000)
for (let index = 1; index < profiles.length; index += 1) {
  assert.ok(profiles[index].maxNodes >= profiles[index - 1].maxNodes, 'node budget must not decrease with rating')
  assert.ok(profiles[index].maxTimeMs >= profiles[index - 1].maxTimeMs, 'time budget must not decrease with rating')
  assert.ok(profiles[index].maxDepth >= profiles[index - 1].maxDepth, 'search depth must not decrease with rating')
}
assert.equal(getBotSearchProfile({ isStockfish: true, level: 1 }).rating, 200)
assert.equal(getBotSearchProfile({ isStockfish: true, level: 20 }).rating, 4_000)

const mateInOne = new Chess('7k/5Q2/6K1/8/8/8/8/8 w - - 0 1')
const mateFen = mateInOne.fen()
const mateResult = searchBotMove(mateInOne, { rating: 3_000 }, { maxDepth: 3, maxNodes: 20_000, maxTimeMs: 1_000, noiseCp: 0 })
assert.ok(mateResult.move, 'the mate position should return a move')
const mateProbe = new Chess(mateFen)
mateProbe.move({ from: mateResult.move.from, to: mateResult.move.to, ...(mateResult.move.promotion ? { promotion: mateResult.move.promotion } : {}) })
assert.equal(mateProbe.isCheckmate(), true, 'the search should find the forced mate in one')
assert.equal(mateInOne.fen(), mateFen, 'search must not mutate the caller game')

const stalemate = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')
assert.equal(stalemate.isStalemate(), true)
assert.equal(searchBotMove(stalemate, { rating: 2_000 }).move, null, 'stalemate has no move')
const insufficient = new Chess('7k/8/8/8/8/8/8/7K w - - 0 1')
assert.equal(insufficient.isInsufficientMaterial(), true)
assert.equal(searchBotMove(insufficient, { rating: 2_000 }).move, null, 'drawn king-only positions have no search move')

const boundedGame = new Chess()
const boundedFen = boundedGame.fen()
const bounded = searchBotMove(boundedGame, { rating: 4_000 }, { maxDepth: 10, maxNodes: 128, maxTimeMs: 1_000, noiseCp: 0, disableOpeningBook: true })
assert.ok(bounded.move, 'the node-limited search should still return a legal fallback')
assert.ok(bounded.nodes > 0, 'the bounded test must execute search rather than only select a book move')
assert.ok(bounded.nodes <= 128, 'the search must honor its node limit')
assert.equal(boundedGame.fen(), boundedFen, 'bounded search must leave the input position intact')
const legalMove = new Chess(boundedFen).moves({ verbose: true }).some(move => move.from === bounded.move.from && move.to === bounded.move.to && (move.promotion || '') === (bounded.move.promotion || ''))
assert.equal(legalMove, true, 'the selected move must be legal')

console.log(`Validated ${profiles.length} monotonic skill tiers, mate-in-one, stalemate/draw handling, and bounded legal search (${bounded.nodes} nodes).`)
