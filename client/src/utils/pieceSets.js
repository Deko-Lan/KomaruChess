import { getPieceProgress } from './pieceProgress.js'
import { getKomaruWallet } from './komaruWallet.js'

export const PIECE_SET_BASE_URL = '/pieces/lichess'
export const DEFAULT_PIECE_SET = 'cburnett'
export const EXCLUSIVE_PIECE_SET_COUNT = 100
export const PUZZLES_PER_REWARD = 5

export const PIECE_KEYS = Object.freeze([
  'wK', 'wQ', 'wR', 'wB', 'wN', 'wP',
  'bK', 'bQ', 'bR', 'bB', 'bN', 'bP',
])

export const FREE_PIECE_SET_IDS = Object.freeze([
  'komaru-cats', 'cburnett', 'merida', 'alpha', 'staunty', 'california',
  'cardinal', 'maestro', 'kosal', 'governor', 'spatial',
])

// The ten original free styles stay the base of the themed variants, so earlier variant ids keep working.
const VARIANT_BASE_IDS = Object.freeze([
  'cburnett', 'merida', 'alpha', 'staunty', 'california',
  'cardinal', 'maestro', 'kosal', 'governor', 'spatial',
])

export const PIECE_SET_BASES = Object.freeze([
  { id: 'komaru-cats', label: 'Коты Komaru', labelEn: 'Komaru Cats' },
  { id: 'alpha', label: 'Alpha' },
  { id: 'anarcandy', label: 'Anarcandy' },
  { id: 'caliente', label: 'Caliente' },
  { id: 'california', label: 'California' },
  { id: 'cardinal', label: 'Cardinal' },
  { id: 'cburnett', label: 'Cburnett' },
  { id: 'celtic', label: 'Celtic' },
  { id: 'chess7', label: 'Chess 7' },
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
])

const FREE_SET_ID_SET = new Set(FREE_PIECE_SET_IDS)
const BASE_BY_ID = new Map(PIECE_SET_BASES.map(set => [set.id, set]))

const THEME_VARIANTS = [
  { id: 'neon', label: 'Неон', labelEn: 'Neon', filter: 'saturate(2.1) brightness(1.06) drop-shadow(0 0 2px #38bdf8)', accent: '#38BDF8' },
  { id: 'gold', label: 'Золото', labelEn: 'Gilded gold', filter: 'sepia(.72) saturate(1.55) hue-rotate(355deg) drop-shadow(0 0 2px #fbbf24)', accent: '#FBBF24' },
  { id: 'crystal', label: 'Хрусталь', labelEn: 'Crystal', filter: 'brightness(1.18) saturate(.72) drop-shadow(0 0 2px #a5f3fc)', accent: '#A5F3FC' },
  { id: 'tournament', label: 'Турнирный', labelEn: 'Tournament', filter: 'contrast(1.22) saturate(1.15) drop-shadow(0 0 1px #cbd5e1)', accent: '#CBD5E1' },
  { id: 'obsidian', label: 'Обсидиан', labelEn: 'Obsidian', filter: 'contrast(1.28) brightness(.86) drop-shadow(0 0 1px #94a3b8)', accent: '#94A3B8' },
  { id: 'ruby', label: 'Рубин', labelEn: 'Ruby', filter: 'sepia(.35) saturate(1.8) hue-rotate(300deg) drop-shadow(0 0 2px #fb7185)', accent: '#FB7185' },
  { id: 'ice', label: 'Лёд', labelEn: 'Ice', filter: 'saturate(.72) hue-rotate(155deg) brightness(1.1) drop-shadow(0 0 2px #67e8f9)', accent: '#67E8F9' },
]

function createThemedVariants() {
  const variants = []
  for (const theme of THEME_VARIANTS) {
    for (const baseId of VARIANT_BASE_IDS) {
      const base = BASE_BY_ID.get(baseId)
      variants.push({
        id: `${baseId}-${theme.id}`,
        label: `${base.label} · ${theme.label}`,
        labelEn: `${base.label} · ${theme.labelEn}`,
        assetSet: baseId,
        filter: theme.filter,
        accent: theme.accent,
        themeId: theme.id,
        isVariant: true,
      })
    }
  }
  return variants.slice(0, 68)
}

function unlockRule(index) {
  // Every 5 solved puzzles open the next closed piece set (and the next closed bot, see EXCLUSIVE_BOTS).
  return { metric: 'puzzles', threshold: (index + 1) * PUZZLES_PER_REWARD }
}

const lockedLichessSets = PIECE_SET_BASES
  .filter(set => !FREE_SET_ID_SET.has(set.id))
  .map(set => ({ ...set, assetSet: set.id, filter: 'none', isVariant: false }))

const themedVariants = createThemedVariants()
const exclusiveSets = [...lockedLichessSets, ...themedVariants]

if (PIECE_SET_BASES.length !== 43 || themedVariants.length !== 68 || exclusiveSets.length !== EXCLUSIVE_PIECE_SET_COUNT) {
  throw new Error('Piece catalog must contain 43 real styles and exactly 100 exclusive entries.')
}

export const PIECE_SETS = Object.freeze([
  ...PIECE_SET_BASES.map(set => ({
    ...set,
    assetSet: set.id,
    filter: 'none',
    isFree: FREE_SET_ID_SET.has(set.id),
    isVariant: false,
  })).filter(set => set.isFree),
  ...exclusiveSets.map((set, index) => ({
    ...set,
    isFree: false,
    unlock: unlockRule(index),
  })),
])

const PIECE_SET_BY_ID = new Map(PIECE_SETS.map(set => [set.id, set]))
export const FREE_PIECE_SETS = Object.freeze(PIECE_SETS.filter(set => set.isFree))
export const EXCLUSIVE_PIECE_SETS = Object.freeze(PIECE_SETS.filter(set => !set.isFree))
export const DEFAULT_BOARD_COLORS = Object.freeze({ light: '#E0F2FE', dark: '#3298DB' })

const BOARD_SCHEMES = Object.freeze({
  'blue-white': DEFAULT_BOARD_COLORS,
  'green-black': { light: '#EEEED2', dark: '#779552' },
  'brown-blue': { light: '#F0D9B5', dark: '#B58863' },
  'purple-orange': { light: '#E6C9F5', dark: '#A267B8' },
  'gray-red': { light: '#F2F2F2', dark: '#9999FF' },
  neon: { light: '#E9F8FF', dark: '#1D6B91' },
  marble: { light: '#F5F1EA', dark: '#77756E' },
  emerald: { light: '#D6F0E0', dark: '#0F6B4F' },
  royal: { light: '#E8DBFF', dark: '#59369B' },
})

export function getPieceSetDefinition(setId) {
  return PIECE_SET_BY_ID.get(setId) || PIECE_SET_BY_ID.get(DEFAULT_PIECE_SET)
}

export function getPieceSetProgress(user = null) {
  return getPieceProgress(user)
}

function getCurrentProfile(user) {
  if (user) return user
  try {
    const profile = JSON.parse(localStorage.getItem('komaru_local_user') || 'null')
    return profile && typeof profile === 'object' ? profile : null
  } catch {
    return null
  }
}

export function isPieceSetUnlocked(setId, user = null, progressOverride = null) {
  const pieceSet = PIECE_SET_BY_ID.get(setId)
  if (!pieceSet) return false
  if (pieceSet.isFree) return true
  const profile = getCurrentProfile(user)
  const wallet = getKomaruWallet(profile?.id || 'guest', profile || {})
  if (wallet.ownedItems.includes(`piece:${setId}`)) return true
  const progress = progressOverride || getPieceProgress(profile)
  return progress[pieceSet.unlock.metric] >= pieceSet.unlock.threshold
}

export function getPieceSetUnlockLabel(pieceSetOrId, progress, language = 'en') {
  const pieceSet = typeof pieceSetOrId === 'string' ? getPieceSetDefinition(pieceSetOrId) : pieceSetOrId
  if (!pieceSet?.unlock) return language === 'ru' ? 'Доступен бесплатно' : language === 'vi' ? 'Miễn phí' : 'Free to use'
  const remaining = Math.max(0, pieceSet.unlock.threshold - (progress?.[pieceSet.unlock.metric] || 0))
  if (language === 'ru') {
    if (pieceSet.unlock.metric === 'puzzles') return `Решите ещё ${remaining} задач`
    if (pieceSet.unlock.metric === 'botWins1000Plus') return `Победите ещё ${remaining} ботов 1000+ Эло`
    return `Пройдите ещё ${remaining} уроков`
  }
  if (language === 'vi') {
    if (pieceSet.unlock.metric === 'puzzles') return `Giải thêm ${remaining} câu đố`
    if (pieceSet.unlock.metric === 'botWins1000Plus') return `Thắng thêm ${remaining} bot từ 1000 Elo`
    return `Hoàn thành thêm ${remaining} bài học`
  }
  if (pieceSet.unlock.metric === 'puzzles') return `Solve ${remaining} more puzzles`
  if (pieceSet.unlock.metric === 'botWins1000Plus') return `Beat ${remaining} more bots rated 1000+`
  return `Complete ${remaining} more lessons`
}

export function getSavedPieceSet(user = null) {
  if (typeof window === 'undefined') return DEFAULT_PIECE_SET
  try {
    const savedSet = localStorage.getItem('komaru_piece_set')
    return isPieceSetUnlocked(savedSet, user) ? savedSet : DEFAULT_PIECE_SET
  } catch {
    return DEFAULT_PIECE_SET
  }
}

export function savePieceSet(setId, user = null) {
  if (typeof window === 'undefined' || !isPieceSetUnlocked(setId, user)) return false
  try { localStorage.setItem('komaru_piece_set', setId) } catch { return false }
  window.dispatchEvent(new CustomEvent('komaru:piece-set-change', { detail: setId }))
  return true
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

export function applyBoardColors(colors, schemeId = null) {
  const next = {
    light: typeof colors?.light === 'string' ? colors.light : DEFAULT_BOARD_COLORS.light,
    dark: typeof colors?.dark === 'string' ? colors.dark : DEFAULT_BOARD_COLORS.dark,
  }
  try {
    localStorage.setItem('komaru_board_colors', JSON.stringify(next))
    if (schemeId) localStorage.setItem('komaru_board_scheme', schemeId)
  } catch {}
  if (typeof document !== 'undefined') {
    const root = document.documentElement
    root.style.setProperty('--komaru-board-light', next.light)
    root.style.setProperty('--komaru-board-dark', next.dark)
    root.style.setProperty('--board-light', next.light)
    root.style.setProperty('--board-dark', next.dark)
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('komaru:board-scheme-change', { detail: { schemeId, colors: next } }))
  return next
}

export function getPieceAssetUrl(setName, pieceKey) {
  const pieceSet = getPieceSetDefinition(setName)
  const validKey = PIECE_KEYS.includes(pieceKey) ? pieceKey : 'wK'
  return `${PIECE_SET_BASE_URL}/${pieceSet.assetSet}/${validKey}.svg`
}

export async function loadPieceSet(setName) {
  return Object.fromEntries(PIECE_KEYS.map(key => [key, getPieceAssetUrl(setName, key)]))
}

export function getPieceSetLabel(setId, language = 'en') {
  const pieceSet = getPieceSetDefinition(setId)
  return language === 'ru' || language === 'vi' ? pieceSet.label : pieceSet.labelEn || pieceSet.label
}

// <img onError> handler: a set image that fails to load falls back to the classic cburnett piece (tried once per image).
export function handlePieceImageError(event, pieceKey) {
  const image = event.currentTarget
  if (!image || image.dataset.pieceFallback === '1') return
  image.dataset.pieceFallback = '1'
  image.src = getPieceAssetUrl('cburnett', pieceKey)
}
