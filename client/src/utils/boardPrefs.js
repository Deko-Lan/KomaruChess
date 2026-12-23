// Board display preferences shared by Settings and ChessBoard.
const COORDS_KEY = 'komaru_coords_position'
const HIGHLIGHT_KEY = 'komaru_highlight_last_move'

export function readBoardPrefs() {
  try {
    return {
      coordsOutside: localStorage.getItem(COORDS_KEY) === 'outside',
      highlightLast: localStorage.getItem(HIGHLIGHT_KEY) !== 'false',
    }
  } catch {
    return { coordsOutside: false, highlightLast: true }
  }
}

export function saveBoardPrefs({ coordsOutside, highlightLast }) {
  try {
    localStorage.setItem(COORDS_KEY, coordsOutside ? 'outside' : 'inside')
    localStorage.setItem(HIGHLIGHT_KEY, highlightLast ? 'true' : 'false')
  } catch {}
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('komaru:board-prefs-change'))
  return { coordsOutside: !!coordsOutside, highlightLast: !!highlightLast }
}
