import { createChessGame } from './chessVariant.js'
import { classifyMoveQuality, evaluateMoveQuality } from './botSearch.js'
import { buildMoveCommentary } from './moveCommentary.js'

// Evaluates one played move and writes its Russian commentary. Runs in the worker (or, as a fallback, on the main thread).
export function computeMoveReport({ beforeFen, san, from, to, promotion, bot = {}, chess960 = false }) {
  const beforeGame = createChessGame(beforeFen, { chess960 })
  const afterGame = createChessGame(beforeFen, { chess960 })
  let applied = null
  try { applied = san ? afterGame.move(san) : null } catch { applied = null }
  if (!applied && from && to) {
    try { applied = afterGame.move({ from, to, ...(promotion ? { promotion } : {}) }) } catch { applied = null }
  }
  if (!applied) return null
  const evaluation = evaluateMoveQuality(beforeGame, afterGame, applied, bot, { chess960 })
  const quality = classifyMoveQuality(evaluation.loss, evaluation)
  const comment = buildMoveCommentary({ beforeGame, afterGame, move: applied, evaluation, quality })
  return {
    san: applied.san,
    from: applied.from,
    to: applied.to,
    color: applied.color,
    quality,
    loss: evaluation.loss,
    bestSan: evaluation.bestSan,
    bestMove: evaluation.bestMove,
    score: evaluation.afterScore,
    depth: evaluation.depth,
    verified: evaluation.verified,
    comment,
  }
}
