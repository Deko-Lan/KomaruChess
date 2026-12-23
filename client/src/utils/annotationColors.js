import { getKomaruWallet } from './komaruWallet.js'

export const ANNOTATION_COLORS = [
  { id: 'lichess-green', label: 'Зелёный Lichess', labelEn: 'Lichess green', color: '#15781B' },
  { id: 'accent', label: 'Акцент темы', labelEn: 'Theme accent', color: 'var(--komaru-accent)' },
  { id: 'orange', label: 'Оранжевый', labelEn: 'Orange', color: '#F59E0B' },
  { id: 'red', label: 'Красный', labelEn: 'Red', color: '#EF4444' },
  { id: 'cyan', label: 'Голубой', labelEn: 'Cyan', color: '#00B4D8' },
  { id: 'purple', label: 'Фиолетовый', labelEn: 'Purple', color: '#8B5CF6' },
  { id: 'glow-cyan', label: 'Неоновое голубое свечение', labelEn: 'Neon cyan glow', color: '#22D3EE', premium: true },
  { id: 'glow-magenta', label: 'Неоновое розовое свечение', labelEn: 'Neon magenta glow', color: '#F472B6', premium: true },
  { id: 'glow-emerald', label: 'Изумрудное свечение', labelEn: 'Emerald glow', color: '#34D399', premium: true },
  { id: 'glow-amber', label: 'Золотое свечение', labelEn: 'Amber glow', color: '#FBBF24', premium: true },
]

function currentProfile(profile) {
  if (profile) return profile
  try {
    const stored = JSON.parse(localStorage.getItem('komaru_local_user') || 'null')
    return stored && typeof stored === 'object' ? stored : null
  } catch {
    return null
  }
}

function isAnnotationColorAvailable(colorId, userId = null, profile = null) {
  const option = ANNOTATION_COLORS.find(item => item.id === colorId)
  if (!option) return false
  if (!option.premium) return true
  const user = currentProfile(profile)
  const wallet = getKomaruWallet(userId || user?.id || 'guest', user || {})
  return wallet.ownedItems.includes(`highlight:${colorId}`)
}

export function getSavedAnnotationColor(userId = null, profile = null) {
  try {
    const stored = localStorage.getItem('komaru_annotation_color')
    return isAnnotationColorAvailable(stored, userId, profile) ? stored : 'lichess-green'
  } catch {
    return 'lichess-green'
  }
}

export function getAnnotationColor(colorId) {
  return ANNOTATION_COLORS.find(item => item.id === colorId)?.color || ANNOTATION_COLORS[0].color
}

export function getAnnotationGlowColor(colorId) {
  const option = ANNOTATION_COLORS.find(item => item.id === colorId)
  return option?.premium ? option.color : 'transparent'
}

export function applyAnnotationColor(colorId, userId = null, profile = null) {
  const validId = isAnnotationColorAvailable(colorId, userId, profile) ? colorId : 'lichess-green'
  if (typeof document !== 'undefined') {
    const root = document.documentElement
    root.style.setProperty('--komaru-annotation-color', getAnnotationColor(validId))
    root.style.setProperty('--komaru-highlight-glow-color', getAnnotationGlowColor(validId))
  }
  return validId
}

export function saveAnnotationColor(colorId, profile = null) {
  const user = currentProfile(profile)
  const validId = isAnnotationColorAvailable(colorId, user?.id, user) ? colorId : 'lichess-green'
  try { localStorage.setItem('komaru_annotation_color', validId) } catch {}
  applyAnnotationColor(validId, user?.id, user)
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('komaru:annotation-color-change', { detail: validId }))
  return validId
}
