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

const AUDIO_VOLUME_KEY = 'komaru_sound_volume'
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
  return value
}
