import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'
import { chooseLegalBotMove } from '../src/hooks/useLocalBotEngine.js'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const puzzleSource = fs.readFileSync(path.join(projectRoot, 'src/components/views/Puzzles.jsx'), 'utf8')
const blocks = [
  puzzleSource.match(/const PUZZLES = \[([\s\S]*?)\n\]/)?.[1],
  puzzleSource.match(/const PUZZLE_RUSH_PUZZLES = \[([\s\S]*?)\n\]/)?.[1],
]
const positions = blocks.flatMap(block => [...block.matchAll(/\{\s*id:\s*(\d+),\s*fen:\s*'([^']+)'/g)].map(match => ({ id: match[1], fen: match[2] })))
const bots = [
  ...Array.from({ length: 20 }, (_, index) => ({ isStockfish: true, level: index + 1, rating: (index + 1) * 200 })),
  ...[200, 600, 1500, 2200, 2800].map(rating => ({ rating, isCelebrity: rating >= 2700 })),
]
let checked = 0
for (const position of positions) {
  for (const bot of bots) {
    const game = new Chess(position.fen)
    const move = chooseLegalBotMove(game, bot, { maxDepth: 2, maxNodes: 600, maxTimeMs: 15, noiseCp: 0 })
    if (!move || !new Chess(position.fen).move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) })) {
      throw new Error(`Illegal/missing move for puzzle ${position.id}, bot level ${bot.level || bot.rating}`)
    }
    checked += 1
  }
}
console.log(`Validated ${checked} bot replies across ${positions.length} real puzzle positions and ${bots.length} bot profiles.`)
