import { createChessGame } from './chessVariant.js'
import { FastBoard, Searcher, INF, MATE_BOUND, MATE_SCORE, moveKey } from './fastChess.js'

const PIECE_VALUES = Object.freeze({ p: 100, n: 320, b: 330, r: 500, q: 900, k: 20_000 })
const STANDARD_START_FEN = createChessGame().fen()

// ---------------------------------------------------------------------------
// Opening book: full lines in SAN, folded into "moves so far" -> candidate replies.
// A reply that appears in several lines is chosen more often.
// ---------------------------------------------------------------------------
const BOOK_LINES = [
  'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 d4 Nbd7',
  'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8 Kxd8',
  'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6 Bb3 Ba7',
  'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1 d6 c3 a6',
  'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4 Ba6',
  'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3 Be7 O-O Nc6 Re1 Bg4',
  'e4 e5 Nf3 d6 d4 Nf6 Nc3 Nbd7 Bc4 Be7 O-O O-O',
  'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3 Be7 d4 O-O Bd3 f5',
  'e4 e5 f4 exf4 Nf3 g5 h4 g4 Ng5 h6 Nxf7 Kxf7 d4 d6 Nc3 Ne7',
  'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O Nbd7',
  'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6 Bc4 Bd7 O-O-O Rc8',
  'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nf6 Nc3 d6 Be2 Be7 O-O O-O f4 Nc6 Be3 a6 Kh1 Qc7',
  'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 Qc7 Be3 a6 Qd2 Nf6 O-O-O Be7',
  'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6 Na3 b5 Nd5 Be7',
  'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4 d6 Bc4 Nb6 Bb5 dxe5 Nxe5 Bd7',
  'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3 bxc3 Ne7 Qg4 Qc7 Qxg7 Rg8 Qxh7 cxd4',
  'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 Bxe7 Qxe7 f4 O-O Nf3 c5',
  'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 Nh6 b4 cxd4 cxd4 Nf5',
  'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7 h5 Bh7 Bd3 Bxd3 Qxd3 e6',
  'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 Be3 Qb6 Nc3 Nc6',
  'e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 Nf3 Be7 cxd5 Nxd5 Bd3 Nc6',
  'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6 Bc4 Bf5',
  'e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O O-O c6',
  'e4 Nf6 e5 Nd5 d4 d6 Nf3 Bg4 Be2 e6 O-O Be7 c4 Nb6',
  'e4 g6 d4 Bg7 Nc3 d6 Be3 a6 Qd2 b5 f3 Nd7',
  'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6 Bd3 Bb7 O-O Nbd7',
  'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6 Qe2 b5 Bb3 Nc6 Rd1 Qc7',
  'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4 O-O O-O Qe2 Bg4',
  'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7 Bd3 dxc4 Bxc4 b5 Bd3 a6 e4 c5',
  'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5 O-O Nc6 a3 Bxc3 bxc3 dxc4 Bxc4 Qc7',
  'd4 Nf6 c4 e6 Nf3 b6 g3 Bb7 Bg2 Be7 O-O O-O Nc3 Ne4 Qc2 Nxc3 Qxc3 c5',
  'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7 Ne1 Nd7 Nd3 f5',
  'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 Nf3 c5 Rb1 O-O Be2 cxd4 cxd4 Qa5',
  'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 e6 Ngf3 Bd6 Bg3 O-O Bd3 b6',
  'd4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 h3 Nbd7 O-O b6',
  'd4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O O-O dxc4 Qc2 a6 Qxc4 b5 Qc2 Bb7 Bd2 Be4',
  'c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5 Bg2 Nb6 O-O Be7 d3 O-O',
  'c4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 Nf3 e6 O-O Nge7 d3 O-O',
  'c4 e6 Nc3 d5 d4 Nf6 Nf3 Be7 Bg5 O-O e3 h6 Bh4 b6',
  'Nf3 d5 g3 Nf6 Bg2 c6 O-O Bg4 d3 Nbd7 Nbd2 e6 e4 Be7',
  'Nf3 d5 c4 e6 g3 Nf6 Bg2 Be7 O-O O-O d4 dxc4 Qc2 a6',
  'Nf3 Nf6 c4 g6 Nc3 Bg7 e4 d6 d4 O-O Be2 e5 O-O',
  'd4 f5 g3 Nf6 Bg2 e6 Nf3 Be7 O-O O-O c4 d6 Nc3 Qe8',
  'd4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4 g6 Nf3 Bg7 Be2 O-O O-O Re8',
]

const normalizeSan = san => String(san).replace(/[+#?!]/g, '')
const OPENING_BOOK = (() => {
  const book = new Map()
  for (const line of BOOK_LINES) {
    const moves = line.split(' ')
    for (let index = 0; index < moves.length; index += 1) {
      const key = moves.slice(0, index).join(' ')
      if (!book.has(key)) book.set(key, [])
      book.get(key).push(moves[index])
    }
  }
  return book
})()

const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value))
const sameMove = (left, right) => left && right && left.from === right.from && left.to === right.to && (left.promotion || '') === (right.promotion || '')
const sanKey = move => `${move.from}${move.to}${move.promotion || ''}`

export function getBotSearchProfile(bot = {}) {
  const stockfishLevel = Number(bot.level)
  const requestedRating = bot.isStockfish && stockfishLevel > 0
    ? stockfishLevel * 200
    : Number(bot.rating) || 200
  const rating = clamp(requestedRating, 200, 4000)
  const strength = (rating - 200) / 3800
  return {
    rating,
    // Zak (100 Elo) and other sub-200 bots really do play random legal moves.
    randomMoves: !bot.isStockfish && requestedRating < 200,
    maxDepth: 1 + Math.round(strength ** 0.9 * 11),
    maxNodes: Math.round(4_000 + (strength ** 1.6) * 900_000),
    maxTimeMs: Math.round(40 + strength * 760),
    maxQuiescenceDepth: 2 + Math.round(strength ** 0.7 * 8),
    noiseCp: Math.round(350 * (1 - strength) ** 2),
    // A bot above ~450 Elo never picks a move that is clearly worse than its best by more than this.
    blunderGuardCp: rating < 450 ? Infinity : Math.round(clamp(900 * Math.exp(-(rating - 500) / 650), 20, 900)),
    bookPlies: rating < 500 ? 0 : rating < 900 ? 4 : rating < 1400 ? 8 : rating < 2000 ? 12 : 24,
  }
}

// ---------------------------------------------------------------------------
// Tactical heuristics on chess.js positions (used by move labelling and commentary)
// ---------------------------------------------------------------------------
function findPinnedPieces(board, kingColor, attackerColor) {
  const king = board.flat().find(piece => piece?.color === kingColor && piece.type === 'k')
  if (!king) return []
  const kingRow = 8 - Number(king.square[1])
  const kingCol = king.square.charCodeAt(0) - 97
  const directions = [
    [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [-1, 1], [1, -1], [1, 1],
  ]
  const pinned = []
  for (const [rowStep, colStep] of directions) {
    let row = kingRow + rowStep
    let col = kingCol + colStep
    let candidate = null
    while (row >= 0 && row < 8 && col >= 0 && col < 8) {
      const piece = board[row][col]
      if (piece) {
        if (!candidate) {
          if (piece.color !== kingColor) break
          candidate = piece
        } else {
          if (piece.color === kingColor) break
          const orthogonal = rowStep === 0 || colStep === 0
          const matchingSlider = piece.type === 'q' || (orthogonal && piece.type === 'r') || (!orthogonal && piece.type === 'b')
          if (piece.color === attackerColor && matchingSlider) pinned.push(candidate)
          break
        }
      }
      row += rowStep
      col += colStep
    }
  }
  return pinned
}

export function getTacticalMoveBonus(game, moverColor) {
  if (!game || typeof game.isAttacked !== 'function') return 0
  const enemyColor = moverColor === 'w' ? 'b' : 'w'
  const board = game.board()
  const forkTargets = []
  let hangingValue = 0
  let exposedValue = 0
  for (const row of board) {
    for (const piece of row) {
      if (!piece || piece.type === 'k') continue
      const value = PIECE_VALUES[piece.type] || PIECE_VALUES.p
      if (piece.color === enemyColor && game.isAttacked(piece.square, moverColor)) {
        if (value >= PIECE_VALUES.n) forkTargets.push(value)
        if (!game.isAttacked(piece.square, enemyColor)) hangingValue += value
      } else if (piece.color === moverColor && game.isAttacked(piece.square, enemyColor) && !game.isAttacked(piece.square, moverColor)) {
        exposedValue += value
      }
    }
  }
  const enemyKing = board.flat().find(piece => piece?.color === enemyColor && piece.type === 'k')
  const givesCheck = !!enemyKing && game.isAttacked(enemyKing.square, moverColor)
  const forkTargetCount = forkTargets.length + (givesCheck ? 1 : 0)
  const forkValueBonus = forkTargets.length ? Math.min(70, Math.min(...forkTargets) * 0.04) : 0
  const forkBonus = forkTargetCount > 1
    ? 45 + forkValueBonus + Math.max(0, forkTargetCount - 2) * 20
    : givesCheck ? 18 : 0
  const pinBonus = findPinnedPieces(board, enemyColor, moverColor).reduce((sum, piece) => sum + Math.min(55, (PIECE_VALUES[piece.type] || 100) * 0.08), 0)
  return forkBonus + Math.min(120, hangingValue * 0.12) + pinBonus - Math.min(100, exposedValue * 0.12)
}

// ---------------------------------------------------------------------------
// Bot move selection
// ---------------------------------------------------------------------------
function getOpeningBookMove(game, legalMoves, profile) {
  if (typeof game.chess960 === 'function' && game.chess960()) return null
  const history = game.history()
  if (history.length >= (profile.bookPlies || 0)) return null
  const startFen = game.__komaruStartFen
  if (startFen ? startFen !== STANDARD_START_FEN : history.length > 0 || game.fen() !== STANDARD_START_FEN) return null
  const choices = OPENING_BOOK.get(history.map(normalizeSan).join(' '))
  if (!choices?.length) return null
  const legal = choices
    .map(san => legalMoves.find(candidate => normalizeSan(candidate.san) === san))
    .filter(Boolean)
  return legal.length ? legal[Math.floor(Math.random() * legal.length)] : null
}

function orderRootMoves(board, moves) {
  const values = [0, 100, 320, 330, 500, 900, 20_000]
  const scored = moves.map(move => {
    const victim = Math.abs(board.board[(move >> 7) & 127])
    const attacker = Math.abs(board.board[move & 127])
    return { move, score: (victim ? values[victim] * 10 - attacker : 0) + (((move >> 14) & 7) ? 5_000 : 0) }
  })
  return scored.sort((left, right) => right.score - left.score).map(item => item.move)
}

function sortByScore(results) {
  return results.slice().sort((left, right) => (Number(right.exact) - Number(left.exact)) || right.score - left.score).map(item => item.move)
}

function noisyBestMove(results, noiseCp) {
  let best = null
  let bestAdjustedScore = -INF
  for (const result of results) {
    const isForcedMate = Math.abs(result.score) >= MATE_BOUND
    const noise = noiseCp > 0 && !isForcedMate ? (Math.random() - 0.5) * noiseCp : 0
    const adjustedScore = result.score + noise
    if (adjustedScore > bestAdjustedScore) {
      best = result
      bestAdjustedScore = adjustedScore
    }
  }
  return best
}

export function searchBotMove(gameOrFen, bot = {}, overrides = {}) {
  const chess960 = !!overrides.chess960
  const game = typeof gameOrFen === 'string'
    ? createChessGame(gameOrFen, { chess960 })
    : gameOrFen
  const profile = { ...getBotSearchProfile(bot), ...overrides }
  const legalMoves = game?.moves({ verbose: true }) || []
  if (!legalMoves.length || game.isGameOver()) return { move: null, score: 0, nodes: 0, depth: 0, profile }

  if (profile.randomMoves) {
    const mating = legalMoves.filter(move => move.san.endsWith('#'))
    const pool = mating.length && Math.random() < 0.5 ? mating : legalMoves
    return { move: pool[Math.floor(Math.random() * pool.length)], score: 0, nodes: 0, depth: 0, profile, random: true }
  }

  const openingMove = overrides.disableOpeningBook ? null : getOpeningBookMove(game, legalMoves, profile)
  if (openingMove) return { move: openingMove, score: 0, nodes: 0, depth: 0, profile, opening: true }

  const board = FastBoard.fromFen(game.fen(), { castling: !chess960 })
  const byKey = new Map(legalMoves.map(move => [sanKey(move), move]))
  let rootMoves = board.legalMoves().filter(move => byKey.has(moveKey(move)))
  if (!rootMoves.length) return { move: legalMoves[0], score: 0, nodes: 0, depth: 0, profile }

  const searcher = new Searcher(board, {
    maxNodes: Math.max(1, Math.floor(Number(profile.maxNodes) || 1)),
    maxTimeMs: Math.max(1, Number(profile.maxTimeMs) || 1),
    maxQuiescenceDepth: Math.max(1, Math.floor(Number(profile.maxQuiescenceDepth) || 1)),
  })
  const noiseCp = Math.max(0, Number(profile.noiseCp) || 0)
  const guardCp = Number.isFinite(profile.blunderGuardCp) ? Math.max(0, profile.blunderGuardCp) : Infinity
  const margin = Math.min(noiseCp, guardCp)
  const maxDepth = clamp(Math.floor(Number(profile.maxDepth) || 1), 1, 14)

  let ordered = orderRootMoves(board, rootMoves)
  let completed = null
  let completedDepth = 0
  for (let depth = 1; depth <= maxDepth && !searcher.stopped; depth += 1) {
    const iteration = searcher.searchRoot(depth, ordered, { margin })
    if (!iteration.completed) break
    completed = iteration
    completedDepth = depth
    ordered = sortByScore(iteration.results)
    if (Math.abs(iteration.best) >= MATE_BOUND && margin === 0) break
  }

  let selected
  if (completed) {
    const candidates = completed.results.filter(result => result.exact && result.score >= completed.best - margin)
    selected = noisyBestMove(candidates.length ? candidates : completed.results.filter(result => result.exact), noiseCp)
  } else {
    // Not even depth 1 fit in the budget: fall back to a static one-ply choice.
    const scored = rootMoves.map(move => {
      board.makeMove(move)
      const score = -board.evaluate()
      board.unmakeMove()
      return { move, score, exact: true }
    })
    selected = noisyBestMove(scored, noiseCp)
  }
  const move = byKey.get(moveKey(selected.move)) || legalMoves[0]
  return { move, score: selected.score, nodes: searcher.nodes, depth: completedDepth, profile }
}

// ---------------------------------------------------------------------------
// Move quality: one consistent search per move
// ---------------------------------------------------------------------------
const QUICK_SEARCH = Object.freeze({ depth: 4, maxNodes: 150_000, maxTimeMs: 260 })
const VERIFY_SEARCH = Object.freeze({ depth: 9, maxNodes: 1_200_000, maxTimeMs: 1_100 })
const VERIFY_LOSS = 0.8
// Loss is measured in win probability (logistic, 220 cp scale) and reported in "pawn equivalents":
// at an equal position 1.0 is one pawn, while differences between already winning moves shrink to ~0.
const WIN_SCALE = 220
const PAWN_UNIT = 0.25 / WIN_SCALE * 100
const winProbability = centipawns => 1 / (1 + Math.exp(-clamp(centipawns, -3_000, 3_000) / WIN_SCALE))
const lossUnits = (bestCp, playedCp) => Math.max(0, (winProbability(bestCp) - winProbability(playedCp)) / PAWN_UNIT)

// Searches the position before the move and scores every root move with the same depth.
// The best move and the played move are both exact scores from the same completed iteration.
function measureMove(beforeFen, playedKey, chess960, limits) {
  const board = FastBoard.fromFen(beforeFen, { castling: !chess960 })
  const roots = board.legalMoves()
  const played = roots.find(move => moveKey(move) === playedKey)
  if (!played) return null
  const searcher = new Searcher(board, { maxNodes: limits.maxNodes, maxTimeMs: limits.maxTimeMs, maxQuiescenceDepth: 8 })
  let ordered = orderRootMoves(board, roots)
  let last = null
  for (let depth = 1; depth <= limits.depth && !searcher.stopped; depth += 1) {
    const iteration = searcher.searchRoot(depth, ordered, { margin: 0, forced: played })
    if (!iteration.completed) break
    last = { ...iteration, depth }
    ordered = sortByScore(iteration.results)
  }
  if (!last) return null
  const exact = last.results.filter(result => result.exact).sort((left, right) => right.score - left.score)
  const playedResult = last.results.find(result => result.move === played)
  if (!exact.length || !playedResult) return null
  const others = last.results.filter(result => result.move !== exact[0].move)
  const secondScore = others.length ? Math.max(...others.map(result => result.score)) : null
  return { depth: last.depth, bestScore: exact[0].score, bestMove: exact[0].move, playedScore: playedResult.score, secondScore, nodes: searcher.nodes, isTopMove: exact[0].move === played }
}

function isMaterialSacrifice(move, afterGame) {
  if (!move || !afterGame) return false
  const offeredPiece = afterGame.get(move.to)
  if (!offeredPiece || offeredPiece.color !== move.color || offeredPiece.type === 'k') return false
  const offeredValue = PIECE_VALUES[offeredPiece.type]
  const capturedValue = move.captured ? PIECE_VALUES[move.captured] : 0
  if (capturedValue >= offeredValue - 50) return false
  // Only a real piece (knight or more) counts, never a pawn; the offered piece must really be capturable at a profit:
  // either it is hanging, or the cheapest enemy attacker is worth clearly less than the piece.
  if (offeredValue < 300) return false
  const captures = afterGame.moves({ verbose: true }).filter(reply => reply.to === move.to && reply.captured === offeredPiece.type)
  if (!captures.length) return false
  const cheapestAttacker = Math.min(...captures.map(reply => PIECE_VALUES[reply.piece] || 0))
  const enemy = move.color === 'w' ? 'b' : 'w'
  const defended = typeof afterGame.isAttacked === 'function' ? afterGame.isAttacked(move.to, move.color) : false
  return !defended || cheapestAttacker + 50 < offeredValue - capturedValue
}

// A capture that wins at least as much as it risks (free piece, or an even-or-better trade).
export function isSoundCapture(afterGame, move) {
  if (!move?.captured) return false
  const enemy = move.color === 'w' ? 'b' : 'w'
  const gain = PIECE_VALUES[move.captured] || 0
  const risk = PIECE_VALUES[move.promotion ? 'q' : move.piece] || 0
  if (typeof afterGame?.isAttacked !== 'function') return gain >= risk
  return !afterGame.isAttacked(move.to, enemy) || gain >= risk - 40
}

export function evaluateMoveQuality(beforeGame, afterGame, move, bot = {}, overrides = {}) {
  const empty = {
    moverColor: move?.color || null,
    beforeScore: Number.NaN,
    afterScore: Number.NaN,
    loss: Number.NaN,
    bestSan: null,
    bestMove: null,
    depth: 0,
    verified: false,
    isTopMove: false,
    isTacticalImprovement: false,
    isMaterialSacrifice: false,
    retainsAdvantage: false,
    secondBestGap: 0,
    legalMoves: 0,
  }
  if (!beforeGame || !afterGame || !move) return empty

  const chess960 = !!overrides.chess960
  const moverColor = move.color || beforeGame.turn()
  const beforeFen = beforeGame.fen()
  const playedKey = sanKey(move)

  let measurement = measureMove(beforeFen, playedKey, chess960, QUICK_SEARCH)
  if (!measurement) return empty
  let loss = lossUnits(measurement.bestScore, measurement.playedScore)
  let verified = measurement.depth >= 2
  if (loss >= VERIFY_LOSS) {
    // A suspected mistake must survive a deeper search before it is reported.
    const deeper = measureMove(beforeFen, playedKey, chess960, VERIFY_SEARCH)
    if (deeper && deeper.depth > measurement.depth) {
      measurement = deeper
      loss = lossUnits(deeper.bestScore, deeper.playedScore)
      verified = true
    } else verified = false
  }
  if (!verified && loss >= VERIFY_LOSS) loss = VERIFY_LOSS - 0.01
  if (move.captured && !verified && isSoundCapture(afterGame, move)) loss = Math.min(loss, 0.35)

  const tacticalGain = getTacticalMoveBonus(afterGame, moverColor) - getTacticalMoveBonus(beforeGame, moverColor)
  const sacrifice = isMaterialSacrifice(move, afterGame)
  const hasTacticalFeature = !!(move.captured || move.promotion || afterGame.inCheck() || tacticalGain > 0 || sacrifice)
  const legalCount = beforeGame.moves().length
  const isTopMove = measurement.isTopMove || loss <= 0.02
  const bestMove = measurement.bestMove
  const bestVerbose = bestMove ? beforeGame.moves({ verbose: true }).find(candidate => sanKey(candidate) === moveKey(bestMove)) : null

  return {
    moverColor,
    beforeScore: measurement.bestScore / 100,
    afterScore: measurement.playedScore / 100,
    loss,
    rawLoss: Math.max(0, measurement.bestScore - measurement.playedScore) / 100,
    bestSan: bestVerbose?.san || null,
    bestMove: bestVerbose ? { from: bestVerbose.from, to: bestVerbose.to, ...(bestVerbose.promotion ? { promotion: bestVerbose.promotion } : {}) } : null,
    depth: measurement.depth,
    verified,
    isTopMove,
    isTacticalImprovement: hasTacticalFeature && loss <= 0.12,
    // A brilliant move needs: a real piece sacrificed, at least two alternatives, a position that stays clearly
    // winning (>= +1.5 pawns) and a position that was not already completely won (< +4 pawns, unless the sacrifice leads to a forced mate).
    isMaterialSacrifice: sacrifice && legalCount >= 3,
    retainsAdvantage: measurement.playedScore >= 150 && (measurement.bestScore < 400 || measurement.bestScore >= MATE_BOUND),
    secondBestGap: measurement.secondScore === null || measurement.secondScore === undefined ? 0 : Math.max(0, measurement.bestScore - measurement.secondScore) / 100,
    legalMoves: legalCount,
  }
}

export function classifyMoveQuality(loss, details = {}) {
  if (!Number.isFinite(loss)) return 'good'
  if (loss >= 1) {
    // A clearly winning move was available, and the played one still keeps the game: a missed chance, not a blunder.
    if (details.beforeScore >= 2 && details.afterScore >= -0.5) return 'miss'
    return loss >= 2.5 ? 'blunder' : 'mistake'
  }
  if (loss >= 0.4) return 'inaccuracy'
  if (loss <= 0.12 && (details.isTacticalImprovement || details.isTopMove)) {
    if (details.isTacticalImprovement && details.isMaterialSacrifice && details.retainsAdvantage) return 'brilliant'
    // "Great": the best move, and every other move is clearly worse (the only good move in the position).
    if (details.isTopMove && details.legalMoves >= 2 && details.secondBestGap >= 1.2 && details.beforeScore > -1.5 && details.beforeScore < 6) return 'great'
    return 'best'
  }
  if (loss <= 0.25) return 'excellent'
  return 'good'
}

// Multi-line analysis for the Analysis page: the best `lines` moves with real scores (white's point of view) and short
// principal variations. Every line gets its own exact iterative-deepening search over the remaining root moves.
export function analyzePositionLines(gameOrFen, { lines = 3, depth = 10, maxNodes = 900_000, maxTimeMs = 1_000, pvPlies = 6, chess960 = false } = {}) {
  const game = typeof gameOrFen === 'string' ? createChessGame(gameOrFen, { chess960 }) : gameOrFen
  const legal = game.moves({ verbose: true })
  if (!legal.length || game.isGameOver()) return { depth: 0, lines: [], terminal: game.isCheckmate() ? 'checkmate' : 'draw' }
  const board = FastBoard.fromFen(game.fen(), { castling: !chess960 })
  const byKey = new Map(legal.map(move => [sanKey(move), move]))
  let remaining = board.legalMoves().filter(move => byKey.has(moveKey(move)))
  const lineCount = clamp(Math.floor(Number(lines) || 1), 1, 5)
  const picked = []
  for (let index = 0; index < lineCount && remaining.length; index += 1) {
    const searcher = new Searcher(board, { maxNodes: Math.max(1, Math.floor(maxNodes / lineCount)), maxTimeMs: Math.max(30, Math.floor(maxTimeMs / lineCount)), maxQuiescenceDepth: 8 })
    let ordered = orderRootMoves(board, remaining)
    let best = null
    let reached = 0
    for (let current = 1; current <= depth && !searcher.stopped; current += 1) {
      const iteration = searcher.searchRoot(current, ordered, { margin: 0 })
      if (!iteration.completed) break
      best = iteration
      reached = current
      ordered = sortByScore(iteration.results)
      if (Math.abs(iteration.best) >= MATE_BOUND) break
    }
    if (!best) break
    const top = best.results.filter(result => result.exact).sort((left, right) => right.score - left.score)[0]
    if (!top) break
    picked.push({ move: top.move, score: top.score, depth: reached })
    remaining = remaining.filter(move => move !== top.move)
  }
  const whiteToMove = game.turn() === 'w'
  const result = picked.map(entry => {
    const verbose = byKey.get(moveKey(entry.move))
    const whiteScore = whiteToMove ? entry.score : -entry.score
    const isMate = Math.abs(entry.score) >= MATE_BOUND
    const mateIn = isMate ? Math.max(1, Math.ceil((MATE_SCORE - Math.abs(entry.score)) / 2)) : null
    const continuation = createChessGame(game.fen(), { chess960 })
    continuation.move({ from: verbose.from, to: verbose.to, ...(verbose.promotion ? { promotion: verbose.promotion } : {}) })
    const sans = [verbose.san]
    for (let ply = 0; ply < pvPlies && !continuation.isGameOver(); ply += 1) {
      const reply = searchBotMove(continuation, {}, { maxDepth: 4, maxNodes: 40_000, maxTimeMs: 40, noiseCp: 0, randomMoves: false, disableOpeningBook: true, chess960 })
      if (!reply.move) break
      sans.push(continuation.move({ from: reply.move.from, to: reply.move.to, ...(reply.move.promotion ? { promotion: reply.move.promotion } : {}) }).san)
    }
    return {
      san: verbose.san, from: verbose.from, to: verbose.to, promotion: verbose.promotion || null,
      score: whiteScore / 100,
      mate: isMate ? (whiteScore > 0 ? mateIn : -mateIn) : null,
      pv: sans.join(' '),
      depth: entry.depth,
    }
  })
  return { depth: picked.length ? Math.min(...picked.map(entry => entry.depth)) : 0, lines: result, terminal: null }
}

export function chooseLegalBotMove(game, bot, overrides = {}) {
  return searchBotMove(game, bot, overrides).move
}

export { MATE_SCORE }
