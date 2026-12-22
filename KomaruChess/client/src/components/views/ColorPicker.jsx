import { useState, useRef, useEffect, useCallback } from 'react'
import { Plus } from 'lucide-react'

// Basic color palette for the Paint-style picker
const BASIC_COLORS = [
  { code: '#00B4D8', label: 'Light Blue', rgb: '0, 180, 216' },
  { code: '#10B981', label: 'Emerald', rgb: '16, 185, 129' },
  { code: '#8B5CF6', label: 'Violet', rgb: '139, 92, 246' },
  { code: '#EC4899', label: 'Pink', rgb: '236, 72, 153' },
  { code: '#F97316', label: 'Orange', rgb: '249, 115, 22' },
  { code: '#EF4444', label: 'Red', rgb: '239, 68, 68' },
  { code: '#EAB308', label: 'Yellow', rgb: '234, 179, 8' },
  { code: '#3B82F6', label: 'Sky Blue', rgb: '59, 130, 246' },
]

const GRADIENT_STEPS = 9

const hueStops = Array.from({ length: GRADIENT_STEPS + 1 }, (_, i) => {
  const hue = (i / GRADIENT_STEPS) * 360
  return `hsl(${hue}, 80%, 55%)`
})

export function ColorPicker({ color, onChange, onSave, lang }) {
  const [selectedHue, setSelectedHue] = useState(220)
  const [selectedSaturation, setSelectedSaturation] = useState(0.8)
  const [selectedBrightness, setSelectedBrightness] = useState(1)
  const [customColors, setCustomColors] = useState(() => {
    try { return JSON.parse(localStorage.getItem('komaru_custom_colors') || '[]') } catch { return [] }
  })
  const [isAddingCustom, setIsAddingCustom] = useState(false)
  const colorDisplayRef = useRef(null)
  const saturationRef = useRef(null)
  const hueBarRef = useRef(null)
  const brightnessBarRef = useRef(null)

  // Initialize the color controls from the saved HEX value.
  useEffect(() => {
    const parsed = hexToHSL(color)
    if (parsed) {
      setSelectedHue(parsed.hue)
      setSelectedSaturation(parsed.saturation)
      setSelectedBrightness(parsed.brightness)
    }
  }, [color, hexToHSL])

  // Convert HSL to hex
  const hslToHex = useCallback((h, s, b) => {
    const h1 = h / 360
    const s1 = s
    const l1 = b

    let r, g, bz
    if (s1 === 0) {
      r = g = bz = Math.round(l1 * 255)
    } else {
      const hue2rgb = (p, q, t) => {
        if (t < 0) t += 1
        if (t > 1) t -= 1
        if (t < 1 / 6) return p + (q - p) * 6 * t
        if (t < 1 / 2) return q
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
        return p
      }
      const q = l1 < 0.5 ? l1 * (1 + s1) : l1 + s1 - l1 * s1
      const p = 2 * l1 - q
      r = Math.round(255 * hue2rgb(p, q, h1 + 1 / 3))
      g = Math.round(255 * hue2rgb(p, q, h1))
      bz = Math.round(255 * hue2rgb(p, q, h1 - 1 / 3))
    }

    return '#' + [r, g, bz]
      .map(x => {
        const h = x.toString(16)
        return h.length === 1 ? '0' + h : h
      })
      .join('')
  }, [])

  // Convert hex to HSL
  const hexToHSL = useCallback((hex) => {
    if (!hex.startsWith('#')) return null
    const cleanHex = hex.replace('#', '')
    if (cleanHex.length !== 6) return null

    const r = parseInt(cleanHex.substring(0, 2), 16) / 255
    const g = parseInt(cleanHex.substring(2, 4), 16) / 255
    const b = parseInt(cleanHex.substring(4, 6), 16) / 255

    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    let h, s, l = (max + min) / 2

    if (max === min) {
      h = 0
      s = 0
    } else {
      const d = max - min
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
      switch (max) {
        case r: h = (g - b) / d + (g < b ? 6 : 0); break
        case g: h = (b - r) / d + 2; break
        case b: h = (r - g) / d + 4; break
      }
      h /= 6
    }

    return {
      hue: Math.round(h * 360),
      saturation: s || 0,
      brightness: l,
    }
  }, [])

  // Parse color string to HSL components
  const parseColor = useCallback((colorStr) => {
    if (!colorStr) return null

    // Handle hex
    if (colorStr.startsWith('#')) {
      const hex = colorStr.replace('#', '')
      if (hex.length === 3) {
        return {
          r: parseInt(hex[0] + hex[0], 16),
          g: parseInt(hex[1] + hex[1], 16),
          b: parseInt(hex[2] + hex[2], 16),
        }
      }
      if (hex.length === 6) {
        return {
          r: parseInt(hex.substring(0, 2), 16),
          g: parseInt(hex.substring(2, 4), 16),
          b: parseInt(hex.substring(4, 6), 16),
        }
      }
      if (hex.length === 8) {
        return {
          r: parseInt(hex.substring(0, 2), 16),
          g: parseInt(hex.substring(2, 4), 16),
          b: parseInt(hex.substring(4, 6), 16),
          alpha: parseInt(hex.substring(6, 8), 16) / 255,
        }
      }
    }

    // Handle rgb/rgba
    const rgbMatch = colorStr.match(/rgba?\((\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\)/)
    if (rgbMatch) {
      const alpha = rgbMatch[4] !== undefined ? parseFloat(rgbMatch[4]) : 1
      const r = parseInt(rgbMatch[1]) / 255
      const g = parseInt(rgbMatch[2]) / 255
      const b = parseInt(rgbMatch[3]) / 255
      const a = rgbMatch[4] ? parseFloat(rgbMatch[4]) : 1

      // Convert to HSL
      const max = Math.max(r, g, b)
      const min = Math.min(r, g, b)
      let h, s, l = (max + min) / 2

      if (max === min) {
        h = 0
        s = 0
      } else {
        const d = max - min
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
        switch (max) {
          case r: h = (g - b) / d + (g < b ? 6 : 0); break
          case g: h = (b - r) / d + 2; break
          case b: h = (r - g) / d + 4; break
        }
        h /= 6
      }

      return {
        hue: Math.round(h * 360),
        saturation: s,
        brightness: l,
        alpha,
      }
    }

    return null
  }, [])

  // Get current color as hex
  const currentHex = hslToHex(selectedHue, selectedSaturation, selectedBrightness)

  // Handle hue bar click
  const handleHueBarClick = useCallback((e) => {
    if (!hueBarRef.current) return
    const rect = hueBarRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const hue = (x / rect.width) * 360
    setSelectedHue(hue)
    const hex = hslToHex(hue, selectedSaturation, selectedBrightness)
    onChange(hex)
  }, [selectedSaturation, selectedBrightness, hslToHex, onChange])

  // Handle saturation/brightness square click
  const handleSaturationClick = useCallback((e) => {
    if (!saturationRef.current) return
    const rect = saturationRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    const relX = Math.max(0, Math.min(1, x / rect.width))
    const relY = Math.max(0, Math.min(1, y / rect.height))
    const saturation = 1 - relY
    const brightness = relX
    setSelectedSaturation(saturation)
    setSelectedBrightness(brightness)
    const hex = hslToHex(selectedHue, saturation, brightness)
    onChange(hex)
  }, [selectedHue, hslToHex, onChange])

  // Handle brightness bar click
  const handleBrightnessClick = useCallback((e) => {
    if (!brightnessBarRef.current) return
    const rect = brightnessBarRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const brightness = Math.max(0.08, Math.min(0.95, x / rect.width))
    setSelectedBrightness(brightness)
    onChange(hslToHex(selectedHue, selectedSaturation, brightness))
  }, [selectedHue, selectedSaturation, hslToHex, onChange])

  // Save the current color
  const handleSave = useCallback(() => {
    const hex = currentHex
    onSave(hex)
    setIsAddingCustom(true)
    // Add to custom colors
    setCustomColors(prev => {
      if (prev.some(c => c.code === hex)) return prev
      const updated = [...prev, { code: hex }].slice(-8)
      localStorage.setItem('komaru_custom_colors', JSON.stringify(updated))
      return updated
    })
    setIsAddingCustom(false)
  }, [currentHex, onSave, onChange])

  // Handle hex input change
  const handleHexChange = useCallback((e) => {
    let hex = e.target.value
    if (!hex.startsWith('#')) hex = '#' + hex
    if (hex.length === 7 && /^#[0-9a-f]{6}$/i.test(hex)) {
      const hsl = hexToHSL(hex)
      if (hsl) {
        setSelectedHue(hsl.hue)
        setSelectedSaturation(hsl.saturation)
        setSelectedBrightness(hsl.brightness)
        onChange(hex.toUpperCase())
      }
    }
  }, [hexToHSL, onChange])

  const handleRGBChange = useCallback((channel, value) => {
    const rgb = hexToRGB(currentHex)
    rgb[channel] = Math.max(0, Math.min(255, Number(value) || 0))
    const hex = `#${[rgb.r, rgb.g, rgb.b].map(component => component.toString(16).padStart(2, '0')).join('')}`.toUpperCase()
    const hsl = hexToHSL(hex)
    if (hsl) {
      setSelectedHue(hsl.hue)
      setSelectedSaturation(hsl.saturation)
      setSelectedBrightness(hsl.brightness)
      onChange(hex)
    }
  }, [currentHex, hexToHSL, onChange])

  // Handle hue input change
  const handleHueInputChange = useCallback((e) => {
    const hue = Math.max(0, Math.min(360, parseInt(e.target.value) || 0))
    setSelectedHue(hue)
    const hex = hslToHex(hue, selectedSaturation, selectedBrightness)
    onChange(hex)
  }, [selectedSaturation, selectedBrightness, hslToHex, onChange])

  const currentColor = currentHex
  const currentRGB = hexToRGB(currentHex)

  return (
    <div className="w-full max-w-lg">
      {/* Color display area */}
      <div className="relative flex flex-col items-center gap-4 py-6">
        {/* Main color circle */}
        <div
          ref={colorDisplayRef}
          className="relative w-32 h-32 rounded-full flex items-center justify-center"
          style={{
            background: `linear-gradient(135deg, hsl(${selectedHue}, 80%, 55%), hsl(${selectedHue}, 30%, 30%))`,
            border: `4px solid ${currentColor}`,
          }}
        >
          <div
            className="absolute -inset-2 rounded-full opacity-20"
            style={{
              background: `conic-gradient(from ${selectedHue}deg, ${hueStops.join(', ')})`,
            }}
          />
          <span className="text-2xl font-bold text-komaru-text">
            {currentColor}
          </span>
        </div>

        {/* Hue gradient bar */}
        <div
          ref={hueBarRef}
          className="w-full h-6 rounded-full cursor-pointer"
          onClick={handleHueBarClick}
          style={{
            background: `linear-gradient(to right, ${hueStops.join(', ')})`,
          }}
        >
          {/* Hue indicator */}
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white border-2 border-komaru-border shadow-lg pointer-events-none"
            style={{
              left: (selectedHue / 360) * 100 + '%',
              top: '50%',
            }}
          />
        </div>

        {/* Saturation/Brightness square */}
        <div className="relative w-48 h-48 rounded-lg overflow-hidden cursor-crosshair" onClick={handleSaturationClick}>
          <div
            ref={saturationRef}
            className="absolute inset-0"
            style={{
              background: `hsl(${selectedHue}, 100%, 50%)`,
            }}
          >
            <div
              className="absolute inset-0"
              style={{
                background: 'linear-gradient(to right, white, transparent)',
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                background: 'linear-gradient(to top, black, transparent)',
              }}
            />
          </div>
          {/* Indicator */}
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 border-white shadow-lg pointer-events-none"
            style={{
              left: selectedBrightness * 100 + '%',
              top: (1 - selectedSaturation) * 100 + '%',
            }}
          />
        </div>

        {/* Brightness slider */}
        <div
          ref={brightnessBarRef}
          className="relative w-full h-5 rounded-full cursor-pointer mt-2 border border-komaru-border"
          onClick={handleBrightnessClick}
          aria-label="Яркость цвета"
          style={{ background: `linear-gradient(to right, #111, hsl(${selectedHue}, ${selectedSaturation * 100}%, 50%), #fff)` }}
        >
          <div className="absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white border-2 border-komaru-border shadow-lg pointer-events-none" style={{ left: `${selectedBrightness * 100}%`, top: '50%' }} />
        </div>

        {/* Basic color palette */}
        <div className="grid grid-cols-4 gap-2 mb-4">
          {BASIC_COLORS.map((c, idx) => (
            <button
              key={idx}
              onClick={() => {
                const hsl = hexToHSL(c.code)
                if (hsl) {
                  setSelectedHue(hsl.hue)
                  setSelectedSaturation(hsl.saturation)
                  setSelectedBrightness(hsl.brightness)
                }
                onChange(c.code)
              }}
              className={`w-10 h-10 rounded-full transition-all duration-150 ${
                currentColor === c.code
                  ? 'border-2 border-komaru-accent shadow-lg shadow-komaru-accent/30'
                  : 'border-transparent hover:scale-110'
              }`}
              style={{ backgroundColor: c.code }}
              title={c.label}
            />
          ))}
        </div>

        {/* Custom colors section */}
        {(customColors.length > 0 || isAddingCustom) && (
          <div className="grid grid-cols-4 gap-2 mb-4">
            {customColors.map((c, idx) => (
              <button
                key={idx}
                onClick={() => {
                  const hsl = hexToHSL(c.code)
                  if (hsl) {
                    setSelectedHue(hsl.hue)
                    setSelectedSaturation(hsl.saturation)
                    setSelectedBrightness(hsl.brightness)
                  }
                  onChange(c.code)
                }}
                className={`w-10 h-10 rounded-full transition-all duration-150 ${
                  currentColor === c.code
                    ? 'border-2 border-komaru-accent shadow-lg shadow-komaru-accent/30'
                    : 'border-transparent hover:scale-110'
                }`}
                style={{ backgroundColor: c.code }}
              />
            ))}
            <button
              onClick={() => setIsAddingCustom(true)}
              className="w-10 h-10 rounded-full border-2 border-komaru-accent/50 hover:border-komaru-accent transition-colors flex items-center justify-center"
            >
              <Plus className="w-5 h-5 text-komaru-accent" />
            </button>
          </div>
        )}

        {/* HEX and RGB inputs */}
        <div className="flex gap-2 mb-4 w-full max-w-xs">
          <input type="text" value={currentColor} onChange={handleHexChange} className="w-full px-3 py-2 rounded-lg border border-komaru-border text-sm focus:outline-none focus:ring-2 focus:ring-komaru-accent" placeholder="#RRGGBB" aria-label="HEX" />
        </div>
        <div className="grid grid-cols-3 gap-2 mb-4 w-full max-w-xs">
          {['r', 'g', 'b'].map(channel => <label key={channel} className="text-xs text-komaru-textMuted uppercase">{channel}<input type="number" min="0" max="255" value={currentRGB[channel]} onChange={event => handleRGBChange(channel, event.target.value)} className="mt-1 w-full px-2 py-2 rounded-lg border border-komaru-border text-sm text-komaru-text bg-komaru-bg" /></label>)}
        </div>

        {/* Save and Cancel buttons */}
        <div className="flex gap-3 pt-4">
          <button
            onClick={handleSave}
            className="flex-1 px-4 py-2 rounded-lg bg-komaru-accent text-white font-medium hover:bg-komaru-accentDark transition-colors"
          >
            {lang === 'ru' ? 'Сохранить' : lang === 'vi' ? 'Lưu' : 'Save'}
          </button>
          <button
            onClick={() => {
              // Reset to default blue
              onSave('#00B4D8')
              setSelectedHue(220)
              setSelectedSaturation(0.8)
              setSelectedBrightness(1)
            }}
            className="flex-1 px-4 py-2 rounded-lg border border-komaru-border text-komaru-text hover:bg-komaru-bg transition-colors"
          >
            {lang === 'ru' ? 'Сброс' : lang === 'vi' ? 'Đặt lại' : 'Reset'}
          </button>
        </div>
      </div>
    </div>
  )
}

// Helper to convert hex to RGB
function hexToRGB(hex) {
  if (!hex.startsWith('#')) return { r: 0, g: 0, b: 0 }
  const cleanHex = hex.replace('#', '')
  if (cleanHex.length !== 6) return { r: 0, g: 0, b: 0 }
  return {
    r: parseInt(cleanHex.substring(0, 2), 16),
    g: parseInt(cleanHex.substring(2, 4), 16),
    b: parseInt(cleanHex.substring(4, 6), 16),
  }
}