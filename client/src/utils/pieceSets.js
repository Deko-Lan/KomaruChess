// Piece set utilities for Lichess-style SVG piece sets
// Pieces are loaded from client/public/pieces/lichess/{setName}/{pieceKey}.svg

export const PIECE_SET_BASE_URL = '/pieces/lichess'

export const PIECE_SETS = [
  { id: 'cburnett', label: 'Cburnett' },
  { id: 'chess7', label: 'Chess 7' },
  { id: 'alpha', label: 'Alpha' },
  { id: 'anarcandy', label: 'Anarcandy' },
  { id: 'caliente', label: 'Caliente' },
  { id: 'california', label: 'California' },
  { id: 'cardinal', label: 'Cardinal' },
  { id: 'celtic', label: 'Celtic' },
  { id: 'chessboart', label: 'Chessboart' },
  { id: 'chessnut', label: 'Chessnut' },
  { id: 'companion', label: 'Companion' },
  { id: 'cooke', label: 'Cooke' },
  { id: 'disguised', label: 'Disguised' },
  { id: 'dubrovny', label: 'Dubrovny' },
  { id: 'fantasy', label: 'Fantasy' },
  { id: 'firi', label: 'Firi' },
  { id: 'fresca', label: 'Fresca' },
  { id: 'gioco', label: 'Gioco' },
  { id: 'governor', label: 'Governor' },
  { id: 'horsey', label: 'Horsey' },
  { id: 'icpieces', label: 'IC Pieces' },
  { id: 'kiwen-suwi', label: 'Kiwen Suwi' },
  { id: 'kosal', label: 'Kosal' },
  { id: 'leipzig', label: 'Leipzig' },
  { id: 'letter', label: 'Letter' },
  { id: 'maestro', label: 'Maestro' },
  { id: 'merida', label: 'Merida' },
  { id: 'minimal-warmth', label: 'Minimal Warmth' },
  { id: 'monarchy', label: 'Monarchy' },
  { id: 'mono', label: 'Mono' },
  { id: 'mpchess', label: 'MP Chess' },
  { id: 'papercut', label: 'Papercut' },
  { id: 'pirouetti', label: 'Pirouetti' },
  { id: 'pixel', label: 'Pixel' },
  { id: 'reillycraig', label: 'Reilly Craig' },
  { id: 'rhosgfx', label: 'Rhosgfx' },
  { id: 'riohacha', label: 'Riohacha' },
  { id: 'shahi-ivory-brown', label: 'Shahi Ivory Brown' },
  { id: 'shapes', label: 'Shapes' },
  { id: 'spatial', label: 'Spatial' },
  { id: 'staunty', label: 'Staunty' },
  { id: 'tatiana', label: 'Tatiana' },
  { id: 'totoy', label: 'Totoy' },
  { id: 'xkcd', label: 'XKCD' },
]

const PIECE_KEYS = [
  'wK', 'wQ', 'wR', 'wB', 'wN', 'wP',
  'bK', 'bQ', 'bR', 'bB', 'bN', 'bP',
]

export const DEFAULT_PIECE_SET = 'cburnett'

const cache = new Map()

export function getSavedPieceSet() {
  if (typeof window === 'undefined') return DEFAULT_PIECE_SET
  return localStorage.getItem('komaru_piece_set') || DEFAULT_PIECE_SET
}

export function savePieceSet(setId) {
  if (typeof window === 'undefined') return
  localStorage.setItem('komaru_piece_set', setId)
}

export const DEFAULT_BOARD_COLORS = {
  light: '#dee3e6',
  dark: '#4b7399',
}

export function getBoardColors() {
  const saved = localStorage.getItem('komaru_board_colors')
  if (saved) {
    try {
      const parsed = JSON.parse(saved)
      return {
        light: parsed.light || DEFAULT_BOARD_COLORS.light,
        dark: parsed.dark || DEFAULT_BOARD_COLORS.dark,
      }
    } catch (e) {
      console.warn('Failed to parse board colors from localStorage')
    }
  }
  return DEFAULT_BOARD_COLORS
}

async function fetchPieceSVG(setName, pieceKey) {
  const cacheKey = `${setName}/${pieceKey}`
  if (cache.has(cacheKey)) return cache.get(cacheKey)

  try {
    const response = await fetch(`${PIECE_SET_BASE_URL}/${setName}/${pieceKey}.svg`)
    if (!response.ok) return null
    const svg = await response.text()
    cache.set(cacheKey, svg)
    return svg
  } catch (e) {
    return null
  }
}

export async function loadPieceSet(setName) {
  const results = {}
  await Promise.all(
    PIECE_KEYS.map(async (key) => {
      results[key] = await fetchPieceSVG(setName, key)
    })
  )
  return results
}

export function getPieceSetLabel(setId) {
  const set = PIECE_SETS.find(s => s.id === setId)
  return set ? set.label : setId
}