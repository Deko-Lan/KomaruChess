import { createChessGame } from '../utils/chessVariant.js'
import { replayChessHistory } from '../utils/chessHistory.js'
import { searchBotMove } from '../utils/botSearch.js'

self.addEventListener('message', (event) => {
  const { requestId, fen, startFen, history = [], chess960 = false, bot } = event.data || {}
  try {
    const normalizedStartFen = startFen && !['start', 'startpos'].includes(startFen) ? startFen : undefined
    const game = replayChessHistory(normalizedStartFen || fen, history, { chess960 })
    const searchGame = game.fen() === fen ? game : createChessGame(fen, { chess960 })
    const result = searchBotMove(searchGame, bot, { chess960 })
    self.postMessage({ requestId, ...result })
  } catch (error) {
    self.postMessage({ requestId, error: error instanceof Error ? error.message : String(error) })
  }
})
