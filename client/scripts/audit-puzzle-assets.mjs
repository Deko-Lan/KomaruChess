import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'
import { PIECE_KEYS, PIECE_SETS } from '../src/utils/pieceSets.js'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const puzzleSource = fs.readFileSync(path.join(projectRoot, 'src/components/views/Puzzles.jsx'), 'utf8')
const blocks = [
  ['practice', puzzleSource.match(/const PUZZLES = \[([\s\S]*?)\n\]/)?.[1]],
  ['rush', puzzleSource.match(/const PUZZLE_RUSH_PUZZLES = \[([\s\S]*?)\n\]/)?.[1]],
]
let failures = 0

for (const [mode, block] of blocks) {
  if (!block) throw new Error(`Could not read ${mode} puzzle definitions`)
  const puzzles = [...block.matchAll(/\{\s*id:\s*(\d+),\s*fen:\s*'([^']+)',\s*solution:\s*\[([^\]]*)\]/g)]
  for (const [, id, fen, solutionSource] of puzzles) {
    const game = new Chess(fen)
    const moves = [...solutionSource.matchAll(/'([^']+)'/g)].map((match) => match[1])
    try {
      for (const san of moves) game.move(san)
      const playerColor = new Chess(fen).turn()
      const replay = new Chess(fen)
      let index = 0
      while (index < moves.length) {
        assert.equal(replay.turn(), playerColor)
        replay.move(moves[index++])
        while (index < moves.length && replay.turn() !== playerColor) replay.move(moves[index++])
      }
      assert.equal(index, moves.length)
      console.log(`${mode} puzzle ${id}: legal and playable (${moves.length} plies)` )
    } catch (error) {
      failures += 1
      console.error(`${mode} puzzle ${id}: invalid at ${game.history().length + 1}/${moves.length} after [${game.history().join(' ')}]: ${error.message}`)
      console.error(`  Legal SAN moves now: ${game.moves().join(', ')}`)
    }
  }
}

const assetSetIds = [...new Set(PIECE_SETS.map(pieceSet => pieceSet.assetSet))]
for (const setId of assetSetIds) {
  for (const pieceKey of PIECE_KEYS) {
    const assetPath = path.join(projectRoot, 'public/pieces/lichess', setId, `${pieceKey}.svg`)
    if (!fs.existsSync(assetPath)) {
      failures += 1
      console.error(`Missing piece asset: /pieces/lichess/${setId}/${pieceKey}.svg`)
    }
  }
}
console.log(`Checked ${assetSetIds.length} mapped base folders, ${assetSetIds.length * PIECE_KEYS.length} SVG paths, and ${PIECE_SETS.length} catalog entries.`)
if (failures) process.exitCode = 1
