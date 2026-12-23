// Local player history: the daily-visit streak and the archive of finished games.
const STREAK_KEY = 'komaru_day_streak_v1'
const ARCHIVE_KEY = 'komaru_game_archive_v1'
const MAX_ARCHIVE = 40

const dayNumber = (date = new Date()) => Math.floor((date.getTime() - date.getTimezoneOffset() * 60000) / 86400000)

function readJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback }
}

// Counts consecutive days with a visit. Call once per app open; repeated calls on the same day change nothing.
export function touchDayStreak(userId = 'guest', now = new Date()) {
  const all = readJson(STREAK_KEY, {})
  const today = dayNumber(now)
  const entry = all[userId] || { last: null, count: 0 }
  if (entry.last !== today) {
    entry.count = entry.last === today - 1 ? entry.count + 1 : 1
    entry.last = today
    all[userId] = entry
    try { localStorage.setItem(STREAK_KEY, JSON.stringify(all)) } catch {}
  }
  return entry.count
}

export function getGameArchive(userId = 'guest') {
  return readJson(ARCHIVE_KEY, {})[userId] || []
}

export function saveArchiveEntry(userId = 'guest', entry) {
  const all = readJson(ARCHIVE_KEY, {})
  const list = (all[userId] || []).filter(item => item.id !== entry.id)
  all[userId] = [entry, ...list].slice(0, MAX_ARCHIVE)
  try { localStorage.setItem(ARCHIVE_KEY, JSON.stringify(all)) } catch {}
  return all[userId]
}

export function updateArchiveEntry(userId = 'guest', id, patch) {
  const all = readJson(ARCHIVE_KEY, {})
  all[userId] = (all[userId] || []).map(item => item.id === id ? { ...item, ...patch } : item)
  try { localStorage.setItem(ARCHIVE_KEY, JSON.stringify(all)) } catch {}
}

export function openGameInAnalysis({ pgn, startFen, chess960 = false }) {
  try {
    sessionStorage.setItem('komaru_analysis_pgn', pgn)
    if (startFen) sessionStorage.setItem('komaru_analysis_start_fen', startFen)
    sessionStorage.setItem('komaru_analysis_chess960', chess960 ? 'true' : 'false')
    sessionStorage.removeItem('komaru_analysis_fen')
  } catch {}
}
