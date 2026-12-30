import { useEffect, useState } from 'react'
import { Check, Type } from 'lucide-react'
import { FONT_DEFINITIONS, applyFont, getSavedFont, saveFont } from '../utils/fontSettings'

// Interface font picker. Applies instantly to the whole site and persists locally.
export default function FontSelector({ onFontChange, compact = false }) {
  const [selectedFont, setSelectedFont] = useState(getSavedFont)

  useEffect(() => { applyFont(getSavedFont()) }, [])

  const choose = (key) => {
    const next = saveFont(key)
    setSelectedFont(next)
    onFontChange?.(next)
  }

  return (
    <div data-testid="font-selector" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      {Object.entries(FONT_DEFINITIONS).map(([key, def]) => {
        const active = selectedFont === key
        return (
          <button
            key={key}
            type="button"
            data-testid={`font-option-${key}`}
            aria-pressed={active}
            onClick={() => choose(key)}
            className={`flex min-w-0 items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-all ${active ? 'border-komaru-accent bg-komaru-accent/10' : 'border-komaru-border bg-komaru-bg hover:border-komaru-accent/50'}`}
          >
            <span className="min-w-0">
              <span className="flex items-center gap-2 text-sm font-semibold text-komaru-text" style={{ fontFamily: def.fonts.join(', '), fontStyle: def.italic ? 'italic' : 'normal' }}>
                <Type className="h-4 w-4 shrink-0 text-komaru-accent" />
                {def.label}
              </span>
              {!compact && <span className="mt-0.5 block truncate text-xs text-komaru-textMuted">{def.hint}</span>}
            </span>
            {active && <Check className="h-4 w-4 shrink-0 text-komaru-accent" />}
          </button>
        )
      })}
    </div>
  )
}

export { FONT_DEFINITIONS }
