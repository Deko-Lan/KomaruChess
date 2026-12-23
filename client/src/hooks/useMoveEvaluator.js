import { useCallback, useEffect, useRef } from 'react'
import { computeMoveReport } from '../utils/moveReport.js'

// Lazily starts a worker that judges single moves (quality, loss, Russian comment); falls back to the main thread.
export function useMoveEvaluator() {
  const workerRef = useRef(null)
  const pendingRef = useRef(new Map())
  const sequenceRef = useRef(0)

  useEffect(() => () => {
    workerRef.current?.terminate()
    workerRef.current = null
    pendingRef.current.forEach(entry => { clearTimeout(entry.timer); entry.resolve(null) })
    pendingRef.current.clear()
  }, [])

  return useCallback(payload => new Promise(resolve => {
    if (!workerRef.current && typeof Worker !== 'undefined') {
      try {
        const worker = new Worker(new URL('../workers/localBotWorker.js', import.meta.url), { type: 'module' })
        worker.addEventListener('message', event => {
          const data = event.data || {}
          const entry = pendingRef.current.get(data.requestId)
          if (!entry) return
          pendingRef.current.delete(data.requestId)
          clearTimeout(entry.timer)
          entry.resolve(data.error ? null : data.report || null)
        })
        worker.addEventListener('error', () => { workerRef.current = null })
        workerRef.current = worker
      } catch {
        workerRef.current = null
      }
    }
    const fallback = () => { try { resolve(computeMoveReport(payload)) } catch { resolve(null) } }
    const worker = workerRef.current
    if (!worker) { fallback(); return }
    const requestId = ++sequenceRef.current
    const timer = setTimeout(() => { if (pendingRef.current.delete(requestId)) fallback() }, 6000)
    pendingRef.current.set(requestId, { resolve, timer })
    try {
      worker.postMessage({ type: 'report', requestId, ...payload })
    } catch {
      pendingRef.current.delete(requestId)
      clearTimeout(timer)
      fallback()
    }
  }), [])
}
