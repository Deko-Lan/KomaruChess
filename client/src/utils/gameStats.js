import { Chess } from 'chess.js'
import { matchOpening } from './openingBook.js'

export const STAT_ROWS = [
  { id: 'brilliant', symbol: '!!', label: 'Блестящие', color: '#14B8A6' },
  { id: 'excellent', symbol: '!', label: 'Отличные', color: '#38BDF8' },
  { id: 'best', symbol: '★', label: 'Лучшие', color: '#22C55E' },
  { id: 'book', symbol: '📖', label: 'Теоретические', color: '#A78BFA' },
  { id: 'inaccuracy', symbol: '?!', label: 'Неточности', color: '#FACC15' },
  { id: 'mistake', symbol: '?', label: 'Ошибки', color: '#F97316' },
  { id: 'blunder', symbol: '??', label: 'Зевки', color: '#EF4444' },
]

// Accuracy of one move from its loss (pawn units on the win-probability scale), shaped like Chess.com's 0–100 curve.
export function moveAccuracy(loss) {
  const value = 103.1668 * Math.exp(-0.392 * Math.max(0, Number(loss) || 0)) - 3.1669
  return Math.max(0, Math.min(100, value))
}

const emptySide = () => ({ counts: Object.fromEntries(STAT_ROWS.map(row => [row.id, 0])), accuracy: null, moves: 0 })

// entries: [{ color: 'w' | 'b', quality, loss }]
export function summarizeMoveQuality(entries = []) {
  const sides = { w: emptySide(), b: emptySide() }
  const totals = { w: 0, b: 0 }
  for (const entry of entries) {
    const side = sides[entry.color]
    if (!side) continue
    const key = entry.quality === 'good' ? 'excellent' : entry.quality
    if (key in side.counts) side.counts[key] += 1
    side.moves += 1
    totals[entry.color] += entry.quality === 'book' ? 100 : moveAccuracy(entry.loss)
  }
  for (const color of ['w', 'b']) if (sides[color].moves) sides[color].accuracy = Math.round((totals[color] / sides[color].moves) * 10) / 10
  return sides
}

// Replays a finished game and judges every move with the engine worker (evaluateMove returns a Promise).
export async function analyzeGameMoves({ startFen, sanMoves, evaluateMove, onProgress, isCancelled }) {
  const game = startFen ? new Chess(startFen) : new Chess()
  const entries = []
  const played = []
  for (let index = 0; index < sanMoves.length; index += 1) {
    if (isCancelled?.()) return entries
    const beforeFen = game.fen()
    let move = null
    try { move = game.move(sanMoves[index]) } catch { move = null }
    if (!move) break
    played.push(move.san)
    const book = !startFen || startFen === new Chess().fen() ? matchOpening(played) : null
    let quality = 'good'
    let loss = 0
    if (book) quality = 'book'
    else {
      const report = await evaluateMove({ beforeFen, san: move.san, from: move.from, to: move.to, promotion: move.promotion }).catch(() => null)
      if (report) {
        quality = report.quality
        loss = report.loss
        if (quality === 'brilliant' && played.length <= 12) quality = 'best'
      }
    }
    entries.push({ color: move.color, san: move.san, quality, loss })
    onProgress?.(index + 1, sanMoves.length)
  }
  return entries
}

export function buildPgn({ startFen, sanMoves, white = 'Белые', black = 'Чёрные', result = '*' }) {
  const game = startFen ? new Chess(startFen) : new Chess()
  for (const san of sanMoves) { try { game.move(san) } catch { break } }
  game.header('White', white, 'Black', black, 'Result', result)
  return game.pgn()
}
