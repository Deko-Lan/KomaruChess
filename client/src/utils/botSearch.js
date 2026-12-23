import { createChessGame } from './chessVariant.js'

const PIECE_VALUES = Object.freeze({ p: 100, n: 320, b: 330, r: 500, q: 900, k: 20_000 })
const MATE_SCORE = 100_000
const INF = 1_000_000
const STANDARD_START_FEN = createChessGame().fen()
const OPENING_BOOK = Object.freeze({
  '': ['e4', 'd4', 'Nf3'],
  'e4': ['e5', 'c5', 'e6'],
  'd4': ['d5', 'Nf6', 'e6'],
  'Nf3': ['d5', 'Nf6'],
  'c4': ['e5', 'Nf6'],
  'e4 e5': ['Nf3', 'Nc3'],
  'e4 c5': ['Nf3', 'd4'],
  'e4 e6': ['d4', 'Nf3'],
  'd4 d5': ['c4', 'Nf3'],
  'd4 Nf6': ['c4', 'Nf3'],
  'Nf3 d5': ['d4', 'c4'],
})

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
    maxDepth: 2 + Math.round(strength * 8),
    maxNodes: Math.round(1_600 + (strength ** 1.7) * 320_000),
    maxTimeMs: Math.round(30 + strength * 620),
    maxQuiescenceDepth: 4 + Math.round(strength * 8),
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

function staticRootScores(game, moves) {
  return moves.map(move => {
    game.move(moveOptions(move))
    const score = -evaluatePosition(game) + mvvLvaScore(move) * 0.1 + (move.promotion ? PIECE_VALUES[move.promotion] : 0) + getTacticalMoveBonus(game, move.color)
    game.undo()
    return { move, score }
  }).sort((left, right) => right.score - left.score)
}

function getOpeningBookMove(game, legalMoves) {
  if (typeof game.chess960 === 'function' && game.chess960()) return null
  const history = game.history()
  const startFen = game.__komaruStartFen
  if (startFen ? startFen !== STANDARD_START_FEN : history.length > 0 || game.fen() !== STANDARD_START_FEN) return null
  const choices = OPENING_BOOK[history.slice(0, 6).join(' ')]
  if (!choices) return null
  for (const san of choices) {
    const move = legalMoves.find(candidate => candidate.san === san)
    if (move) return move
  }
  return null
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
  const game = typeof gameOrFen === 'string'
    ? createChessGame(gameOrFen, { chess960: !!overrides.chess960 })
    : gameOrFen
  const profile = { ...getBotSearchProfile(bot), ...overrides }
  const legalMoves = game?.moves({ verbose: true }) || []
  if (!legalMoves.length || game.isGameOver()) return { move: null, score: 0, nodes: 0, depth: 0, profile }

  const openingMove = overrides.disableOpeningBook ? null : getOpeningBookMove(game, legalMoves)
  if (openingMove) return { move: openingMove, score: 0, nodes: 0, depth: 0, profile, opening: true }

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

const MOVE_QUALITY_SEARCH = Object.freeze({
  maxDepth: 2,
  maxNodes: 3_000,
  maxTimeMs: 1_000,
  maxQuiescenceDepth: 4,
  noiseCp: 0,
  disableOpeningBook: true,
})

function getScoreForColor(game, color, bot, overrides) {
  if (!game || !color) return Number.NaN
  if (game.isCheckmate()) return game.turn() === color ? -MATE_SCORE / 100 : MATE_SCORE / 100
  if (game.isDraw() || game.isStalemate()) return 0
  const result = searchBotMove(game, bot, { ...MOVE_QUALITY_SEARCH, ...overrides })
  if (!Number.isFinite(result.score)) return Number.NaN
  return (game.turn() === color ? result.score : -result.score) / 100
}

function isMaterialSacrifice(move, afterGame) {
  if (!move || move.captured || !afterGame) return false
  const offeredPiece = afterGame.get(move.to)
  if (!offeredPiece || offeredPiece.color !== move.color || offeredPiece.type === 'k') return false
  return afterGame.moves({ verbose: true }).some(reply => reply.to === move.to && reply.captured === offeredPiece.type)
}

export function evaluateMoveQuality(beforeGame, afterGame, move, bot = {}, overrides = {}) {
  if (!beforeGame || !afterGame || !move) {
    return {
      moverColor: move?.color || null,
      beforeScore: Number.NaN,
      afterScore: Number.NaN,
      loss: Number.NaN,
      isTacticalImprovement: false,
      isMaterialSacrifice: false,
      retainsAdvantage: false,
    }
  }

  const moverColor = move.color || beforeGame.turn()
  const beforeScore = getScoreForColor(beforeGame, moverColor, bot, overrides)
  const afterScore = getScoreForColor(afterGame, moverColor, bot, overrides)
  const loss = beforeScore - afterScore
  const tacticalGain = getTacticalMoveBonus(afterGame, moverColor) - getTacticalMoveBonus(beforeGame, moverColor)
  const sacrifice = isMaterialSacrifice(move, afterGame)
  const hasTacticalFeature = !!(move.captured || move.promotion || afterGame.inCheck() || tacticalGain > 0 || sacrifice)
  const isTacticalImprovement = hasTacticalFeature && Number.isFinite(loss) && loss <= 0.12

  return {
    moverColor,
    beforeScore,
    afterScore,
    loss,
    isTacticalImprovement,
    isMaterialSacrifice: sacrifice,
    retainsAdvantage: Number.isFinite(afterScore) && afterScore > 0,
  }
}

export function classifyMoveQuality(loss, details = {}) {
  if (!Number.isFinite(loss)) return 'good'
  if (loss >= 2.5) return 'blunder'
  if (loss >= 1) return 'mistake'
  if (loss >= 0.4) return 'inaccuracy'
  if (loss <= 0.12 && details.isTacticalImprovement) {
    if (details.isMaterialSacrifice && details.retainsAdvantage) return 'brilliant'
    return 'best'
  }
  if (loss <= 0.25) return 'excellent'
  return 'good'
}

export function chooseLegalBotMove(game, bot, overrides = {}) {
  return searchBotMove(game, bot, overrides).move
}
