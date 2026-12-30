// Board display and gameplay preferences shared by Settings, ChessBoard and views (all stored in localStorage).
const KEYS = {
  coordsOutside: 'komaru_coords_position',
  highlightLast: 'komaru_highlight_last_move',
  arrowWidth: 'komaru_arrow_width',
  arrowColor: 'komaru_arrow_color',
  highlightStyle: 'komaru_highlight_style',
  animationSpeed: 'komaru_animation_speed',
  moveConfirmation: 'komaru_move_confirmation',
  autoQueen: 'komaru_auto_queen',
  premoves: 'komaru_premoves_enabled',
}
export const ARROW_WIDTHS = { thin: 0.6, normal: 1, thick: 1.5 }
export const ANIMATION_SPEEDS = { off: 1, fast: 140, normal: 220, slow: 340 }
export const BOARD_ARROW_COLORS = [
  { id: 'sky', color: '#38BDF8', label: 'Голубой' },
  { id: 'green', color: '#22C55E', label: 'Зелёный' },
  { id: 'orange', color: '#F97316', label: 'Оранжевый' },
  { id: 'red', color: '#EF4444', label: 'Красный' },
  { id: 'purple', color: '#A855F7', label: 'Фиолетовый' },
  { id: 'yellow', color: '#EAB308', label: 'Жёлтый' },
]

export function readBoardPrefs() {
  const defaults = {
    coordsOutside: false, coordsPosition: 'inside', highlightLast: true,
    arrowWidth: 'normal', arrowColor: '#38BDF8', highlightStyle: 'fill',
    animationSpeed: 'normal', moveConfirmation: false, autoQueen: true, premoves: true,
  }
  try {
    const arrowWidth = localStorage.getItem(KEYS.arrowWidth)
    const highlightStyle = localStorage.getItem(KEYS.highlightStyle)
    const coordsRaw = localStorage.getItem(KEYS.coordsOutside)
    const coordsPosition = ['inside', 'outside', 'hide'].includes(coordsRaw)
      ? coordsRaw
      : coordsRaw === 'true' ? 'outside' : 'inside'
    const speedRaw = localStorage.getItem(KEYS.animationSpeed)
    const arrowColor = localStorage.getItem(KEYS.arrowColor) || '#38BDF8'
    return {
      coordsOutside: coordsPosition === 'outside',
      coordsPosition,
      highlightLast: localStorage.getItem(KEYS.highlightLast) !== 'false',
      arrowWidth: arrowWidth in ARROW_WIDTHS ? arrowWidth : 'normal',
      arrowColor: /^#[0-9a-f]{6}$/i.test(arrowColor) ? arrowColor : '#38BDF8',
      highlightStyle: highlightStyle === 'outline' ? 'outline' : 'fill',
      animationSpeed: speedRaw in ANIMATION_SPEEDS ? speedRaw : 'normal',
      moveConfirmation: localStorage.getItem(KEYS.moveConfirmation) === 'true',
      autoQueen: localStorage.getItem(KEYS.autoQueen) !== 'false',
      premoves: localStorage.getItem(KEYS.premoves) !== 'false',
    }
  } catch {
    return defaults
  }
}

// Merges the given fields into the stored preferences and notifies every open board.
export function saveBoardPrefs(partial) {
  const next = { ...readBoardPrefs(), ...partial }
  if (partial.coordsOutside !== undefined && partial.coordsPosition === undefined) {
    next.coordsPosition = partial.coordsOutside ? 'outside' : 'inside'
  }
  if (partial.coordsPosition !== undefined) next.coordsOutside = partial.coordsPosition === 'outside'
  try {
    localStorage.setItem(KEYS.coordsOutside, next.coordsPosition)
    localStorage.setItem(KEYS.highlightLast, next.highlightLast ? 'true' : 'false')
    localStorage.setItem(KEYS.arrowWidth, next.arrowWidth)
    localStorage.setItem(KEYS.arrowColor, next.arrowColor)
    localStorage.setItem(KEYS.highlightStyle, next.highlightStyle)
    localStorage.setItem(KEYS.animationSpeed, next.animationSpeed)
    localStorage.setItem(KEYS.moveConfirmation, next.moveConfirmation ? 'true' : 'false')
    localStorage.setItem(KEYS.autoQueen, next.autoQueen ? 'true' : 'false')
    localStorage.setItem(KEYS.premoves, next.premoves ? 'true' : 'false')
  } catch {}
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('komaru:board-prefs-change'))
  return next
}

const TRANSITIONS_KEY = 'komaru_page_transitions'
export function readPageTransitions() {
  try { return localStorage.getItem(TRANSITIONS_KEY) !== 'false' } catch { return true }
}
// Turns the page fade on or off by toggling a class on <html>.
export function applyPageTransitions(enabled = readPageTransitions()) {
  if (typeof document !== 'undefined') document.documentElement.classList.toggle('komaru-no-transitions', !enabled)
}
export function savePageTransitions(enabled) {
  try { localStorage.setItem(TRANSITIONS_KEY, enabled ? 'true' : 'false') } catch {}
  applyPageTransitions(enabled)
  return !!enabled
}

// Board size preference: compact / standard / large (default) / maximal.
const SIZE_KEY = 'komaru_board_size'
export const BOARD_SIZES = ['compact', 'standard', 'large', 'maximal']
export const DEFAULT_BOARD_SIZE = 'large'
export function getBoardSize() {
  try {
    const value = localStorage.getItem(SIZE_KEY)
    return BOARD_SIZES.includes(value) ? value : DEFAULT_BOARD_SIZE
  } catch {
    return DEFAULT_BOARD_SIZE
  }
}
export function setBoardSize(size) {
  if (!BOARD_SIZES.includes(size)) return
  try { localStorage.setItem(SIZE_KEY, size) } catch {}
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('komaru:board-size-change'))
}
