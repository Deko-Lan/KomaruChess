import { useRef, useCallback } from 'react'
import { Chess } from 'chess.js'

// Create a Chess instance from a FEN string (or null for default start position)
function createGame(fen) {
  if (fen && fen !== 'start' && fen !== 'startpos') {
    return new Chess(fen)
  }
  return new Chess()
}

// Generate legal moves for the side to move
function getLegalMoves(game) {
  return game.moves({ verbose: true }) || []
}

// Determine bot difficulty from bot data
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
    for (const row of probe.board()) for (const piece of row) if (piece) score += (piece.color === side ? 1 : -1) * values[piece.type]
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

export function useLocalBotEngine(initialFen, onMoveMade, onGameEnd) {
  const gameRef = useRef(null)

  // Initialize game from FEN (on first render only)
  if (!gameRef.current) {
    gameRef.current = createGame(initialFen)
  }
  const game = gameRef.current

  // Apply a player move and return new FEN
  const applyPlayerMove = useCallback((move) => {
    if (!gameRef.current) return null
    const g = gameRef.current
    if (!g.move({ from: move.from, to: move.to, promotion: move.promotion })) {
      return null
    }
    const fen = g.fen()
    if (onMoveMade) {
      onMoveMade({ from: move.from, to: move.to }, fen)
    }
    return fen
  }, [onMoveMade])

  // Make bot move after a delay
  const makeBotMoveLocal = useCallback((bot) => {
    if (!gameRef.current) return
    const g = gameRef.current

    const level = getBotLevel(bot)
    const delay = typeof level === 'number'
      ? Math.max(60, 420 - level * 16)
      : level === 'beginner' ? 500 : level === 'novice' ? 300 : 150

    setTimeout(() => {
      // Check game over before choosing a move
      if (g.isCheckmate() || g.isDraw() || g.isStalemate()) {
        if (onGameEnd) {
          let result = '1/2-1/2'
          if (g.isCheckmate()) {
            result = g.turn() === 'w' ? 'b' : 'w'
          }
          onGameEnd({ result })
        }
        return
      }

      // Choose a move for the bot (side to move is the bot's)
      let move = null

      if (bot.isStockfish) {
        move = chooseStockfishMove(g, level)
      } else if (shouldBotBeClever(bot)) {
        const legalMoves = getLegalMoves(g)
        if (legalMoves.length > 0) {
          const captureMoves = legalMoves.filter(m => {
            const captured = g.get(m.to)
            return captured && captured.color !== g.turn()
          })
          if (captureMoves.length > 0) move = captureMoves[Math.floor(Math.random() * captureMoves.length)]
          else move = legalMoves[Math.floor(Math.random() * legalMoves.length)]
        }
      } else {
        const legalMoves = getLegalMoves(g)
        if (legalMoves.length > 0) {
          move = legalMoves[Math.floor(Math.random() * legalMoves.length)]
        }
      }

      if (!move) return

      g.move({ from: move.from, to: move.to, promotion: move.promotion })
      const fen = g.fen()

      // Notify with the new position after the bot's move
      if (onMoveMade) {
        onMoveMade({ from: move.from, to: move.to }, fen)
      }

      // Check for game end
      if (g.isCheckmate() || g.isDraw() || g.isStalemate()) {
        if (onGameEnd) {
          let result = '1/2-1/2'
          if (g.isCheckmate()) {
            result = g.turn() === 'w' ? 'b' : 'w'
          }
          onGameEnd({ result })
        }
      }
    }, delay)
  }, [onMoveMade, onGameEnd])

  // Reset the game with a new FEN
  const resetGame = useCallback((fen) => {
    gameRef.current = createGame(fen)
    if (onMoveMade) {
      // Notify with the reset position
      const fenToEmit = gameRef.current.fen()
      onMoveMade(null, fenToEmit)
    }
  }, [onMoveMade])

  return {
    game,
    applyPlayerMove,
    makeBotMoveLocal,
    resetGame
  }
}