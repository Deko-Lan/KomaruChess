import { createChessGame } from '../utils/chessVariant.js'
import { replayChessHistory } from '../utils/chessHistory.js'
import { searchBotMove, analyzePositionLines } from '../utils/botSearch.js'
import { computeMoveReport } from '../utils/moveReport.js'

self.addEventListener('message', (event) => {
  const { requestId, type = 'search', fen, startFen, history = [], chess960 = false, bot } = event.data || {}
  try {
    if (type === 'report') {
      // Move-quality verdict + commentary for one move (kept off the UI thread).
      const { beforeFen, san, from, to, promotion } = event.data
      self.postMessage({ requestId, type, report: computeMoveReport({ beforeFen, san, from, to, promotion, bot, chess960 }) })
      return
    }
    if (type === 'analyze') {
      // Two phases so the page shows something fast: 4 plies first, then the 6-ply pass with quiescence.
      const { lines = 3, depth = 6 } = event.data
      const finalDepth = Math.max(4, Math.min(6, Number(depth) || 6))
      self.postMessage({ requestId, type, phase: 'quick', analysis: analyzePositionLines(fen, { lines, depth: 4, maxTimeMs: 250, pvPlies: 3, chess960 }) })
      self.postMessage({ requestId, type, phase: 'final', analysis: analyzePositionLines(fen, { lines, depth: finalDepth, maxTimeMs: 1400, pvPlies: 6, chess960 }) })
      return
    }
    const normalizedStartFen = startFen && !['start', 'startpos'].includes(startFen) ? startFen : undefined
    const game = replayChessHistory(normalizedStartFen || fen, history, { chess960 })
    const searchGame = game.fen() === fen ? game : createChessGame(fen, { chess960 })
    const result = searchBotMove(searchGame, bot, { chess960 })
    self.postMessage({ requestId, type, ...result })
  } catch (error) {
    self.postMessage({ requestId, type, error: error instanceof Error ? error.message : String(error) })
  }
})
