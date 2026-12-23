import { useEffect, useRef, useState } from 'react'
import { analyzeGameMoves, summarizeMoveQuality } from '../utils/gameStats.js'

const EMPTY = { stats: null, progress: 0, total: 0, entries: [] }

// Judges every move of a finished game (once `active` turns true) and summarises quality counts and accuracy.
export function useGameStats({ active, startFen = null, sanMoves = [], evaluate, resetKey = '' }) {
  const [state, setState] = useState(EMPTY)
  const evaluateRef = useRef(evaluate)
  evaluateRef.current = evaluate
  const movesRef = useRef(sanMoves)
  movesRef.current = sanMoves

  useEffect(() => {
    const moves = movesRef.current
    if (!active || !moves.length) { setState(EMPTY); return undefined }
    let cancelled = false
    setState({ ...EMPTY, total: moves.length })
    analyzeGameMoves({
      startFen,
      sanMoves: moves,
      evaluateMove: payload => evaluateRef.current(payload),
      isCancelled: () => cancelled,
      onProgress: (done, total) => { if (!cancelled) setState(previous => ({ ...previous, progress: done, total })) },
    }).then(entries => {
      if (!cancelled) setState({ stats: summarizeMoveQuality(entries), progress: entries.length, total: entries.length, entries })
    })
    return () => { cancelled = true }
  }, [active, resetKey, startFen])

  return state
}
