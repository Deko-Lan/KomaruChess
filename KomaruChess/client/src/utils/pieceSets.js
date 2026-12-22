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
  window.dispatchEvent(new CustomEvent('komaru:piece-set-change', { detail: setId }))
}

export const DEFAULT_BOARD_COLORS = { light: '#E0F2FE', dark: '#3298DB' }

const BOARD_SCHEMES = {
  'blue-white': DEFAULT_BOARD_COLORS,
  'green-black': { light: '#EEeed2', dark: '#779552' },
  'brown-blue': { light: '#F0D9B5', dark: '#B58863' },
  'purple-orange': { light: '#E6C9F5', dark: '#A267B8' },
  'gray-red': { light: '#F2F2F2', dark: '#9999FF' },
}

export function getBoardColors() {
  try {
    const saved = localStorage.getItem('komaru_board_colors')
    if (saved) return { ...DEFAULT_BOARD_COLORS, ...JSON.parse(saved) }
    return BOARD_SCHEMES[localStorage.getItem('komaru_board_scheme')] || DEFAULT_BOARD_COLORS
  } catch {
    return DEFAULT_BOARD_COLORS
  }
}

async function fetchPieceSVG(setName, pieceKey) {
  const cacheKey = `${setName}/${pieceKey}`
  if (cache.has(cacheKey)) return cache.get(cacheKey)

  let svg = null
  try {
    const response = await fetch(`${PIECE_SET_BASE_URL}/${setName}/${pieceKey}.svg`)
    if (response.ok) svg = await response.text()
  } catch {}

  if (!svg && setName !== DEFAULT_PIECE_SET) {
    svg = await fetchPieceSVG(DEFAULT_PIECE_SET, pieceKey)
  }
  if (svg) cache.set(cacheKey, svg)
  return svg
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