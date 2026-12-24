import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  EXCLUSIVE_PIECE_SETS,
  FREE_PIECE_SETS,
  FREE_PIECE_SET_IDS,
  PIECE_KEYS,
  PIECE_SETS,
  getPieceAssetUrl,
  getPieceSetUnlockLabel,
  isPieceSetUnlocked,
} from '../src/utils/pieceSets.js'
import { getPieceProgress, readCompletedLessonIds, recordPieceBotWin, recordPieceLesson } from '../src/utils/pieceProgress.js'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const expectedFree = ['komaru-cats', 'cburnett', 'merida', 'alpha', 'staunty', 'california', 'cardinal', 'maestro', 'kosal', 'governor', 'spatial']
const freeIds = [...FREE_PIECE_SET_IDS].sort()
assert.deepEqual(freeIds, [...expectedFree].sort())
assert.equal(PIECE_SETS.length, 111)
assert.equal(FREE_PIECE_SETS.length, 11)
assert.equal(FREE_PIECE_SETS[0].id, 'komaru-cats', 'the Komaru cats set is listed first')
assert.equal(EXCLUSIVE_PIECE_SETS.length, 100)
assert.equal(new Set(PIECE_SETS.map(set => set.id)).size, PIECE_SETS.length)

const emptyProgress = { puzzles: 0, botWins1000Plus: 0, lessons: 0 }
const completeProgress = { puzzles: 500, botWins1000Plus: 100, lessons: 100 }
assert.ok(FREE_PIECE_SETS.every(set => isPieceSetUnlocked(set.id, null, emptyProgress)))
assert.ok(EXCLUSIVE_PIECE_SETS.every(set => !isPieceSetUnlocked(set.id, null, emptyProgress)))
assert.ok(EXCLUSIVE_PIECE_SETS.every(set => isPieceSetUnlocked(set.id, null, completeProgress)))

// Every 5 solved puzzles open exactly one more closed set, in catalog order.
for (const [solved, opened] of [[4, 0], [5, 1], [9, 1], [10, 2], [500, 100]]) {
  const unlockedCount = EXCLUSIVE_PIECE_SETS.filter(set => isPieceSetUnlocked(set.id, null, { puzzles: solved, botWins1000Plus: 0, lessons: 0 })).length
  assert.equal(unlockedCount, opened, `${solved} puzzles should open ${opened} closed sets`)
}
const checkedAssets = new Set()
for (const set of PIECE_SETS) {
  assert.ok(set.isFree || set.unlock?.metric, `exclusive set ${set.id} needs an unlock rule`)
  if (set.unlock) assert.ok(getPieceSetUnlockLabel(set, emptyProgress, 'en').length > 0)
  for (const pieceKey of PIECE_KEYS) {
    const assetPath = path.join(projectRoot, 'public', getPieceAssetUrl(set.id, pieceKey).replace(/^\//, ''))
    assert.ok(fs.existsSync(assetPath), `missing asset for ${set.id}/${pieceKey}: ${assetPath}`)
    checkedAssets.add(assetPath)
  }
}

const memory = new Map()
globalThis.localStorage = {
  getItem: key => memory.get(key) ?? null,
  setItem: (key, value) => memory.set(key, String(value)),
}
const profile = { id: 'catalog-audit', puzzlesSolved: 4, lessonsCompleted: 0, stats: { botWins: 1, botWins1000Plus: 0, lessonsCompleted: 0 } }
assert.deepEqual(getPieceProgress(profile), { puzzles: 4, botWins: 1, botWins1000Plus: 0, lessons: 0 })
const recordedWins = recordPieceBotWin(profile, 1200)
assert.deepEqual(recordedWins, { botWins: 2, botWins1000Plus: 1 })
const lesson = recordPieceLesson(profile, 'lesson-audit')
assert.equal(lesson.lessonsCompleted, 1)
assert.deepEqual(readCompletedLessonIds(profile.id), ['lesson-audit'])
const profileAfterProgress = { ...profile, lessonsCompleted: 1, stats: { ...profile.stats, ...recordedWins, lessonsCompleted: 1 } }
assert.deepEqual(getPieceProgress(profileAfterProgress), { puzzles: 4, botWins: 2, botWins1000Plus: 1, lessons: 1 })
assert.equal(recordPieceLesson(profileAfterProgress, 'lesson-audit').added, false)
console.log(`Validated ${FREE_PIECE_SETS.length} free styles, ${EXCLUSIVE_PIECE_SETS.length} unlockable styles, ${checkedAssets.size} unique SVG assets, and local/profile progress persistence.`)
