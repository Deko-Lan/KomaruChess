import assert from 'node:assert/strict'
import { createChessGame } from '../src/utils/chessVariant.js'
import { classifyMoveQuality, evaluateMoveQuality } from '../src/utils/botSearch.js'

function scoreMove(fen, from, to, promotion) {
  const beforeGame = createChessGame(fen)
  const move = beforeGame.moves({ verbose: true }).find(candidate => candidate.from === from && candidate.to === to && (candidate.promotion || '') === (promotion || ''))
  assert.ok(move, `expected legal move ${from}-${to}`)
  const afterGame = createChessGame(fen)
  const appliedMove = afterGame.move({ from, to, ...(promotion ? { promotion } : {}) })
  const evaluation = evaluateMoveQuality(beforeGame, afterGame, appliedMove)
  return { beforeGame, afterGame, move: appliedMove, evaluation, quality: classifyMoveQuality(evaluation.loss, evaluation) }
}

const whiteQueenHangs = scoreMove('k2r4/8/8/8/8/8/8/3Q3K w - - 0 1', 'd1', 'd7')
const blackQueenHangs = scoreMove('k3q3/8/8/8/8/8/8/4R2K b - - 0 1', 'e8', 'e2')
const checkingMove = scoreMove('4k3/1R6/8/2B5/8/8/8/4K3 w - - 0 1', 'b7', 'e7')
const queenSacrifice = scoreMove('7k/7p/4KNQ1/2B5/4B3/8/8/7R w - - 0 1', 'g6', 'g7')

assert.ok(whiteQueenHangs.evaluation.loss >= 2.5, 'a White queen lost to a rook capture should be a large mover-perspective loss')
assert.equal(whiteQueenHangs.quality, 'blunder')
assert.ok(blackQueenHangs.evaluation.loss >= 2.5, 'a Black queen lost to a rook capture should use Black mover-perspective signs')
assert.equal(blackQueenHangs.quality, 'blunder')
assert.ok(checkingMove.afterGame.inCheck(), 'the tested move should check the Black king')
assert.ok(checkingMove.evaluation.isTacticalImprovement, 'a near-best checking move should count as a tactical improvement')
assert.ok(queenSacrifice.evaluation.isMaterialSacrifice, 'the Queen offer should be legally capturable')
assert.ok(queenSacrifice.evaluation.retainsAdvantage, 'the Queen sacrifice should preserve the mating advantage')
assert.equal(queenSacrifice.quality, 'brilliant')

assert.equal(classifyMoveQuality(2.5), 'blunder')
assert.equal(classifyMoveQuality(1), 'mistake')
assert.equal(classifyMoveQuality(0.4), 'inaccuracy')
assert.equal(classifyMoveQuality(0.12), 'excellent', 'a quiet near-best move must not be labeled best')
assert.equal(classifyMoveQuality(0.12, { isTacticalImprovement: true }), 'best')
assert.equal(classifyMoveQuality(0.12, { isTacticalImprovement: true, isMaterialSacrifice: true, retainsAdvantage: false }), 'best', 'a material offer without retained advantage must not be brilliant')
assert.equal(classifyMoveQuality(0.12, { isTacticalImprovement: true, isMaterialSacrifice: true, retainsAdvantage: true }), 'brilliant')
assert.equal(classifyMoveQuality(Number.NaN), 'good', 'missing scores must not create best/brilliant labels')

const auditRows = [
  ['white-queen-hang', whiteQueenHangs],
  ['black-queen-hang', blackQueenHangs],
  ['defended-check', checkingMove],
  ['mating-queen-sacrifice', queenSacrifice],
].map(([caseId, result]) => ({
  case: caseId,
  mover_color: result.evaluation.moverColor,
  move_san: result.move.san,
  before_score: result.evaluation.beforeScore,
  after_score: result.evaluation.afterScore,
  loss: result.evaluation.loss,
  quality: result.quality,
  tactical_improvement: result.evaluation.isTacticalImprovement,
  material_sacrifice: result.evaluation.isMaterialSacrifice,
  retains_advantage: result.evaluation.retainsAdvantage,
}))
console.log(`MOVE_QUALITY_AUDIT_RECORDS ${JSON.stringify(auditRows)}`)
console.log('PASS mover-side signs, loss bands, tactical gate, and material-sacrifice gate')
