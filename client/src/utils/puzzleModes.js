export const SOLO_CAPTURE_LIMIT = 2
export const SURVIVAL_MISTAKE_LIMIT = 3
export const RUSH_MODE_IDS = ['three', 'five', 'survival']

export function getRushDurationSeconds(mode) {
  if (mode === 'three') return 180
  if (mode === 'five') return 300
  return 0
}

export function survivalRunIsOver(mistakes) {
  return Number(mistakes) >= SURVIVAL_MISTAKE_LIMIT
}

const userScope = (userId) => encodeURIComponent(String(userId || 'guest'))
const pad2 = (value) => String(value).padStart(2, '0')

export function getLocalDateKey(date = new Date()) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function getDailyPuzzleForDate(dateKey, puzzles) {
  if (!Array.isArray(puzzles) || puzzles.length === 0) return null
  let hash = 2166136261
  for (const character of String(dateKey)) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619)
  }
  return puzzles[(hash >>> 0) % puzzles.length]
}

export function dailyPuzzleStorageKey(userId, dateKey) {
  return `komaru_daily_puzzle_v1:${userScope(userId)}:${dateKey}`
}

export function readDailyPuzzleRecord(userId, dateKey) {
  if (typeof localStorage === 'undefined') return { solved: false, hadWrongMove: false }
  try {
    const value = JSON.parse(localStorage.getItem(dailyPuzzleStorageKey(userId, dateKey)) || 'null')
    return { solved: value?.solved === true, hadWrongMove: value?.hadWrongMove === true }
  } catch {
    return { solved: false, hadWrongMove: false }
  }
}

export function writeDailyPuzzleRecord(userId, dateKey, record) {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(dailyPuzzleStorageKey(userId, dateKey), JSON.stringify({
      solved: record?.solved === true,
      hadWrongMove: record?.hadWrongMove === true,
    }))
  } catch {}
}

export function rushHighScoreStorageKey(userId) {
  return `komaru_puzzle_rush_scores_v1:${userScope(userId)}`
}

function normalizeRushScores(value = {}) {
  return Object.fromEntries(RUSH_MODE_IDS.map((mode) => {
    const score = Number(value[mode])
    return [mode, Number.isSafeInteger(score) ? Math.max(0, score) : 0]
  }))
}

export function readRushHighScores(userId) {
  const empty = normalizeRushScores()
  if (typeof localStorage === 'undefined') return empty
  try {
    const stored = JSON.parse(localStorage.getItem(rushHighScoreStorageKey(userId)) || 'null')
    return normalizeRushScores(stored?.scores || stored || empty)
  } catch {
    return empty
  }
}

export function writeRushHighScores(userId, scores) {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(rushHighScoreStorageKey(userId), JSON.stringify({
      version: 1,
      scores: normalizeRushScores(scores),
    }))
  } catch {}
}

function soloProgressStorageKey(userId) {
  return `komaru_solo_chess_levels_v1:${userScope(userId)}`
}

export function readCompletedSoloLevels(userId) {
  if (typeof localStorage === 'undefined') return []
  try {
    const value = JSON.parse(localStorage.getItem(soloProgressStorageKey(userId)) || '[]')
    return Array.isArray(value) ? [...new Set(value.filter((id) => typeof id === 'string'))] : []
  } catch {
    return []
  }
}

export function writeCompletedSoloLevels(userId, levelIds) {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(soloProgressStorageKey(userId), JSON.stringify([...new Set(levelIds)]))
  } catch {}
}

function squarePosition(square) {
  if (typeof square !== 'string' || !/^[a-h][1-8]$/.test(square)) return null
  return { row: 8 - Number(square[1]), column: square.charCodeAt(0) - 97 }
}

function squareAt(row, column) {
  return `${String.fromCharCode(97 + column)}${8 - row}`
}

function isPathClear(pieces, from, to) {
  const rowStep = Math.sign(to.row - from.row)
  const columnStep = Math.sign(to.column - from.column)
  let row = from.row + rowStep
  let column = from.column + columnStep
  while (row !== to.row || column !== to.column) {
    const square = squareAt(row, column)
    if (pieces.some((piece) => piece.square === square)) return false
    row += rowStep
    column += columnStep
  }
  return true
}

export function canSoloPieceCapture(pieces, captureCounts, movingPieceId, targetPieceId) {
  const moving = pieces.find((piece) => piece.id === movingPieceId)
  const target = pieces.find((piece) => piece.id === targetPieceId)
  if (!moving || !target || moving.id === target.id || moving.color === target.color || target.type === 'k') return false
  if ((Number(captureCounts[moving.id]) || 0) >= SOLO_CAPTURE_LIMIT) return false

  const from = squarePosition(moving.square)
  const to = squarePosition(target.square)
  if (!from || !to) return false
  const rowDelta = to.row - from.row
  const columnDelta = to.column - from.column
  const absRow = Math.abs(rowDelta)
  const absColumn = Math.abs(columnDelta)
  let validGeometry = false

  switch (moving.type) {
    case 'k':
      validGeometry = Math.max(absRow, absColumn) === 1
      break
    case 'q':
      validGeometry = rowDelta === 0 || columnDelta === 0 || absRow === absColumn
      break
    case 'r':
      validGeometry = rowDelta === 0 || columnDelta === 0
      break
    case 'b':
      validGeometry = absRow === absColumn
      break
    case 'n':
      validGeometry = (absRow === 2 && absColumn === 1) || (absRow === 1 && absColumn === 2)
      break
    case 'p':
      validGeometry = absColumn === 1 && rowDelta === (moving.color === 'w' ? -1 : 1)
      break
    default:
      return false
  }

  if (!validGeometry) return false
  if (['q', 'r', 'b'].includes(moving.type) && !isPathClear(pieces, from, to)) return false
  return true
}

export function findSoloCaptureTargets(pieces, captureCounts, movingPieceId) {
  return pieces
    .filter((piece) => piece.id !== movingPieceId)
    .filter((piece) => canSoloPieceCapture(pieces, captureCounts, movingPieceId, piece.id))
    .map((piece) => piece.id)
}

export function applySoloCapture(pieces, captureCounts, movingPieceId, targetPieceId) {
  if (!canSoloPieceCapture(pieces, captureCounts, movingPieceId, targetPieceId)) return null
  const target = pieces.find((piece) => piece.id === targetPieceId)
  const nextPieces = pieces
    .filter((piece) => piece.id !== targetPieceId)
    .map((piece) => piece.id === movingPieceId ? { ...piece, square: target.square } : piece)
  const nextCaptureCounts = {
    ...captureCounts,
    [movingPieceId]: (Number(captureCounts[movingPieceId]) || 0) + 1,
  }
  return { pieces: nextPieces, captureCounts: nextCaptureCounts, captured: target }
}

export function remainingSoloCaptures(captureCounts, pieceId) {
  return Math.max(0, SOLO_CAPTURE_LIMIT - (Number(captureCounts[pieceId]) || 0))
}
