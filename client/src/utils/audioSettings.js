const AUDIO_ENABLED_KEY = 'komaru_sound_enabled'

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
