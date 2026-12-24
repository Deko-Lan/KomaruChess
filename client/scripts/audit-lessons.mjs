// Every lesson step must start from a legal position and its target move must be legal; fork/pin/skewer/mate claims are checked.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { Chess } from 'chess.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = fs.readFileSync(path.join(root, 'src/components/views/Learn.jsx'), 'utf8')
const start = source.indexOf('const LESSONS = [')
const end = source.indexOf('\n]\n', start) + 3
const tmp = path.join(os.tmpdir(), `komaru-lessons-${process.pid}.mjs`)
fs.writeFileSync(tmp, `export ${source.slice(start, end)}`)
const { LESSONS } = await import(pathToFileURL(tmp).href)
fs.unlinkSync(tmp)

const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }
let checked = 0
for (const lesson of LESSONS) {
  for (const step of lesson.steps) {
    const label = `${lesson.id}/${step.id}`
    const game = new Chess(step.fen)
    for (const square of step.highlightSquares || []) assert.match(square, /^[a-h][1-8]$/, `${label}: bad highlight ${square}`)
    if (step.expectedMove) {
      const moves = game.moves({ verbose: true }).filter(move => move.to === step.expectedMove)
      assert.ok(moves.length > 0, `${label}: no legal move to ${step.expectedMove}`)
      step.__moves = moves
    }
    checked += 1
  }
}

// Knight fork lesson: Nxf7 from g5 attacks the queen on d8 and the rook on h8.
const fork = LESSONS.find(lesson => lesson.id === 'tactics-1').steps.find(step => step.id === 'knight-fork')
const forkGame = new Chess(fork.fen)
assert.equal(forkGame.get('g5')?.type, 'n', 'the knight must stand on g5')
forkGame.move('Nxf7')
const targets = forkGame.moves({ verbose: true }) // black to move; look at white knight attacks via a null-move copy
const forkFen = forkGame.fen().replace(' b ', ' w ')
const attacks = new Chess(forkFen).moves({ verbose: true }).filter(move => move.from === 'f7' && move.captured).map(move => move.to).sort()
assert.deepEqual(attacks, ['d8', 'h8'], 'Nxf7 must fork the queen d8 and the rook h8')
assert.ok(targets.length > 0)

// Mates and checks named in the instructions.
const expectMate = (lessonId, stepId, san) => {
  const step = LESSONS.find(lesson => lesson.id === lessonId).steps.find(item => item.id === stepId)
  const game = new Chess(step.fen)
  game.move(san)
  assert.ok(game.isCheckmate(), `${lessonId}/${stepId}: ${san} must be checkmate`)
}
expectMate('endgames-1', 'queen-mate', 'Qg7#')
expectMate('endgames-1', 'rook-mate', 'Ra8#')
const skewer = new Chess(LESSONS.find(lesson => lesson.id === 'tactics-2').steps.find(step => step.id === 'skewer').fen)
skewer.move('Rd1+')
assert.ok(skewer.isCheck(), 'Rd1+ must give check')
assert.ok(skewer.moves({ verbose: true }).every(move => move.piece === 'k'), 'only the king can answer Rd1+')
const pawnFork = new Chess(LESSONS.find(lesson => lesson.id === 'tactics-1').steps.find(step => step.id === 'pawn-fork').fen)
pawnFork.move('e5')
const pawnTargets = new Chess(pawnFork.fen().replace(' b ', ' w ')).moves({ verbose: true }).filter(move => move.from === 'e5' && move.captured).map(move => move.to).sort()
assert.deepEqual(pawnTargets, ['d6', 'f6'], 'e5 must attack both knights')
const pin = new Chess(LESSONS.find(lesson => lesson.id === 'tactics-2').steps.find(step => step.id === 'absolute-pin').fen)
const blackKnightMoves = new Chess(pin.fen().replace(' w ', ' b ')).moves({ verbose: true }).filter(move => move.from === 'c6')
assert.equal(blackKnightMoves.length, 0, 'the pinned knight on c6 must have no legal moves')
const castle = new Chess(LESSONS.find(lesson => lesson.id === 'openings-1').steps.find(step => step.id === 'castling-early').fen)
assert.ok(castle.moves().includes('O-O'), 'kingside castling must be legal')
console.log(`PASS ${checked} lesson steps: positions are legal, target moves exist, fork/pin/skewer/mate claims hold. Piece values used: ${Object.keys(VALUE).length}.`)
