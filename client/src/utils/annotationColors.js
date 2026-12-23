export const ANNOTATION_COLORS = [
  { id: 'lichess-green', label: 'Зелёный Lichess', labelEn: 'Lichess green', color: '#15781B' },
  { id: 'accent', label: 'Акцент темы', labelEn: 'Theme accent', color: 'var(--komaru-accent)' },
  { id: 'orange', label: 'Оранжевый', labelEn: 'Orange', color: '#F59E0B' },
  { id: 'red', label: 'Красный', labelEn: 'Red', color: '#EF4444' },
  { id: 'cyan', label: 'Голубой', labelEn: 'Cyan', color: '#00B4D8' },
  { id: 'purple', label: 'Фиолетовый', labelEn: 'Purple', color: '#8B5CF6' },
]

export function getSavedAnnotationColor() {
  try {
    const stored = localStorage.getItem('komaru_annotation_color')
    return ANNOTATION_COLORS.some(item => item.id === stored) ? stored : 'lichess-green'
  } catch {
    return 'lichess-green'
  }
}

export function getAnnotationColor(colorId) {
  return ANNOTATION_COLORS.find(item => item.id === colorId)?.color || ANNOTATION_COLORS[0].color
}

export function saveAnnotationColor(colorId) {
  const validId = ANNOTATION_COLORS.some(item => item.id === colorId) ? colorId : 'lichess-green'
  try { localStorage.setItem('komaru_annotation_color', validId) } catch {}
  if (typeof window !== 'undefined') {
    document.documentElement.style.setProperty('--komaru-annotation-color', getAnnotationColor(validId))
    window.dispatchEvent(new CustomEvent('komaru:annotation-color-change', { detail: validId }))
  }
  return validId
}
