import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { FastBoard, Searcher, perft, moveKey } from '../src/utils/fastChess.js'

// Reference node counts from the chess programming wiki perft suite.
const SUITE = [
  ['startpos', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [20, 400, 8902, 197281]],
  ['kiwipete', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['endgame', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
  ['promotions', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
  ['position5', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
]
for (const [name, fen, expected] of SUITE) {
  expected.forEach((nodes, index) => assert.equal(perft(FastBoard.fromFen(fen), index + 1), nodes, `${name} perft(${index + 1})`))
}

// The move list must match chess.js on random playouts, and make/unmake must restore the hash.
let seed = 12345
const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
for (let game = 0; game < 40; game += 1) {
  const reference = new Chess()
  for (let ply = 0; ply < 120 && !reference.isGameOver(); ply += 1) {
    const board = FastBoard.fromFen(reference.fen())
    const before = [board.h1, board.h2]
    const fast = board.legalMoves().map(moveKey).sort()
    const slow = reference.moves({ verbose: true }).map(move => `${move.from}${move.to}${move.promotion || ''}`).sort()
    assert.deepEqual(fast, slow, `move list differs at ${reference.fen()}`)
    assert.deepEqual([board.h1, board.h2], before, 'legalMoves must restore the hash')
    const choices = reference.moves()
    reference.move(choices[Math.floor(rand() * choices.length)])
  }
}

// Evaluation is symmetric: a colour-mirrored position scores the same for the side to move.
const mirrored = (fen) => {
  const [placement, turn, castling, ep] = fen.split(' ')
  const flipped = placement.split('/').reverse().map(row => [...row].map(ch => (/[a-z]/.test(ch) ? ch.toUpperCase() : ch.toLowerCase())).join('')).join('/')
  const flippedCastling = castling === '-' ? '-' : [...castling].map(ch => (/[a-z]/.test(ch) ? ch.toUpperCase() : ch.toLowerCase())).sort().join('')
  return `${flipped} ${turn === 'w' ? 'b' : 'w'} ${flippedCastling} ${ep === '-' ? '-' : `${ep[0]}${9 - Number(ep[1])}`} 0 1`
}
for (const fen of ['r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', '8/5pk1/6p1/8/3P4/2K5/5P2/8 w - - 0 1']) {
  assert.equal(FastBoard.fromFen(fen).evaluate(), FastBoard.fromFen(mirrored(fen)).evaluate(), `evaluation must be colour-symmetric: ${fen}`)
}

// Search finds a mate in one and a mate in two, and avoids a hanging queen.
const solve = (fen, depth) => {
  const board = FastBoard.fromFen(fen)
  const searcher = new Searcher(board, { maxNodes: 400_000, maxTimeMs: 5_000 })
  let outcome = null
  for (let d = 1; d <= depth; d += 1) {
    const result = searcher.searchRoot(d, board.legalMoves(), { margin: 0 })
    if (!result.completed) break
    outcome = result
  }
  const best = outcome.results.filter(item => item.exact).sort((a, b) => b.score - a.score)[0]
  return { key: moveKey(best.move), score: best.score, nodes: searcher.nodes }
}
assert.equal(solve('7k/5Q2/6K1/8/8/8/8/8 w - - 0 1', 3).key, 'f7g7', 'mate in one')
const mateTwo = solve('r2qkb1r/pp2nppp/3p4/2pNN1B1/2BnP3/3P4/PPP2PPP/R2bK2R w KQkq - 1 1', 4)
assert.equal(mateTwo.key, 'd5f6', 'mate in two (Nf6+ gxf6 Bxf7#)')
assert.equal(solve('rnb1kbnr/pppp1ppp/8/4p3/3PP2q/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 1', 3).key, 'f3h4', 'take the free queen')

const started = Date.now()
const board = FastBoard.fromFen('r2q1rk1/ppp2ppp/2np1n2/2b1p1B1/2B1P1b1/2NP1N2/PPP2PPP/R2Q1RK1 w - - 0 8')
const searcher = new Searcher(board, { maxNodes: 2_000_000, maxTimeMs: 1_000 })
let depth = 0
for (let d = 1; d <= 12; d += 1) { const result = searcher.searchRoot(d, board.legalMoves(), { margin: 0 }); if (!result.completed) break; depth = d }
const elapsed = Date.now() - started
console.log(`PASS perft suite, chess.js move-list parity, symmetric evaluation, mate search. Middlegame: depth ${depth}, ${searcher.nodes} nodes in ${elapsed}ms (${Math.round(searcher.nodes / (elapsed / 1000))} nps).`)
