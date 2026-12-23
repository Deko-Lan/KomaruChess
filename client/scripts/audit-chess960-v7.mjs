import assert from 'node:assert/strict'
import { Chess960, createChessGame } from '../src/utils/chessVariant.js'
import { applyChessMoveWithHistory, replayChessHistory } from '../src/utils/chessHistory.js'
import { getTacticalMoveBonus, searchBotMove } from '../src/utils/botSearch.js'

const starts = new Set()
for (let id = 0; id < 960; id += 1) {
  const fen = Chess960.generateStartPosition(id)
  assert.equal(starts.has(fen), false, `Chess960 position ${id} must be unique`)
  const game = createChessGame(fen, { chess960: true })
  assert.equal(game.chess960(), true)
  const legalMoves = game.moves({ verbose: true })
  assert.equal(legalMoves.filter(move => move.piece === 'p').length, 16, `Chess960 position ${id} should allow all initial pawn pushes`)
  starts.add(fen)
}
assert.equal(starts.size, 960)
const immediateCastleStart = createChessGame(Chess960.generateStartPosition(3), { chess960: true })
assert.ok(immediateCastleStart.moves({ verbose: true }).some(move => move.san === 'O-O'))

const castleFen = 'bnrqnkrb/pppppppp/8/8/8/8/PPPPPPPP/BNRQNKRB w KQkq - 0 1'
const castleStart = createChessGame(castleFen, { chess960: true })
const castleMove = castleStart.moves({ square: 'f1', verbose: true }).find(move => move.san === 'O-O')
assert.ok(castleMove, 'Chess960 must allow a king-rook swap castle')
const committed = applyChessMoveWithHistory(castleFen, [], castleMove, { chess960: true })
assert.equal(committed.game.get('g1').type, 'k')
assert.equal(committed.game.get('f1').type, 'r')
const replayed = replayChessHistory(castleFen, committed.game.history({ verbose: true }), { chess960: true })
assert.equal(replayed.fen(), committed.game.fen())
assert.equal(replayed.undo().san, 'O-O')
assert.equal(replayed.fen(), castleFen)
committed.game.setHeader('SetUp', '1')
committed.game.setHeader('FEN', castleFen)
committed.game.setHeader('Variant', 'Chess960')
const importedReport = createChessGame(castleFen, { chess960: true })
importedReport.loadPgn(committed.game.pgn())
assert.equal(importedReport.fen(), committed.game.fen())

const forkFen = 'r3k3/3q4/8/3N4/8/8/8/7K w - - 0 1'
const forkGame = createChessGame(forkFen)
const forkMove = forkGame.moves({ square: 'd5', verbose: true }).find(move => move.san.startsWith('Nf6'))
assert.ok(forkMove, 'the knight fork should be legal')
const forkPosition = applyChessMoveWithHistory(forkFen, [], forkMove).game
assert.ok(getTacticalMoveBonus(forkPosition, 'w') > 0, 'the search should reward a checking fork')

const pinGame = createChessGame('4k3/4n3/8/8/8/8/8/K3R3 w - - 0 1')
assert.ok(getTacticalMoveBonus(pinGame, 'w') > 0, 'the search should recognize a pinned piece')

const standard = createChessGame()
const bookMove = searchBotMove(standard, { rating: 2_400 }, { noiseCp: 0 })
assert.equal(bookMove.opening, true)
assert.ok(['e4', 'd4', 'Nf3', 'c4'].includes(bookMove.move.san))

const variantFen = Chess960.generateStartPosition(604)
const variant = createChessGame(variantFen, { chess960: true })
const variantResult = searchBotMove(variant, { isStockfish: true, level: 3 }, { maxDepth: 1, maxNodes: 500, maxTimeMs: 50, noiseCp: 0 })
assert.ok(variantResult.move)
const variantProbe = createChessGame(variantFen, { chess960: true })
assert.ok(variantProbe.move({ from: variantResult.move.from, to: variantResult.move.to, ...(variantResult.move.promotion ? { promotion: variantResult.move.promotion } : {}) }))
assert.equal(variant.fen(), variantFen, 'search must leave the Chess960 source game unchanged')

let workerMessageHandler = null
let workerResponse = null
globalThis.self = {
  addEventListener: (event, handler) => { if (event === 'message') workerMessageHandler = handler },
  postMessage: response => { workerResponse = response },
}
await import('../src/workers/localBotWorker.js')
const workerStart = createChessGame(castleFen, { chess960: true })
workerStart.move({ from: 'f1', to: 'g1' })
const workerFen = workerStart.fen()
const workerHistory = workerStart.history({ verbose: true }).map(({ from, to, promotion }) => ({ from, to, ...(promotion ? { promotion } : {}) }))
workerMessageHandler({ data: { requestId: 91, fen: workerFen, startFen: castleFen, history: workerHistory, chess960: true, bot: { rating: 900 } } })
assert.equal(workerResponse.requestId, 91)
const workerProbe = replayChessHistory(castleFen, workerHistory, { chess960: true })
assert.equal(workerProbe.fen(), workerFen)
assert.ok(workerProbe.move({ from: workerResponse.move.from, to: workerResponse.move.to, ...(workerResponse.move.promotion ? { promotion: workerResponse.move.promotion } : {}) }))
delete globalThis.self

console.log('Validated all 960 starts, Chess960 castling/history/undo, tactical fork/pin scores, opening book, legal variant search, and worker history round-trip.')
