import { useCallback, useEffect, useRef } from 'react'
import { Chess } from 'chess.js'

function createGame(fen) {
  return fen && fen !== 'start' && fen !== 'startpos' ? new Chess(fen) : new Chess()
}

function getLegalMoves(game) {
  return game.moves({ verbose: true }) || []
}

function getBotLevel(bot) {
  if (bot.isStockfish) return Math.max(1, Math.min(20, Math.floor(Number(bot.level) || ((Number(bot.rating) || 200) / 200))))
  if (bot.isCelebrity || bot.rating >= 2500) return 'expert'
  if (bot.rating >= 2000) return 'intermediate'
  if (bot.rating >= 1500) return 'novice'
  return 'beginner'
}

function shouldBotBeClever(bot) {
  const level = getBotLevel(bot)
  if (typeof level === 'number') return Math.random() < 0.12 + ((level - 1) / 19) * 0.84
  const randomChance = { beginner: 0.7, novice: 0.5, intermediate: 0.3, expert: 0.1 }[level] || 0.5
  return Math.random() > randomChance
}

function chooseStockfishMove(game, level) {
  const side = game.turn()
  const values = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 }
  const scored = getLegalMoves(game).map((move) => {
    const probe = new Chess(game.fen())
    probe.move({ from: move.from, to: move.to, promotion: move.promotion })
    let score = 0
    for (const row of probe.board()) {
      for (const piece of row) if (piece) score += (piece.color === side ? 1 : -1) * values[piece.type]
    }
    if (probe.isCheckmate()) score += 100000
    else if (probe.inCheck()) score += 25
    const file = move.to.charCodeAt(0) - 97
    const rank = Number(move.to[1]) - 1
    score += Math.max(0, 6 - Math.abs(file - 3.5) - Math.abs(rank - 3.5)) * 3
    return { move, score }
  }).sort((a, b) => b.score - a.score)
  if (!scored.length) return null
  const randomShare = 0.82 - ((Math.max(1, Math.min(20, level)) - 1) / 19) * 0.8
  const candidateCount = Math.max(1, Math.ceil(scored.length * randomShare))
  return scored[Math.floor(Math.random() * candidateCount)].move
}

export function chooseLegalBotMove(game, bot) {
  const legalMoves = getLegalMoves(game)
  if (!legalMoves.length) return null
  const level = getBotLevel(bot)
  let move = bot.isStockfish ? chooseStockfishMove(game, level) : null
  if (!bot.isStockfish && shouldBotBeClever(bot)) {
    const captures = legalMoves.filter(candidate => candidate.flags.includes('c') || candidate.flags.includes('e'))
    move = captures.length ? captures[Math.floor(Math.random() * captures.length)] : legalMoves[Math.floor(Math.random() * legalMoves.length)]
  }
  if (!move || !legalMoves.some(candidate => candidate.from === move.from && candidate.to === move.to && candidate.promotion === move.promotion)) {
    move = legalMoves[Math.floor(Math.random() * legalMoves.length)]
  }
  return move
}

function applyMove(game, move) {
  const moveOptions = { from: move.from, to: move.to }
  if (move.promotion) moveOptions.promotion = move.promotion
  return game.move(moveOptions)
}

function getGameResult(game) {
  if (game.isCheckmate()) return game.turn() === 'w' ? 'b' : 'w'
  return '1/2-1/2'
}

export function useLocalBotEngine(initialFen, onMoveMade, onGameEnd) {
  const gameRef = useRef(null)
  const timeoutRef = useRef(null)
  const movePendingRef = useRef(false)

  if (!gameRef.current) gameRef.current = createGame(initialFen)

  const applyPlayerMove = useCallback((move) => {
    if (!gameRef.current || movePendingRef.current) return null
    const game = gameRef.current
    let applied
    try {
      applied = applyMove(game, move)
    } catch {
      return null
    }
    if (!applied) return null
    const fen = game.fen()
    onMoveMade?.({ from: applied.from, to: applied.to, san: applied.san, flags: applied.flags }, fen)
    return fen
  }, [onMoveMade])

  const makeBotMoveLocal = useCallback((bot) => {
    if (!gameRef.current || movePendingRef.current) return
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    const game = gameRef.current
    movePendingRef.current = true
    const delay = 400 + Math.random() * 500

    timeoutRef.current = setTimeout(() => {
      timeoutRef.current = null
      if (gameRef.current !== game) {
        movePendingRef.current = false
        return
      }
      if (game.isGameOver()) {
        movePendingRef.current = false
        onGameEnd?.({ result: getGameResult(game) })
        return
      }

      const legalMoves = getLegalMoves(game)
      if (!legalMoves.length) {
        movePendingRef.current = false
        onGameEnd?.({ result: getGameResult(game) })
        return
      }

      const move = chooseLegalBotMove(game, bot)
      let applied
      try {
        applied = applyMove(game, move)
      } catch {
        applied = null
      }
      if (!applied) {
        const fallback = legalMoves[Math.floor(Math.random() * legalMoves.length)]
        applied = applyMove(game, fallback)
      }
      if (!applied) {
        movePendingRef.current = false
        onGameEnd?.({ result: getGameResult(game) })
        return
      }
      movePendingRef.current = false
      const fen = game.fen()
      onMoveMade?.({ from: applied.from, to: applied.to, san: applied.san, flags: applied.flags }, fen)
      if (game.isGameOver()) onGameEnd?.({ result: getGameResult(game) })
    }, delay)
  }, [onMoveMade, onGameEnd])

  const resetGame = useCallback((fen) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    timeoutRef.current = null
    movePendingRef.current = false
    gameRef.current = createGame(fen)
    onMoveMade?.(null, gameRef.current.fen())
  }, [onMoveMade])

  useEffect(() => () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
  }, [])

  return { game: gameRef.current, applyPlayerMove, makeBotMoveLocal, resetGame }
}
