import assert from 'node:assert/strict'
import {
  applySoloCapture,
  canSoloPieceCapture,
  findSoloCaptureTargets,
  getDailyPuzzleForDate,
  getRushDurationSeconds,
  getLocalDateKey,
  readCompletedSoloLevels,
  readDailyPuzzleRecord,
  readRushHighScores,
  remainingSoloCaptures,
  survivalRunIsOver,
  writeCompletedSoloLevels,
  writeDailyPuzzleRecord,
  writeRushHighScores,
} from '../src/utils/puzzleModes.js'
import { SOLO_CHESS_LEVELS, SOLO_CHESS_TIERS } from '../src/components/puzzles/soloChessLevels.js'

const storage = new Map()
globalThis.localStorage = {
  getItem: (key) => storage.has(key) ? storage.get(key) : null,
  setItem: (key, value) => storage.set(key, String(value)),
}

function findWinningLine(pieces, captureCounts = {}, seen = new Set()) {
  if (pieces.length === 1) return []
  const stateKey = `${pieces.map((piece) => `${piece.id}@${piece.square}`).sort().join(',')}|${Object.entries(captureCounts).sort().join(',')}`
  if (seen.has(stateKey)) return null
  seen.add(stateKey)

  for (const piece of pieces) {
    for (const targetId of findSoloCaptureTargets(pieces, captureCounts, piece.id)) {
      const result = applySoloCapture(pieces, captureCounts, piece.id, targetId)
      const rest = findWinningLine(result.pieces, result.captureCounts, seen)
      if (rest) return [{ movingPieceId: piece.id, targetPieceId: targetId }, ...rest]
    }
  }
  return null
}

assert.equal(getLocalDateKey(new Date(2026, 0, 2, 23, 59)), '2026-01-02')
assert.equal(getRushDurationSeconds('three'), 180)
assert.equal(getRushDurationSeconds('five'), 300)
assert.equal(getRushDurationSeconds('survival'), 0)
assert.equal(survivalRunIsOver(2), false)
assert.equal(survivalRunIsOver(3), true)
const samplePuzzles = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }]
assert.equal(getDailyPuzzleForDate('2026-01-02', samplePuzzles), getDailyPuzzleForDate('2026-01-02', samplePuzzles))
assert.equal(getDailyPuzzleForDate('2026-01-02', []), null)

writeDailyPuzzleRecord('alice', '2026-01-02', { solved: true, hadWrongMove: true })
assert.deepEqual(readDailyPuzzleRecord('alice', '2026-01-02'), { solved: true, hadWrongMove: true })
assert.deepEqual(readDailyPuzzleRecord('bob', '2026-01-02'), { solved: false, hadWrongMove: false })
writeRushHighScores('alice', { three: 8, five: 12, survival: 4, invalid: 99 })
assert.deepEqual(readRushHighScores('alice'), { three: 8, five: 12, survival: 4 })
assert.deepEqual(readRushHighScores('bob'), { three: 0, five: 0, survival: 0 })
writeCompletedSoloLevels('alice', ['beginner-king-step', 'beginner-king-step', 'master-king-evacuation'])
assert.deepEqual(readCompletedSoloLevels('alice'), ['beginner-king-step', 'master-king-evacuation'])
assert.deepEqual(readCompletedSoloLevels('bob'), [])

assert.deepEqual(SOLO_CHESS_TIERS.map((tier) => SOLO_CHESS_LEVELS.filter((level) => level.tier === tier).length), [2, 2, 2])
for (const level of SOLO_CHESS_LEVELS) {
  const winningLine = findWinningLine(level.pieces.map((piece) => ({ ...piece })))
  assert.ok(winningLine, `${level.id} has a legal route to one remaining piece`)
  let pieces = level.pieces.map((piece) => ({ ...piece }))
  let counts = {}
  for (const move of winningLine) {
    const before = pieces.length
    const result = applySoloCapture(pieces, counts, move.movingPieceId, move.targetPieceId)
    assert.ok(result, `${level.id} only uses legal captures`)
    assert.equal(result.pieces.length, before - 1, `${level.id} removes exactly one piece per move`)
    assert.ok(Object.values(result.captureCounts).every((count) => count <= 2), `${level.id} respects the two-capture limit`)
    pieces = result.pieces
    counts = result.captureCounts
  }
  assert.equal(pieces.length, 1, `${level.id} ends with one piece`)
}

const kingDuel = [
  { id: 'wk', type: 'k', color: 'w', square: 'e1' },
  { id: 'bk', type: 'k', color: 'b', square: 'e2' },
]
assert.equal(canSoloPieceCapture(kingDuel, {}, 'wk', 'bk'), false, 'a king cannot be captured')
const cappedPieces = [
  { id: 'wr', type: 'r', color: 'w', square: 'a1' },
  { id: 'bp1', type: 'p', color: 'b', square: 'b1' },
  { id: 'bp2', type: 'p', color: 'b', square: 'c1' },
]
assert.equal(remainingSoloCaptures({ wr: 2 }, 'wr'), 0)
assert.equal(applySoloCapture(cappedPieces, { wr: 2 }, 'wr', 'bp1'), null, 'a piece cannot capture more than twice')
assert.equal(applySoloCapture(cappedPieces, {}, 'wr', 'missing-target'), null, 'moves require an occupied capture target')

console.log(`PASS daily date selection and per-user progress storage`)
console.log(`PASS three-minute, five-minute, survival, and per-user high-score rules`)
console.log(`PASS Solo Chess: ${SOLO_CHESS_LEVELS.length} authored levels across ${SOLO_CHESS_TIERS.length} tiers; all levels reach one piece under capture rules`)
console.log(`PASS protected kings, capture limits, and capture-only moves`)
