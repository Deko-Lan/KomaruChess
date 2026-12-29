import { Flame } from 'lucide-react'

/**
 * 16-step streak flame widget with white pawn inside.
 * Accepts `days` prop for the current streak length.
 * Colors follow Chess.com 16-stage progression.
 */
export default function StreakFlame({ days = 0 }) {
  const stage = Math.max(3, Math.min(15, days))
  const isHot = days >= 3

  // Determine the active stage color
  const stageColors = {
    3: '#FACC15',   // Yellow
    4: '#F9A825',   // Peach
    5: '#F97316',   // Orange
    6: '#EA580C',   // Orange-red
    7: '#DC2626',   // Red
    8: '#991B1B',   // Bordo
    9: '#7F1D1D',   // Dark red
    10: '#06B6D4',  // Neon blue/purple (700+)
    11: '#8B5CF6',  // Purple
    12: '#EC4899',  // Pink/mauve (800+)
    13: '#14B8A6',  // Teal/mint (900+)
    14: '#059669',  // Emerald green (1000+)
    15: '#10B981',  // Green
  }

  const stageColor = stageColors[stage] || '#FACC15'

  return (
    <div className="streak-flame" title={days > 0 ? `Серия: ${days} дней` : undefined}>
      <svg viewBox="0 0 32 32" className="w-full h-full">
        {/* Base flame layers (8 layers for depth) */}
        <g className="flame-layer layer-1">
          <path d="M16 2 C8 2 3 7 3 15 C3 23 16 30 16 30 C29 30 32 23 32 15 C32 7 27 2 16 2 Z" />
        </g>
        <g className="flame-layer layer-2" fill="#FBBF24">
          <path d="M16 4 C8 4 3 9 3 17 C3 25 16 30 16 30 C29 25 32 17 32 9 C32 7 27 4 16 4 Z" />
        </g>
        <g className="flame-layer layer-3" fill="#F97316">
          <path d="M16 6 C8 6 3 11 3 19 C3 27 16 30 16 30 C29 27 32 19 32 11 C32 9 27 6 16 6 Z" />
        </g>
        <g className="flame-layer layer-4" fill="#EF4444">
          <path d="M16 8 C8 8 3 13 3 21 C3 31 16 32 16 32 C27 31 32 13 32 9 C32 11 27 8 16 8 Z" />
        </g>
        <g className="flame-layer layer-5" fill="#DC2626">
          <path d="M16 10 C8 10 3 15 3 23 C3 33 16 34 16 34 C25 33 32 15 32 11 C32 13 25 10 16 10 Z" />
        </g>
        <g className="flame-layer layer-6" fill="#BF1E45">
          <path d="M16 12 C8 12 3 17 3 25 C3 35 16 36 16 36 C23 35 32 17 32 13 C32 15 23 12 16 12 Z" />
        </g>
        <g className="flame-layer layer-7" fill="#EC4899">
          <path d="M16 14 C8 14 3 19 3 27 C3 37 16 38 16 38 C19 37 16 19 16 15 C13 17 16 15 13 13 C11 11 16 9 11 9 C9 7 12 7 9 7 C7 7 6 9 7 9 C6 11 7 13 7 11 C7 9 8 11 8 9 C8 7 9 7 9 9 C9 9 10 9 10 11 C10 13 11 13 11 15 C11 17 12 17 12 19 C12 21 13 21 13 23 C13 25 14 25 14 27 C14 29 15 29 15 31 C15 31 16 29 16 27 C16 25 17 25 17 23 C17 21 18 21 18 21 C18 19 19 19 19 17 C19 15 20 15 20 13 C20 9 21 9 21 7 C21 5 22 5 22 3 C22 1 23 1 23 1 Z" />
        </g>
        <g className="flame-layer layer-8" fill="#8B5CF6">
          <path d="M16 16 C8 16 3 21 3 31 C3 41 16 42 16 42 C23 41 32 27 32 23 C32 19 27 16 16 16 C15 16 14 18 13 16 C12 14 11 16 10 16 C9 14 8 16 7 16 C6 16 5 18 5 16 C5 14 6 12 7 10 C8 8 9 8 9 10 C9 10 10 10 10 12 C10 14 11 14 11 16 C11 18 12 18 12 20 C12 22 13 22 13 24 C13 26 14 26 14 28 C14 30 15 30 15 32 C15 34 16 34 16 36 C17 36 17 34 17 32 C16 30 15 30 15 28 C14 26 13 26 13 24 C13 22 12 22 12 20 C12 18 11 18 11 16 C10 16 9 16 8 16 C7 16 6 18 6 16 C6 14 7 12 8 10 C9 8 10 8 10 12 C10 14 11 14 11 16 C11 18 12 18 12 20 C12 22 13 22 13 24 C13 26 14 26 14 28 C14 30 15 30 15 32 C15 34 16 34 16 36 C17 36 17 34 17 32 C16 30 15 30 15 28 C14 26 13 26 13 24 C13 22 12 22 12 20 C12 20 11 20 11 18 C11 16 10 16 10 14 C9 12 8 12 8 10 C7 8 7 10 7 8 C6 6 6 8 6 6 Z" />
        </g>
        <g className="flame-layer layer-9">
          {/* Inner glow */}
          <circle cx="16" cy="16" r="6" fill="rgba(255,255,255,0.3)" />
        </g>
        <g className="flame-layer layer-10">
          {/* Highlight */}
          <circle cx="16" cy="10" r="2" fill="rgba(255,255,255,0.6)" />
        </g>
        {/* White pawn in the center */}
        <g className="peaceful-pawn">
          <circle cx="16" cy="16" r="3" fill="white" />
          <circle cx="16" cy="16" r="1.5" fill="#64748B" />
        </g>
      </svg>
    </div>
  )
}