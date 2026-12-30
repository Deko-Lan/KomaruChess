import { useState, useEffect, useCallback, useRef } from 'react'

// Web fonts mapping - using Google Fonts and system fonts
const FONT_DEFINITIONS = {
  'standard': {
    name: 'Стандартный (Inter / Manrope)',
    description: 'Профессиональный сANS шрифт с хорошей читаемостью',
    fonts: ["'Inter'", "'Manrope'", 'system-ui', '-apple-system', 'sans-serif'],
    category: 'primary'
  },
  'pixel': {
    name: 'Пиксельный (Minecraft / Press Start 2P)',
    description: 'Реtro пиксель-шрифт для уникального вида',
    fonts: ["'Press Start 2P'", "'Silkscreen'", "'Minecraft'", 'cursive'],
    category: 'fun'
  },
  'bold': {
    name: 'Жирный (Bold Sans)',
    description: 'Крупный жирный sans-serif для максимальной читаемости',
    fonts: ["'Inter Bold'", "'Nunito Bold'", 'system-ui', '-apple-system', 'sans-serif'],
    category: 'primary'
  },
  'serif': {
    name: 'С засечками (Serif)',
    description: 'Классический с засечками для элегантного вида',
    fonts: ["'Merriweather'", "'EB Garamond'", 'serif', 'Georgia', 'Times New Roman'],
    category: 'elegant'
  },
  'italic': {
    name: 'Курсивный (Italic)',
    description: 'Наклонный стиль для акцентных элементов',
    fonts: ["'Inter Italic'", "'Cormorant Italic'", 'cursive', 'serif'],
    category: 'accent'
  },
  'monospace': {
    name: 'Моноширинный (Monospace)',
    description: 'Код-стиль шрифт для меню и интерфейса',
    fonts: ["'JetBrains Mono'", "'Fira Mono'", "'Courier New'", 'monospace'],
    category: 'technical'
  },
  'script': {
    name: 'Рукописный (Script)',
    description: 'Кириллический рукописный стиль',
    fonts: ["'Kaushan Script'", "'Playfair Display'", 'cursive', 'sans-serif'],
    category: 'decorative'
  }
}

export default function FontSelector({ onFontChange }) {
  const [selectedFont, setSelectedFont] = useState(() => {
    // Check localStorage first, then default
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('komaru_font')
      if (saved && FONT_DEFINITIONS[saved]) return saved
    }
    return 'standard'
  })

  const handleFontChange = useCallback((fontKey) => {
    setSelectedFont(fontKey)
    if (onFontChange) onFontChange(fontKey)
  }, [onFontChange])

  // Apply fonts to document
  useEffect(() => {
    const fontDef = FONT_DEFINITIONS[selectedFont]
    if (fontDef) {
      const fontFamily = fontDef.fonts.join(', ')
      document.documentElement.style.setProperty('--font-family', fontFamily)
      // Also set as inline style for immediate application
      document.body.style.fontFamily = fontFamily
      
      // Save to localStorage
      try {
        localStorage.setItem('komaru_font', selectedFont)
      } catch {}
    }
  }, [selectedFont])

  return null // We'll integrate this into Settings.jsx directly
}

// Export font definitions for use in Settings
export { FONT_DEFINITIONS }