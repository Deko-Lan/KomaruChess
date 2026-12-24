import { useCallback, useEffect, useRef } from 'react'
import { analyzePositionLines, searchBotMove } from '../utils/botSearch.js'
import { createChessGame } from '../utils/chessVariant.js'

// Engine access for the Analysis page. Analysis runs in a Web Worker; a newer request replaces the running one
// (the worker is restarted), so fast clicking through moves never queues stale searches.
export function useAnalysisEngine() {
  const analysisWorkerRef = useRef(null)
  const replyWorkerRef = useRef(null)
  const sequenceRef = useRef(0)

  const stopAnalysis = useCallback(() => {
    sequenceRef.current += 1
    analysisWorkerRef.current?.terminate()
    analysisWorkerRef.current = null
  }, [])

  useEffect(() => () => {
    analysisWorkerRef.current?.terminate()
    replyWorkerRef.current?.terminate()
    analysisWorkerRef.current = null
    replyWorkerRef.current = null
  }, [])

  // onUpdate({ phase: 'quick' | 'final', depth, lines, terminal }) ; returns a cancel function.
  const analyze = useCallback((fen, { lines = 3, depth = 10, chess960 = false } = {}, onUpdate) => {
    stopAnalysis()
    const requestId = sequenceRef.current
    if (typeof Worker === 'undefined') {
      const timer = setTimeout(() => {
        try { onUpdate({ phase: 'final', ...analyzePositionLines(fen, { lines, depth: 5, maxTimeMs: 600, pvPlies: 4, chess960 }) }) } catch { onUpdate({ phase: 'final', depth: 0, lines: [], terminal: null }) }
      }, 0)
      return () => clearTimeout(timer)
    }
    const worker = new Worker(new URL('../workers/localBotWorker.js', import.meta.url), { type: 'module' })
    analysisWorkerRef.current = worker
    worker.addEventListener('message', event => {
      const data = event.data || {}
      if (data.requestId !== requestId || sequenceRef.current !== requestId) return
      if (data.error) { onUpdate({ phase: 'final', depth: 0, lines: [], terminal: null, error: data.error }); return }
      onUpdate({ phase: data.phase, ...data.analysis })
    })
    worker.addEventListener('error', () => { if (sequenceRef.current === requestId) onUpdate({ phase: 'final', depth: 0, lines: [], terminal: null, error: 'worker' }) })
    worker.postMessage({ type: 'analyze', requestId, fen, lines, depth, chess960 })
    return () => { if (sequenceRef.current === requestId) stopAnalysis() }
  }, [stopAnalysis])

  // The engine's reply for "play against the engine" mode; resolves to { from, to, promotion } or null.
  const findReply = useCallback((fen, { chess960 = false, rating = 2200 } = {}) => new Promise(resolve => {
    const fallback = () => {
      try {
        const { move } = searchBotMove(createChessGame(fen, { chess960 }), { rating }, { maxDepth: 4, maxNodes: 60_000, maxTimeMs: 120, noiseCp: 0, randomMoves: false, chess960 })
        resolve(move ? { from: move.from, to: move.to, promotion: move.promotion } : null)
      } catch { resolve(null) }
    }
    if (typeof Worker === 'undefined') { fallback(); return }
    if (!replyWorkerRef.current) replyWorkerRef.current = new Worker(new URL('../workers/localBotWorker.js', import.meta.url), { type: 'module' })
    const worker = replyWorkerRef.current
    const requestId = `reply-${Date.now()}-${Math.random()}`
    const timer = setTimeout(() => { worker.removeEventListener('message', listener); fallback() }, 5000)
    function listener(event) {
      const data = event.data || {}
      if (data.requestId !== requestId) return
      clearTimeout(timer)
      worker.removeEventListener('message', listener)
      resolve(data.error || !data.move ? null : { from: data.move.from, to: data.move.to, promotion: data.move.promotion })
    }
    worker.addEventListener('message', listener)
    worker.postMessage({ requestId, type: 'search', fen, history: [], chess960, bot: { rating }, })
  }), [])

  return { analyze, stopAnalysis, findReply }
}
