// Interface font presets. Applied globally through the --font-family CSS variable.
export const FONT_STORAGE_KEY = 'komaru_font'

export const FONT_DEFINITIONS = {
  standard: {
    label: 'Стандартный',
    labelEn: 'Standard (Inter / Manrope)',
    hint: 'Чистый современный sans-serif',
    fonts: ["'Inter'", "'Manrope'", 'system-ui', '-apple-system', 'sans-serif'],
  },
  pixel: {
    label: 'Пиксельный',
    labelEn: 'Pixel (Press Start 2P)',
    hint: 'Ретро-игровой стиль',
    fonts: ["'Press Start 2P'", "'Silkscreen'", 'monospace'],
  },
  bold: {
    label: 'Жирный',
    labelEn: 'Bold Sans',
    hint: 'Плотный выразительный sans-serif',
    fonts: ["'Manrope'", "'Inter'", 'system-ui', 'sans-serif'],
    weight: 700,
  },
  serif: {
    label: 'С засечками',
    labelEn: 'Serif',
    hint: 'Классический книжный шрифт',
    fonts: ["'Merriweather'", "'Georgia'", "'Times New Roman'", 'serif'],
  },
  italic: {
    label: 'Курсивный',
    labelEn: 'Italic',
    hint: 'Наклонный акцентный шрифт',
    fonts: ["'Inter'", "'Manrope'", 'system-ui', 'sans-serif'],
    italic: true,
  },
  monospace: {
    label: 'Моноширинный',
    labelEn: 'Monospace',
    hint: 'Технический шрифт равной ширины',
    fonts: ["'JetBrains Mono'", "'Fira Mono'", "'Courier New'", 'monospace'],
  },
  script: {
    label: 'Рукописный',
    labelEn: 'Script',
    hint: 'Каллиграфический рукописный стиль',
    fonts: ["'Kaushan Script'", "'Segoe Script'", 'cursive'],
  },
}

export function getSavedFont() {
  try {
    const saved = localStorage.getItem(FONT_STORAGE_KEY)
    return saved && FONT_DEFINITIONS[saved] ? saved : 'standard'
  } catch {
    return 'standard'
  }
}

export function applyFont(fontKey) {
  const key = FONT_DEFINITIONS[fontKey] ? fontKey : 'standard'
  const def = FONT_DEFINITIONS[key]
  if (typeof document === 'undefined') return key
  const root = document.documentElement
  root.style.setProperty('--font-family', def.fonts.join(', '))
  root.style.setProperty('--font-weight-interface', def.weight ? String(def.weight) : '400')
  root.style.setProperty('--font-style-interface', def.italic ? 'italic' : 'normal')
  root.dataset.font = key
  if (document.body) {
    document.body.style.fontFamily = def.fonts.join(', ')
    document.body.style.fontStyle = def.italic ? 'italic' : 'normal'
  }
  return key
}

export function saveFont(fontKey) {
  const key = applyFont(fontKey)
  try { localStorage.setItem(FONT_STORAGE_KEY, key) } catch {}
  try { window.dispatchEvent(new CustomEvent('komaru:font-change', { detail: key })) } catch {}
  return key
}
