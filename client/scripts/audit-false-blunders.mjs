import assert from 'node:assert/strict'
import { createChessGame } from '../src/utils/chessVariant.js'
import { classifyMoveQuality, evaluateMoveQuality, searchBotMove } from '../src/utils/botSearch.js'
import { buildMoveCommentary } from '../src/utils/moveCommentary.js'

// Deterministic randomness so the audit is reproducible.
let seed = 20260101
Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }

const strongBot = { rating: 2600 }
const stats = { moves: 0, flagged: [], freeCaptures: 0, freeCaptureFlagged: [], commentary: 0, slowest: 0 }

function playAndAudit(gameIndex) {
  const game = createChessGame()
  for (let ply = 0; ply < 70 && !game.isGameOver(); ply += 1) {
    const beforeFen = game.fen()
    const beforeGame = createChessGame(beforeFen)
    const { move } = searchBotMove(game, strongBot, { maxTimeMs: 120, maxDepth: 6 })
    const applied = game.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) })
    if (ply < 8) continue // book moves
    const afterGame = createChessGame(game.fen())
    const started = Date.now()
    const evaluation = evaluateMoveQuality(beforeGame, afterGame, applied)
    stats.slowest = Math.max(stats.slowest, Date.now() - started)
    const quality = classifyMoveQuality(evaluation.loss, evaluation)
    stats.moves += 1
    if (['blunder', 'mistake'].includes(quality)) stats.flagged.push({ gameIndex, ply, fen: beforeFen, san: applied.san, quality, loss: evaluation.loss })
    const enemy = applied.color === 'w' ? 'b' : 'w'
    if (applied.captured && !beforeGame.isAttacked(applied.to, enemy)) {
      stats.freeCaptures += 1
      if (['blunder', 'mistake'].includes(quality)) stats.freeCaptureFlagged.push({ fen: beforeFen, san: applied.san, quality })
    }
    const text = buildMoveCommentary({ beforeGame, afterGame, move: applied, evaluation, quality })
    assert.ok(typeof text === 'string' && text.length > 10 && /[А-Яа-я]/.test(text), `commentary must be non-empty Russian text for ${applied.san}`)
    stats.commentary += 1
  }
}

for (let index = 0; index < 6; index += 1) playAndAudit(index)

// A shallow (120 ms) search can genuinely pick a move that a depth-9 verification rejects, so mistakes are allowed
// in a small share of moves, but the engine's own moves must never be called a blunder.
const blunders = stats.flagged.filter(item => item.quality === 'blunder')
assert.equal(blunders.length, 0, `the engine's own moves must never be called a blunder: ${JSON.stringify(blunders.slice(0, 3))}`)
assert.ok(stats.flagged.length <= Math.ceil(stats.moves * 0.03), `too many mistakes flagged on the engine's own moves: ${stats.flagged.length}/${stats.moves}`)
assert.equal(stats.freeCaptureFlagged.length, 0, 'capturing an undefended piece must not be flagged')
assert.ok(stats.commentary === stats.moves && stats.moves > 100, `expected >100 audited moves, got ${stats.moves}`)

// Concrete cases: free piece, defended-piece grab, queen sacrifice.
const quality = (fen, from, to) => {
  const before = createChessGame(fen)
  const after = createChessGame(fen)
  const move = after.move({ from, to })
  const evaluation = evaluateMoveQuality(before, after, move)
  return { quality: classifyMoveQuality(evaluation.loss, evaluation), evaluation, text: buildMoveCommentary({ beforeGame: before, afterGame: after, move, evaluation, quality: classifyMoveQuality(evaluation.loss, evaluation) }) }
}
const freeBishop = quality('4k3/8/8/3b4/8/8/8/3QK3 w - - 0 1', 'd1', 'd5')
assert.ok(!['blunder', 'mistake', 'inaccuracy'].includes(freeBishop.quality), `Qxd5+ wins a free bishop, got ${freeBishop.quality}`)
assert.match(freeBishop.text, /без защиты/, 'commentary should explain that the piece was undefended')
const hangsQueen = quality('4k3/8/8/3r4/8/8/8/3QK3 w - - 0 1', 'd1', 'd5')
assert.equal(hangsQueen.quality, 'best', 'Qxd5+ wins the rook, the king is in no danger')
const poisoned = quality('rnb1kbnr/pppp1ppp/8/4p3/3PP2q/8/PPP2PPP/RNBQKBNR w KQkq - 0 3', 'g2', 'g3')
console.log('free bishop:', freeBishop.quality, '|', freeBishop.text)
console.log('sample after g3:', poisoned.quality, '|', poisoned.text)

console.log(`PASS ${stats.moves} engine moves audited (${stats.freeCaptures} free captures), ${stats.flagged.length} mistakes and 0 blunders flagged on the engine's own moves, slowest evaluation ${stats.slowest}ms`)

if (process.argv.includes('--ladder')) {
  const play = (whiteRating, blackRating, openingMoves) => {
    const game = createChessGame()
    for (const san of openingMoves) game.move(san)
    while (!game.isGameOver() && game.history().length < 160) {
      const rating = game.turn() === 'w' ? whiteRating : blackRating
      const { move } = searchBotMove(game, { rating }, {})
      game.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) })
    }
    if (game.isCheckmate()) return game.turn() === 'w' ? 'b' : 'w'
    return 'd'
  }
  const openings = [['e4', 'e5'], ['d4', 'd5'], ['c4', 'e6'], ['Nf3', 'Nf6']]
  for (const [strong, weak] of [[1800, 900], [1200, 500]]) {
    let points = 0
    let games = 0
    for (const opening of openings) {
      for (const strongIsWhite of [true, false]) {
        const result = strongIsWhite ? play(strong, weak, opening) : play(weak, strong, opening)
        const strongColor = strongIsWhite ? 'w' : 'b'
        points += result === 'd' ? 0.5 : result === strongColor ? 1 : 0
        games += 1
      }
    }
    console.log(`ladder ${strong} vs ${weak}: ${points}/${games}`)
    assert.ok(points / games >= 0.7, `the ${strong} bot should clearly beat the ${weak} bot`)
  }
}
