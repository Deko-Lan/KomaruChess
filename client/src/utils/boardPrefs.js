// Board display preferences shared by Settings and ChessBoard (all stored in localStorage).
const KEYS = {
  coordsOutside: 'komaru_coords_position',
  highlightLast: 'komaru_highlight_last_move',
  arrowWidth: 'komaru_arrow_width',
  highlightStyle: 'komaru_highlight_style',
}
export const ARROW_WIDTHS = { thin: 0.6, normal: 1, thick: 1.5 }

export function readBoardPrefs() {
  const defaults = { coordsOutside: false, highlightLast: true, arrowWidth: 'normal', highlightStyle: 'fill' }
  try {
    const arrowWidth = localStorage.getItem(KEYS.arrowWidth)
    const highlightStyle = localStorage.getItem(KEYS.highlightStyle)
    return {
      coordsOutside: localStorage.getItem(KEYS.coordsOutside) === 'outside',
      highlightLast: localStorage.getItem(KEYS.highlightLast) !== 'false',
      arrowWidth: arrowWidth in ARROW_WIDTHS ? arrowWidth : 'normal',
      highlightStyle: highlightStyle === 'outline' ? 'outline' : 'fill',
    }
  } catch {
    return defaults
  }
}

// Merges the given fields into the stored preferences and notifies every open board.
export function saveBoardPrefs(partial) {
  const next = { ...readBoardPrefs(), ...partial }
  try {
    localStorage.setItem(KEYS.coordsOutside, next.coordsOutside ? 'outside' : 'inside')
    localStorage.setItem(KEYS.highlightLast, next.highlightLast ? 'true' : 'false')
    localStorage.setItem(KEYS.arrowWidth, next.arrowWidth)
    localStorage.setItem(KEYS.highlightStyle, next.highlightStyle)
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
