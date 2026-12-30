import { useCallback, useEffect, useRef } from 'react'
import { createChessGame } from '../utils/chessVariant.js'
import { searchBotMove } from '../utils/botSearch.js'
import { computeMoveReport } from '../utils/moveReport.js'

export { chooseLegalBotMove } from '../utils/botSearch.js'

function createGame(fen, chess960) {
  return fen && fen !== 'start' && fen !== 'startpos'
    ? createChessGame(fen, { chess960 })
    : createChessGame(undefined, { chess960 })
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
  if (game.isCheckmate()) return { result: game.turn() === 'w' ? 'b' : 'w', reason: 'checkmate' }
  if (game.isStalemate()) return { result: '1/2-1/2', reason: 'stalemate' }
  if (game.isThreefoldRepetition()) return { result: '1/2-1/2', reason: 'repetition' }
  if (game.isDraw()) return { result: '1/2-1/2', reason: 'draw' }
  return { result: '1/2-1/2', reason: 'draw' }
}

function sameMove(left, right) {
  return left && right && left.from === right.from && left.to === right.to && (left.promotion || '') === (right.promotion || '')
}

function commitBotMove(request, searchPayload, refs) {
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
    refs.onGameEndRef.current?.(getGameResult(game))
    return
  }

  const legalMoves = getLegalMoves(game)
  if (!legalMoves.length) {
    refs.pendingRequestRef.current = null
    refs.movePendingRef.current = false
    refs.onGameEndRef.current?.(getGameResult(game))
    return
  }

  let result = searchPayload?.move !== undefined ? searchPayload : null
  let proposedMove = result?.move || searchPayload
  let move = legalMoves.find(candidate => sameMove(candidate, proposedMove))
  if (!move) {
    result = searchBotMove(game, request.bot, { maxDepth: 3, maxNodes: 30_000, maxTimeMs: 60, noiseCp: 0, randomMoves: false, chess960: request.chess960 })
    proposedMove = result.move
    move = legalMoves.find(candidate => sameMove(candidate, proposedMove)) || legalMoves[0]
  }

  const beforeFen = game.fen()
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
    refs.onGameEndRef.current?.(getGameResult(game))
    return
  }

  const fen = game.fen()
  refs.onMoveMadeRef.current?.({ ...applied }, fen, result, beforeFen)
  if (game.isGameOver()) refs.onGameEndRef.current?.(getGameResult(game))
}

export function useLocalBotEngine(initialFen, onMoveMade, onGameEnd, { chess960 = false } = {}) {
  const gameRef = useRef(null)
  const startFenRef = useRef(initialFen)
  const timeoutRef = useRef(null)
  const workerWatchdogRef = useRef(null)
  const movePendingRef = useRef(false)
  const generationRef = useRef(0)
  const requestSequenceRef = useRef(0)
  const pendingRequestRef = useRef(null)
  const workerRef = useRef(null)
  const reportWorkerRef = useRef(null)
  const reportPendingRef = useRef(new Map())
  const reportSequenceRef = useRef(0)
  const onMoveMadeRef = useRef(onMoveMade)
  const onGameEndRef = useRef(onGameEnd)
  onMoveMadeRef.current = onMoveMade
  onGameEndRef.current = onGameEnd

  if (!gameRef.current) gameRef.current = createGame(initialFen, chess960)

  useEffect(() => {
    if (typeof Worker === 'undefined') return undefined
    let worker
    try {
      worker = new Worker(new URL('../workers/localBotWorker.js', import.meta.url), { type: 'module' })
    } catch {
      return undefined
    }
    workerRef.current = worker
    let reportWorker = null
    try {
      reportWorker = new Worker(new URL('../workers/localBotWorker.js', import.meta.url), { type: 'module' })
    } catch {
      reportWorker = null
    }
    reportWorkerRef.current = reportWorker
    const pendingReports = reportPendingRef.current
    const settleReports = (value) => {
      for (const entry of pendingReports.values()) {
        clearTimeout(entry.timer)
        entry.resolve(value)
      }
      pendingReports.clear()
    }
    reportWorker?.addEventListener('message', event => {
      const data = event.data || {}
      const entry = pendingReports.get(data.requestId)
      if (!entry) return
      pendingReports.delete(data.requestId)
      clearTimeout(entry.timer)
      entry.resolve(data.error ? null : data.report || null)
    })
    reportWorker?.addEventListener('error', () => {
      if (reportWorkerRef.current === reportWorker) reportWorkerRef.current = null
      settleReports(null)
    })
    const refs = { gameRef, movePendingRef, pendingRequestRef, generationRef, workerWatchdogRef, onMoveMadeRef, onGameEndRef }

    worker.addEventListener('message', event => {
      const data = event.data || {}
      const request = pendingRequestRef.current
      if (!request || request.requestId !== data.requestId || request.generation !== generationRef.current) return
      commitBotMove(request, data.error ? null : data, refs)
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
      reportWorker?.terminate()
      settleReports(null)
      if (reportWorkerRef.current === reportWorker) reportWorkerRef.current = null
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
    const beforeFen = game.fen()
    let applied
    try {
      applied = applyMove(game, move)
    } catch {
      return null
    }
    if (!applied) return null
    const fen = game.fen()
    onMoveMadeRef.current?.({ ...applied }, fen, null, beforeFen)
    return fen
  }, [])

  const makeBotMoveLocal = useCallback((bot, timeControl = null) => {
    if (!gameRef.current || movePendingRef.current) return
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    const game = gameRef.current
    const generation = generationRef.current
    movePendingRef.current = true
    const controlId = String(timeControl?.id || timeControl?.category || '').toLowerCase()
    const isFast = controlId.startsWith('bullet') || controlId.startsWith('blitz') || controlId === 'bullet' || controlId === 'blitz'
    // Bullet/blitz bots think 550-1200 ms, rapid/classical/untimed 1500-3000 ms.
    const delay = isFast ? 550 + Math.random() * 650 : 1500 + Math.random() * 1500

    timeoutRef.current = setTimeout(() => {
      timeoutRef.current = null
      if (gameRef.current !== game || generation !== generationRef.current) {
        movePendingRef.current = false
        return
      }
      if (game.isGameOver() || !getLegalMoves(game).length) {
        movePendingRef.current = false
        onGameEndRef.current?.(getGameResult(game))
        return
      }

      const request = {
        requestId: ++requestSequenceRef.current,
        generation,
        game,
        fen: game.fen(),
        startFen: startFenRef.current,
        history: game.history({ verbose: true }).map(({ from, to, promotion }) => ({ from, to, ...(promotion ? { promotion } : {}) })),
        chess960,
        bot,
      }
      pendingRequestRef.current = request
      const commitRefs = { gameRef, movePendingRef, pendingRequestRef, generationRef, workerWatchdogRef, onMoveMadeRef, onGameEndRef }
      const worker = workerRef.current
      if (worker) {
        try {
          worker.postMessage({ requestId: request.requestId, fen: request.fen, startFen: request.startFen, history: request.history, chess960: request.chess960, bot })
          workerWatchdogRef.current = setTimeout(() => {
            if (pendingRequestRef.current?.requestId !== request.requestId) return
            worker.terminate()
            if (workerRef.current === worker) workerRef.current = null
            commitBotMove(request, null, commitRefs)
          }, 4_000)
          return
        } catch {
          worker.terminate()
          if (workerRef.current === worker) workerRef.current = null
        }
      }

      // Older browsers get a small, bounded fallback search on the main thread.
      setTimeout(() => {
        if (pendingRequestRef.current?.requestId !== request.requestId) return
        const result = searchBotMove(game, bot, { maxDepth: 3, maxNodes: 30_000, maxTimeMs: 60, noiseCp: 0, randomMoves: false, chess960 })
        commitBotMove(request, result, commitRefs)
      }, 0)
    }, delay)
  }, [chess960])

  // Move-quality verdict and commentary for one played move; resolves to null when it cannot be computed.
  const evaluateMove = useCallback((payload) => new Promise(resolve => {
    const fallback = () => {
      setTimeout(() => {
        try { resolve(computeMoveReport({ ...payload, chess960 })) } catch { resolve(null) }
      }, 0)
    }
    const worker = reportWorkerRef.current
    if (!worker) { fallback(); return }
    const requestId = ++reportSequenceRef.current
    const timer = setTimeout(() => {
      if (reportPendingRef.current.delete(requestId)) fallback()
    }, 6_000)
    reportPendingRef.current.set(requestId, { resolve, timer })
    try {
      worker.postMessage({ type: 'report', requestId, chess960, ...payload })
    } catch {
      reportPendingRef.current.delete(requestId)
      clearTimeout(timer)
      fallback()
    }
  }), [chess960])

  const cancelBotMove = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    if (workerWatchdogRef.current) clearTimeout(workerWatchdogRef.current)
    timeoutRef.current = null
    workerWatchdogRef.current = null
    pendingRequestRef.current = null
    movePendingRef.current = false
    generationRef.current += 1
  }, [])

  const resetGame = useCallback((fen, history = []) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    if (workerWatchdogRef.current) clearTimeout(workerWatchdogRef.current)
    timeoutRef.current = null
    workerWatchdogRef.current = null
    generationRef.current += 1
    pendingRequestRef.current = null
    movePendingRef.current = false
    startFenRef.current = fen || 'start'
    gameRef.current = createGame(startFenRef.current, chess960)
    for (const move of history) gameRef.current.move(move)
    onMoveMadeRef.current?.(null, gameRef.current.fen(), null)
  }, [chess960])

  return { game: gameRef.current, applyPlayerMove, makeBotMoveLocal, resetGame, cancelBotMove, evaluateMove }
}
