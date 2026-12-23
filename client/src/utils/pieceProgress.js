const DEFAULT_PROGRESS = Object.freeze({ puzzles: 0, botWins: 0, botWins1000Plus: 0, lessons: 0 })

function safeCount(value) {
  const count = Math.floor(Number(value) || 0)
  return Number.isFinite(count) ? Math.max(0, count) : 0
}

function storedProfile() {
  try {
    const profile = JSON.parse(localStorage.getItem('komaru_local_user') || 'null')
    return profile && typeof profile === 'object' ? profile : null
  } catch {
    return null
  }
}

function storedCount(key) {
  try { return safeCount(localStorage.getItem(key)) } catch { return 0 }
}

function storedIds(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]')
    if (Array.isArray(value)) return value.filter(id => id !== null && id !== undefined)
    if (value && typeof value === 'object') return Object.keys(value).filter(id => value[id])
    return []
  } catch {
    return []
  }
}

export function getPieceProgress(user = null) {
  const profile = user || storedProfile()
  const userId = profile?.id || 'guest'
  const puzzleIds = storedIds(`komaru_solved_puzzles:${userId}`)
  const lessonIds = storedIds(`komaru_completed_lessons:${userId}`)
  const profileStats = profile?.stats || {}
  return {
    puzzles: Math.max(safeCount(profile?.puzzlesSolved), storedCount(`komaru_puzzles_solved:${userId}`), puzzleIds.length),
    botWins: Math.max(safeCount(profileStats.botWins), storedCount(`komaru_bot_wins:${userId}`)),
    botWins1000Plus: Math.max(safeCount(profileStats.botWins1000Plus), storedCount(`komaru_bot_wins_1000_plus:${userId}`)),
    lessons: Math.max(safeCount(profile?.lessonsCompleted), safeCount(profileStats.lessonsCompleted), storedCount(`komaru_lessons_completed:${userId}`), lessonIds.length),
  }
}

export function readCompletedLessonIds(userId = 'guest') {
  return storedIds(`komaru_completed_lessons:${userId || 'guest'}`)
}

export function recordPieceBotWin(user, botRating) {
  const userId = user?.id || 'guest'
  const previous = getPieceProgress(user)
  const botWins = previous.botWins + 1
  const botWins1000Plus = previous.botWins1000Plus + (Number(botRating) >= 1000 ? 1 : 0)
  try {
    localStorage.setItem(`komaru_bot_wins:${userId}`, String(botWins))
    localStorage.setItem(`komaru_bot_wins_1000_plus:${userId}`, String(botWins1000Plus))
  } catch {}
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('komaru:piece-progress-change'))
  return { botWins, botWins1000Plus }
}

export function recordPieceLesson(user, lessonId) {
  const userId = user?.id || 'guest'
  const lessonIds = readCompletedLessonIds(userId)
  if (lessonIds.includes(lessonId)) return { added: false, lessonsCompleted: getPieceProgress(user).lessons }
  const nextIds = [...lessonIds, lessonId]
  const lessonsCompleted = Math.max(getPieceProgress(user).lessons + 1, nextIds.length)
  try {
    localStorage.setItem(`komaru_completed_lessons:${userId}`, JSON.stringify(nextIds))
    localStorage.setItem(`komaru_lessons_completed:${userId}`, String(lessonsCompleted))
  } catch {}
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('komaru:piece-progress-change'))
  return { added: true, lessonsCompleted }
}

export function emptyPieceProgress() {
  return { ...DEFAULT_PROGRESS }
}
