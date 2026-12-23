import { Chess } from 'chess.js'

const PIECE_VALUES = Object.freeze({ p: 100, n: 320, b: 330, r: 500, q: 900, k: 20_000 })
const MATE_SCORE = 100_000
const INF = 1_000_000

// Tables are indexed from each piece's home rank and mirrored for black.
const PIECE_SQUARE_TABLES = Object.freeze({
  p: [
    0, 0, 0, 0, 0, 0, 0, 0,
    5, 10, 10, -20, -20, 10, 10, 5,
    5, -5, -10, 0, 0, -10, -5, 5,
    0, 0, 0, 20, 20, 0, 0, 0,
    5, 5, 10, 25, 25, 10, 5, 5,
    10, 10, 20, 30, 30, 20, 10, 10,
    50, 50, 50, 50, 50, 50, 50, 50,
    0, 0, 0, 0, 0, 0, 0, 0,
  ],
  n: [
    -50, -40, -30, -30, -30, -30, -40, -50,
    -40, -20, 0, 5, 5, 0, -20, -40,
    -30, 5, 10, 15, 15, 10, 5, -30,
    -30, 0, 15, 20, 20, 15, 0, -30,
    -30, 5, 15, 20, 20, 15, 5, -30,
    -30, 0, 10, 15, 15, 10, 0, -30,
    -40, -20, 0, 0, 0, 0, -20, -40,
    -50, -40, -30, -30, -30, -30, -40, -50,
  ],
  b: [
    -20, -10, -10, -10, -10, -10, -10, -20,
    -10, 5, 0, 0, 0, 0, 5, -10,
    -10, 10, 10, 10, 10, 10, 10, -10,
    -10, 0, 10, 10, 10, 10, 0, -10,
    -10, 5, 5, 10, 10, 5, 5, -10,
    -10, 0, 5, 10, 10, 5, 0, -10,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -20, -10, -10, -10, -10, -10, -10, -20,
  ],
  r: [
    0, 0, 0, 5, 5, 0, 0, 0,
    5, 10, 10, 10, 10, 10, 10, 5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    0, 0, 0, 0, 0, 0, 0, 0,
  ],
  q: [
    -20, -10, -10, -5, -5, -10, -10, -20,
    -10, 0, 5, 0, 0, 0, 0, -10,
    -10, 5, 5, 5, 5, 5, 0, -10,
    -5, 0, 5, 5, 5, 5, 0, -5,
    0, 0, 5, 5, 5, 5, 0, -5,
    -10, 0, 5, 5, 5, 5, 0, -10,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -20, -10, -10, -5, -5, -10, -10, -20,
  ],
  k: [
    20, 30, 10, 0, 0, 10, 30, 20,
    20, 20, 0, 0, 0, 0, 20, 20,
    -10, -20, -20, -20, -20, -20, -20, -10,
    -20, -30, -30, -40, -40, -30, -30, -20,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
  ],
})

const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value))
const sameMove = (left, right) => left && right && left.from === right.from && left.to === right.to && (left.promotion || '') === (right.promotion || '')
const isCapture = move => !!move.captured || move.flags?.includes('e')

export function getBotSearchProfile(bot = {}) {
  const stockfishLevel = Number(bot.level)
  const requestedRating = bot.isStockfish && stockfishLevel > 0
    ? stockfishLevel * 200
    : Number(bot.rating) || 200
  const rating = clamp(requestedRating, 200, 4000)
  const strength = (rating - 200) / 3800
  return {
    rating,
    maxDepth: 2 + Math.round(strength * 6),
    maxNodes: Math.round(1_200 + (strength ** 1.7) * 240_000),
    maxTimeMs: Math.round(25 + strength * 575),
    maxQuiescenceDepth: 4 + Math.round(strength * 6),
    noiseCp: Math.round(350 * (1 - strength) ** 2),
  }
}

function moveOptions(move) {
  const options = { from: move.from, to: move.to }
  if (move.promotion) options.promotion = move.promotion
  return options
}

function evaluatePosition(game) {
  let whiteScore = 0
  const board = game.board()
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const piece = board[row][col]
      if (!piece) continue
      const sign = piece.color === 'w' ? 1 : -1
      const orientedRow = piece.color === 'w' ? 7 - row : row
      const squareIndex = orientedRow * 8 + col
      whiteScore += sign * (PIECE_VALUES[piece.type] + PIECE_SQUARE_TABLES[piece.type][squareIndex])
    }
  }
  return game.turn() === 'w' ? whiteScore : -whiteScore
}

function mvvLvaScore(move) {
  if (!isCapture(move)) return 0
  const victim = PIECE_VALUES[move.captured] || PIECE_VALUES.p
  const attacker = PIECE_VALUES[move.piece] || PIECE_VALUES.p
  return victim * 10 - attacker
}

function orderMoves(moves, preferredMove = null) {
  return [...moves].sort((left, right) => {
    if (sameMove(left, preferredMove)) return -1
    if (sameMove(right, preferredMove)) return 1
    const leftScore = mvvLvaScore(left) + (left.promotion ? PIECE_VALUES[left.promotion] + 8_000 : 0)
    const rightScore = mvvLvaScore(right) + (right.promotion ? PIECE_VALUES[right.promotion] + 8_000 : 0)
    return rightScore - leftScore
  })
}

function visitNode(context) {
  context.nodes += 1
  if (context.nodes >= context.maxNodes || ((context.nodes & 127) === 0 && Date.now() >= context.deadline)) {
    context.stopped = true
    return false
  }
  return true
}

function quiescence(game, alpha, beta, ply, qply, context) {
  if (!visitNode(context)) return evaluatePosition(game)
  const moves = game.moves({ verbose: true })
  const inCheck = game.inCheck()
  if (!moves.length) return inCheck ? -MATE_SCORE + ply : 0
  if (game.isDraw()) return 0

  const standPat = evaluatePosition(game)
  if (!inCheck) {
    if (standPat >= beta) return standPat
    alpha = Math.max(alpha, standPat)
    if (qply >= context.maxQuiescenceDepth) return alpha
  } else if (qply >= context.maxQuiescenceDepth) {
    return standPat
  }

  const forcingMoves = orderMoves(inCheck ? moves : moves.filter(move => isCapture(move) || move.promotion))
  if (!forcingMoves.length) return alpha
  for (const move of forcingMoves) {
    game.move(moveOptions(move))
    const score = -quiescence(game, -beta, -alpha, ply + 1, qply + 1, context)
    game.undo()
    if (context.stopped) return alpha
    if (score >= beta) return score
    alpha = Math.max(alpha, score)
  }
  return alpha
}

function negamax(game, depth, alpha, beta, ply, context) {
  if (depth <= 0) return quiescence(game, alpha, beta, ply, 0, context)
  if (!visitNode(context)) return evaluatePosition(game)
  const moves = game.moves({ verbose: true })
  const inCheck = game.inCheck()
  if (!moves.length) return inCheck ? -MATE_SCORE + ply : 0
  if (game.isDraw()) return 0

  let bestScore = -INF
  for (const move of orderMoves(moves)) {
    game.move(moveOptions(move))
    const score = -negamax(game, depth - 1, -beta, -alpha, ply + 1, context)
    game.undo()
    if (context.stopped) return bestScore === -INF ? evaluatePosition(game) : bestScore
    bestScore = Math.max(bestScore, score)
    alpha = Math.max(alpha, score)
    if (alpha >= beta) break
  }
  return bestScore
}

function staticRootScores(game, moves) {
  return moves.map(move => {
    game.move(moveOptions(move))
    const score = -evaluatePosition(game) + mvvLvaScore(move) * 0.1 + (move.promotion ? PIECE_VALUES[move.promotion] : 0)
    game.undo()
    return { move, score }
  }).sort((left, right) => right.score - left.score)
}

function noisyBestMove(results, noiseCp) {
  let best = null
  let bestAdjustedScore = -INF
  for (const result of results) {
    const isForcedMate = Math.abs(result.score) >= MATE_SCORE - 1_000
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
  const game = typeof gameOrFen === 'string' ? new Chess(gameOrFen) : gameOrFen
  const legalMoves = game?.moves({ verbose: true }) || []
  if (!legalMoves.length || game.isGameOver()) return { move: null, score: 0, nodes: 0, depth: 0, profile: getBotSearchProfile(bot) }

  const profile = { ...getBotSearchProfile(bot), ...overrides }
  const context = {
    maxNodes: Math.max(1, Math.floor(Number(profile.maxNodes) || 1)),
    deadline: Date.now() + Math.max(1, Number(profile.maxTimeMs) || 1),
    maxQuiescenceDepth: Math.max(1, Math.floor(Number(profile.maxQuiescenceDepth) || 1)),
    nodes: 0,
    stopped: false,
  }
  const maxDepth = clamp(Math.floor(Number(profile.maxDepth) || 1), 1, 12)
  let orderedMoves = orderMoves(legalMoves)
  let completedResults = staticRootScores(game, orderedMoves)
  let completedDepth = 0

  for (let depth = 1; depth <= maxDepth && !context.stopped; depth += 1) {
    const iterationResults = []
    let alpha = -INF
    for (const move of orderedMoves) {
      game.move(moveOptions(move))
      const score = -negamax(game, depth - 1, -INF, -alpha, 1, context)
      game.undo()
      if (context.stopped) break
      iterationResults.push({ move, score })
      alpha = Math.max(alpha, score)
    }
    if (context.stopped || iterationResults.length !== orderedMoves.length) break
    completedResults = iterationResults.sort((left, right) => right.score - left.score)
    orderedMoves = completedResults.map(result => result.move)
    completedDepth = depth
  }

  const selected = noisyBestMove(completedResults, Number(profile.noiseCp) || 0)
  return {
    move: selected?.move || legalMoves[0],
    score: selected?.score || 0,
    nodes: context.nodes,
    depth: completedDepth,
    profile,
  }
}

export function chooseLegalBotMove(game, bot, overrides = {}) {
  return searchBotMove(game, bot, overrides).move
}
