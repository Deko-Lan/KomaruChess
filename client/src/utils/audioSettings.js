const AUDIO_ENABLED_KEY = 'komaru_sound_enabled'
const AUDIO_PREFS_KEY = 'komaru_audio_prefs'
const AUDIO_VOLUME_KEY = 'komaru_sound_volume'

export const SOUND_SLOTS = [
  { id: 'move', label: 'Ход', labelEn: 'Move', preview: '/sounds/chesss.mp3' },
  { id: 'capture', label: 'Взятие', labelEn: 'Capture', preview: '/sounds/chess-com-capture.mp3' },
  { id: 'check', label: 'Шах', labelEn: 'Check', preview: '/sounds/chess-com-check.mp3' },
  { id: 'search', label: 'Поиск партии', labelEn: 'Match found', preview: '/sounds/lichess-beep.mp3' },
  { id: 'lowTime', label: 'Мало времени', labelEn: 'Low time', preview: '/sounds/1650.mp3' },
]

// Every theme either points at bundled recordings or asks the audio engine to synthesize the style.
export const AUDIO_THEMES = [
  {
    id: 'komaru', label: 'Komaru', labelEn: 'Komaru', hint: 'Фирменный набор KomaruChess',
    files: {
      move: '/sounds/chesss.mp3', capture: '/sounds/chess-com-capture.mp3', check: '/sounds/chess-com-check.mp3',
      start: '/sounds/lichess-beep.mp3', search: '/sounds/lichess-beep.mp3', lowTime: '/sounds/1650.mp3',
    },
    synth: 'komaru',
  },
  {
    id: 'chesscom', label: 'Chess.com', labelEn: 'Chess.com', hint: 'Классические звуки Chess.com',
    files: {
      move: '/sounds/chesss.mp3', capture: '/sounds/chess-com-capture.mp3', check: '/sounds/chess-com-check.mp3',
      start: '/sounds/lichess-beep.mp3', search: '/sounds/lichess-beep.mp3', lowTime: '/sounds/1650.mp3',
    },
    synth: 'chesscom',
  },
  {
    id: 'lichess-wood', label: 'Lichess · дерево', labelEn: 'Lichess wood', hint: 'Глухой деревянный стук',
    files: { start: '/sounds/lichess-beep.mp3', search: '/sounds/lichess-beep.mp3', lowTime: '/sounds/1650.mp3' },
    synth: 'wood',
  },
  {
    id: 'soft-knock', label: 'Мягкий стук', labelEn: 'Soft knock', hint: 'Тихие аккуратные щелчки',
    files: null,
    synth: 'soft',
  },
  {
    id: 'tournament', label: 'Турнир', labelEn: 'Tournament', hint: 'Сигналы и деревянные ходы',
    files: {
      start: '/sounds/lichess-beep.mp3', search: '/sounds/lichess-beep.mp3', lowTime: '/sounds/1650.mp3',
      check: '/sounds/chess-com-check.mp3',
    },
    synth: 'tournament',
  },
  { id: 'mute', label: 'Без звука', labelEn: 'Mute', hint: 'Полная тишина', files: null, synth: 'mute', mute: true },
]

const DEFAULT_TOGGLES = { moveSounds: true, premoves: true, lowTime: true, notifications: true }

function defaultPrefs() {
  return { theme: 'komaru', custom: {}, toggles: { ...DEFAULT_TOGGLES } }
}

function normalizePrefs(raw) {
  const base = defaultPrefs()
  if (!raw || typeof raw !== 'object') return base
  const theme = AUDIO_THEMES.some(item => item.id === raw.theme) ? raw.theme : base.theme
  const custom = raw.custom && typeof raw.custom === 'object' ? { ...raw.custom } : {}
  const toggles = { ...base.toggles, ...(raw.toggles && typeof raw.toggles === 'object' ? raw.toggles : {}) }
  for (const key of Object.keys(DEFAULT_TOGGLES)) toggles[key] = toggles[key] !== false
  return { theme, custom, toggles }
}

export function getAudioPrefs() {
  try {
    return normalizePrefs(JSON.parse(localStorage.getItem(AUDIO_PREFS_KEY) || 'null'))
  } catch {
    return defaultPrefs()
  }
}

function persistPrefs(next) {
  try { localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify(next)) } catch {}
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('komaru:sound-change', { detail: next }))
  return next
}

export function saveAudioPrefs(partial = {}) {
  const current = getAudioPrefs()
  const next = normalizePrefs({
    ...current,
    ...partial,
    toggles: { ...current.toggles, ...(partial.toggles || {}) },
    custom: { ...current.custom, ...(partial.custom || {}) },
  })
  return persistPrefs(next)
}

export function saveAudioTheme(themeId) {
  return saveAudioPrefs({ theme: themeId })
}

export function saveAudioToggle(key, value) {
  return saveAudioPrefs({ toggles: { [key]: Boolean(value) } })
}

export function saveCustomSound(slot, dataUrl) {
  if (!slot) return getAudioPrefs()
  let custom = { ...getAudioPrefs().custom }
  if (dataUrl) custom[slot] = dataUrl
  else delete custom[slot]
  return saveAudioPrefs({ custom })
}

export function getAudioTheme(themeId) {
  return AUDIO_THEMES.find(item => item.id === themeId) || AUDIO_THEMES[0]
}

export function getSavedAudioEnabled() {
  try {
    return localStorage.getItem(AUDIO_ENABLED_KEY) !== 'false'
  } catch {
    return true
  }
}

export function saveAudioEnabled(enabled) {
  const value = Boolean(enabled)
  try { localStorage.setItem(AUDIO_ENABLED_KEY, String(value)) } catch {}
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('komaru:sound-change', { detail: value }))
  return value
}

// Master volume of all game sounds, 0..1 (default 1).
export function getSavedAudioVolume() {
  try {
    const stored = localStorage.getItem(AUDIO_VOLUME_KEY)
    const value = stored === null ? 1 : Number(stored)
    return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1
  } catch {
    return 1
  }
}
export function saveAudioVolume(volume) {
  const value = Math.min(1, Math.max(0, Number(volume) || 0))
  try { localStorage.setItem(AUDIO_VOLUME_KEY, String(value)) } catch {}
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('komaru:sound-change', { detail: { volume: value } }))
  return value
}
