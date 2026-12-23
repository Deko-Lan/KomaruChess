import { useCallback, useEffect, useRef } from 'react'
import { Chess } from 'chess.js'
import { chooseLegalBotMove } from '../utils/botSearch.js'

export { chooseLegalBotMove } from '../utils/botSearch.js'

function createGame(fen) {
  return fen && fen !== 'start' && fen !== 'startpos' ? new Chess(fen) : new Chess()
}

function getLegalMoves(game) {
  return game.moves({ verbose: true }) || []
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

function sameMove(left, right) {
  return left && right && left.from === right.from && left.to === right.to && (left.promotion || '') === (right.promotion || '')
}

function commitBotMove(request, proposedMove, refs) {
  const pending = refs.pendingRequestRef.current
  if (!pending || pending.requestId !== request.requestId || pending.generation !== refs.generationRef.current) return
  if (refs.workerWatchdogRef.current) clearTimeout(refs.workerWatchdogRef.current)
  refs.workerWatchdogRef.current = null

  const game = refs.gameRef.current
  if (game !== request.game || game.fen() !== request.fen) {
    refs.pendingRequestRef.current = null
    refs.movePendingRef.current = false
    return
  }
  if (game.isGameOver()) {
    refs.pendingRequestRef.current = null
    refs.movePendingRef.current = false
    refs.onGameEndRef.current?.({ result: getGameResult(game) })
    return
  }

  const legalMoves = getLegalMoves(game)
  if (!legalMoves.length) {
    refs.pendingRequestRef.current = null
    refs.movePendingRef.current = false
    refs.onGameEndRef.current?.({ result: getGameResult(game) })
    return
  }

  let move = legalMoves.find(candidate => sameMove(candidate, proposedMove))
  if (!move) {
    move = chooseLegalBotMove(game, request.bot, { maxDepth: 1, maxNodes: 800, maxTimeMs: 12 })
    move = legalMoves.find(candidate => sameMove(candidate, move)) || legalMoves[0]
  }

  let applied = null
  try {
    applied = applyMove(game, move)
  } catch {}
  if (!applied) {
    try { applied = applyMove(game, legalMoves[0]) } catch {}
  }

  refs.pendingRequestRef.current = null
  refs.movePendingRef.current = false
  if (!applied) {
    refs.onGameEndRef.current?.({ result: getGameResult(game) })
    return
  }

  const fen = game.fen()
  refs.onMoveMadeRef.current?.({ from: applied.from, to: applied.to, san: applied.san, flags: applied.flags }, fen)
  if (game.isGameOver()) refs.onGameEndRef.current?.({ result: getGameResult(game) })
}

export function useLocalBotEngine(initialFen, onMoveMade, onGameEnd) {
  const gameRef = useRef(null)
  const timeoutRef = useRef(null)
  const workerWatchdogRef = useRef(null)
  const movePendingRef = useRef(false)
  const generationRef = useRef(0)
  const requestSequenceRef = useRef(0)
  const pendingRequestRef = useRef(null)
  const workerRef = useRef(null)
  const onMoveMadeRef = useRef(onMoveMade)
  const onGameEndRef = useRef(onGameEnd)
  onMoveMadeRef.current = onMoveMade
  onGameEndRef.current = onGameEnd

  if (!gameRef.current) gameRef.current = createGame(initialFen)

  useEffect(() => {
    if (typeof Worker === 'undefined') return undefined
    let worker
    try {
      worker = new Worker(new URL('../workers/localBotWorker.js', import.meta.url), { type: 'module' })
    } catch {
      return undefined
    }
    workerRef.current = worker
    const refs = { gameRef, movePendingRef, pendingRequestRef, generationRef, workerWatchdogRef, onMoveMadeRef, onGameEndRef }

    worker.addEventListener('message', event => {
      const data = event.data || {}
      const request = pendingRequestRef.current
      if (!request || request.requestId !== data.requestId || request.generation !== generationRef.current) return
      commitBotMove(request, data.error ? null : data.move, refs)
    })
    worker.addEventListener('error', () => {
      const request = pendingRequestRef.current
      if (workerRef.current === worker) {
        worker.terminate()
        workerRef.current = null
      }
      if (request && request.generation === generationRef.current) commitBotMove(request, null, refs)
    })

    return () => {
      worker.terminate()
      if (workerRef.current === worker) workerRef.current = null
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
      if (workerWatchdogRef.current) clearTimeout(workerWatchdogRef.current)
      timeoutRef.current = null
      workerWatchdogRef.current = null
      pendingRequestRef.current = null
      movePendingRef.current = false
      generationRef.current += 1
    }
  }, [])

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
    onMoveMadeRef.current?.({ from: applied.from, to: applied.to, san: applied.san, flags: applied.flags }, fen)
    return fen
  }, [])

  const makeBotMoveLocal = useCallback((bot) => {
    if (!gameRef.current || movePendingRef.current) return
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    const game = gameRef.current
    const generation = generationRef.current
    movePendingRef.current = true
    const delay = 250 + Math.random() * 250

    timeoutRef.current = setTimeout(() => {
      timeoutRef.current = null
      if (gameRef.current !== game || generation !== generationRef.current) {
        movePendingRef.current = false
        return
      }
      if (game.isGameOver() || !getLegalMoves(game).length) {
        movePendingRef.current = false
        onGameEndRef.current?.({ result: getGameResult(game) })
        return
      }

      const request = {
        requestId: ++requestSequenceRef.current,
        generation,
        game,
        fen: game.fen(),
        bot,
      }
      pendingRequestRef.current = request
      const commitRefs = { gameRef, movePendingRef, pendingRequestRef, generationRef, workerWatchdogRef, onMoveMadeRef, onGameEndRef }
      const worker = workerRef.current
      if (worker) {
        try {
          worker.postMessage({ requestId: request.requestId, fen: request.fen, bot })
          workerWatchdogRef.current = setTimeout(() => {
            if (pendingRequestRef.current?.requestId !== request.requestId) return
            worker.terminate()
            if (workerRef.current === worker) workerRef.current = null
            commitBotMove(request, null, commitRefs)
          }, 1_500)
          return
        } catch {
          worker.terminate()
          if (workerRef.current === worker) workerRef.current = null
        }
      }

      // Older browsers get a small, bounded fallback search on the main thread.
      setTimeout(() => {
        if (pendingRequestRef.current?.requestId !== request.requestId) return
        const move = chooseLegalBotMove(game, bot, { maxDepth: 1, maxNodes: 800, maxTimeMs: 12 })
        commitBotMove(request, move, commitRefs)
      }, 0)
    }, delay)
  }, [])

  const cancelBotMove = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    if (workerWatchdogRef.current) clearTimeout(workerWatchdogRef.current)
    timeoutRef.current = null
    workerWatchdogRef.current = null
    pendingRequestRef.current = null
    movePendingRef.current = false
    generationRef.current += 1
  }, [])

  const resetGame = useCallback((fen) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    if (workerWatchdogRef.current) clearTimeout(workerWatchdogRef.current)
    timeoutRef.current = null
    workerWatchdogRef.current = null
    generationRef.current += 1
    pendingRequestRef.current = null
    movePendingRef.current = false
    gameRef.current = createGame(fen)
    onMoveMadeRef.current?.(null, gameRef.current.fen())
  }, [])

  return { game: gameRef.current, applyPlayerMove, makeBotMoveLocal, resetGame, cancelBotMove }
}
