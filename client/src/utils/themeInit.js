// Theme initialization - apply saved color theme from localStorage
export function adjustColorBrightness(hex, factor) {
  const num = parseInt(hex.replace('#', ''), 16)
  const amt = Math.round(255 * factor)
  const r = Math.min(255, Math.max(0, ((num >> 16) & 0xff) * amt / 255))
  const g = Math.min(255, Math.max(0, (((num >> 8) & 0xff) * amt / 255)))
  const b = Math.min(255, Math.max(0, ((num & 0xff) * amt / 255)))
  return `rgb(${r}, ${g}, ${b})`
}

export function applySavedColorTheme() {
  const savedColor = localStorage.getItem('komaru_accent_color')
  if (savedColor) {
    const root = document.documentElement
    root.style.setProperty('--accent-primary', savedColor)
    root.style.setProperty('--accent-hover', adjustColorBrightness(savedColor, 1.5))
    root.style.setProperty('--accent-soft', adjustColorBrightness(savedColor, 0.8))
    const isDark = root.getAttribute('data-theme') === 'dark'
    root.style.setProperty('--board-dark', isDark ? adjustColorBrightness(savedColor, 0.6) : '#0284C7')
    root.style.setProperty('--board-light', isDark ? '#E0F2FE' : adjustColorBrightness(savedColor, 0.95))

    // Also update komaru- prefix variables for consistency
    const channels = (value) => {
      if (value.startsWith('rgb')) return (value.match(/[\d.]+/g) || []).slice(0, 3).map(channel => Math.round(Number(channel))).join(' ')
      const number = Number.parseInt(value.replace('#', ''), 16)
      return `${(number >> 16) & 255} ${(number >> 8) & 255} ${number & 255}`
    }
    const accentHover = adjustColorBrightness(savedColor, 1.5)
    const accentLight = adjustColorBrightness(savedColor, 0.8)
    const accentDark = isDark ? adjustColorBrightness(savedColor, 0.6) : '#0284C7'
    root.style.setProperty('--komaru-accent', savedColor)
    root.style.setProperty('--komaru-accent-rgb', channels(savedColor))
    root.style.setProperty('--komaru-accent-hover', accentHover)
    root.style.setProperty('--komaru-accent-hover-rgb', channels(accentHover))
    root.style.setProperty('--komaru-accent-light', accentLight)
    root.style.setProperty('--komaru-accent-light-rgb', channels(accentLight))
    root.style.setProperty('--komaru-accent-dark', accentDark)
    root.style.setProperty('--komaru-accent-dark-rgb', channels(accentDark))
    root.style.setProperty('--komaru-btn-primary-bg', savedColor)
    root.style.setProperty('--komaru-btn-primary-hover', adjustColorBrightness(savedColor, 1.5))
    root.style.setProperty('--komaru-btn-outline-border', savedColor)
    root.style.setProperty('--komaru-btn-outline-text', savedColor)
    root.style.setProperty('--komaru-btn-outline-hover-bg', adjustColorBrightness(savedColor, 0.8))
  }
}

// Initialize on DOMContentLoaded
if (typeof window !== 'undefined') {
  document.addEventListener('DOMContentLoaded', applySavedColorTheme)
}