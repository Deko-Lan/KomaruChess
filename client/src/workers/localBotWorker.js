import { Chess } from 'chess.js'
import { searchBotMove } from '../utils/botSearch.js'

self.addEventListener('message', (event) => {
  const { requestId, fen, bot } = event.data || {}
  try {
    const result = searchBotMove(new Chess(fen), bot)
    self.postMessage({ requestId, ...result })
  } catch (error) {
    self.postMessage({ requestId, error: error instanceof Error ? error.message : String(error) })
  }
})
