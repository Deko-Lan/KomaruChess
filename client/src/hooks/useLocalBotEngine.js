import { useRef, useCallback } from 'react'
import Chess from 'chess.js'

const THINKING_DELAY = 500 // ms before bot thinks

// Evaluate position simple heuristic for bot move selection
function simpleEval(piece) {
  const values = {
    p: 1, n: 3, b: 3, r: 5, q: 9, k: 0,
    P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0
  }
  return values[piece.type] || 0
}

// Generate legal moves for a piece
function getLegalMoves(game, color) {
  return game.moves({ color, verbose: true }) || []
}

// Make a random legal move for the bot
function makeRandomMove(game, bot) {
  const moves = getLegalMoves(game, game.turn())
  if (moves.length === 0) return null

  const randomIndex = Math.floor(Math.random() * moves.length)
  return moves[randomIndex]
}

// Evaluate bot difficulty based on level
function getBotLevel(bot) {
  if (bot.isCelebrity) return 'expert'
  if (bot.rating >= 2500) return 'expert'
  if (bot.rating >= 2000) return 'intermediate'
  if (bot.rating >= 1500) return 'novice'
  return 'beginner'
}

// Determine if bot should make a "clever" move vs random
function shouldBotBeClever(bot) {
  const level = getBotLevel(bot)
  // Beginners make more random moves, experts are more calculated
  const randomChance = {
    beginner: 0.7,
    novice: 0.5,
    intermediate: 0.3,
    expert: 0.1
  }[level] || 0.5
  return Math.random() > randomChance
}

export function useLocalBotEngine(initialFen) {
  const gameRef = useRef(null)
  const thinkingRef = useRef(false)

  // Initialize game from FEN
  if (!gameRef.current) {
    gameRef.current = new Chess(initialFen)
  }
  const game = gameRef.current

  const resetGame = useCallback((fen) => {
    gameRef.current = new Chess(fen)
    thinkingRef.current = false
  }, [])

  // Apply a player move and return new FEN
  const applyPlayerMove = useCallback((move) => {
    if (!game.move({ from: move.from, to: move.to, promotion: move.promotion })) {
      return null
    }
    return game.fen()
  }, [])

  // Make bot move after a delay
  const makeBotMoveLocal = useCallback((bot) => {
    if (thinkingRef.current) return
    thinkingRef.current = true

    const level = getBotLevel(bot)
    const delay = level === 'beginner' ? 500 : level === 'novice' ? 300 : 150

    setTimeout(() => {
      let move

      if (shouldBotBeClever(bot)) {
        // Try to make a slightly better move
        const legalMoves = getLegalMoves(game, game.turn())
        if (legalMoves.length > 0) {
          // Simple: prefer moves that capture or check
          const captureMoves = legalMoves.filter(m => {
            const captured = game.get(m.to)
            return captured && captured.color !== game.turn()
          })
          if (captureMoves.length > 0) {
            move = captureMoves[Math.floor(Math.random() * captureMoves.length)]
          } else {
            move = legalMoves[Math.floor(Math.random() * legalMoves.length)]
          }
        } else {
          move = legalMoves[Math.floor(Math.random() * legalMoves.length)]
        }
      } else {
        move = makeRandomMove(game, bot)
      }

      if (move) {
        game.move({ from: move.from, to: move.to, promotion: move.promotion })
        // Notify via event - components using this hook should listen
        // This hook just updates internal state
        thinkingRef.current = false
      } else {
        thinkingRef.current = false
      }
    }, delay)
  }, [])

  return {
    resetGame,
    applyPlayerMove,
    makeBotMoveLocal
  }
}