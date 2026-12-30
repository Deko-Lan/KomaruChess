/**
 * 16-stage (0-15) streak flame with a white pawn inside.
 * Stage 0 is inactive; stages 1-15 light up from 3 days, with special colours
 * at 700+ (purple), 800+ (teal-magenta), 900+ (mint-gold) and 1000+ (emerald).
 */
export const STREAK_STAGES = [
  { stage: 0, minDays: 0, color: '#64748B', secondary: '#475569', label: 'Нет серии' },
  { stage: 1, minDays: 3, color: '#FACC15', secondary: '#FDE047', label: 'Жёлтый' },
  { stage: 2, minDays: 5, color: '#F59E0B', secondary: '#FCD34D', label: 'Золотистый' },
  { stage: 3, minDays: 7, color: '#FDBA74', secondary: '#FED7AA', label: 'Персиковый' },
  { stage: 4, minDays: 14, color: '#F97316', secondary: '#FB923C', label: 'Оранжевый' },
  { stage: 5, minDays: 30, color: '#EA580C', secondary: '#FB923C', label: 'Тёмно-оранжевый' },
  { stage: 6, minDays: 45, color: '#DC2626', secondary: '#F87171', label: 'Багровый' },
  { stage: 7, minDays: 60, color: '#EF4444', secondary: '#FCA5A5', label: 'Алый' },
  { stage: 8, minDays: 75, color: '#991B1B', secondary: '#DC2626', label: 'Тёмно-красный' },
  { stage: 9, minDays: 90, color: '#7F1D1D', secondary: '#B91C1C', label: 'Бордовый' },
  { stage: 10, minDays: 150, color: '#7C3AED', secondary: '#A78BFA', label: 'Фиолетовый' },
  { stage: 11, minDays: 300, color: '#8B5CF6', secondary: '#C4B5FD', label: 'Лиловый' },
  { stage: 12, minDays: 700, color: '#A855F7', secondary: '#E879F9', label: 'Пурпурный (700+)' },
  { stage: 13, minDays: 800, color: '#14B8A6', secondary: '#E879F9', label: 'Бирюзово-пурпурный (800+)' },
  { stage: 14, minDays: 900, color: '#5EEAD4', secondary: '#FDE047', label: 'Мятно-золотой (900+)' },
  { stage: 15, minDays: 1000, color: '#10B981', secondary: '#6EE7B7', label: 'Изумрудный (1000+)' },
]

export function getStreakStage(days = 0) {
  const value = Math.max(0, Number(days) || 0)
  let current = STREAK_STAGES[0]
  for (const entry of STREAK_STAGES) if (value >= entry.minDays) current = entry
  return current
}

export default function StreakFlame({ days = 0, size = 32, className = '' }) {
  const { stage, color, secondary, label } = getStreakStage(days)
  const inactive = stage === 0
  const gradientId = `streak-grad-${stage}`
  return (
    <div
      className={`streak-flame ${className}`}
      data-testid="streak-flame"
      data-stage={stage}
      data-days={days}
      title={days > 0 ? `Серия: ${days} дн. · ${label}` : 'Серия ещё не начата'}
      style={{ width: size, height: size, filter: inactive ? 'grayscale(1) opacity(.55)' : `drop-shadow(0 0 6px ${color}66)` }}
    >
      <svg viewBox="0 0 64 72" className="h-full w-full overflow-visible" role="img" aria-label={`Серия ${days} дней`}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor={color} />
            <stop offset="55%" stopColor={color} />
            <stop offset="100%" stopColor={secondary} />
          </linearGradient>
        </defs>
        <g className="flame-layer flame-outer">
          <path d="M32 2 C31 12 22 18 18 26 C14 33 13 40 16 47 C19 55 25 60 27 68 L37 68 C39 60 45 55 48 47 C51 40 50 33 46 26 C42 18 33 12 32 2 Z" fill={`url(#${gradientId})`} />
        </g>
        <g className="flame-layer flame-mid">
          <path d="M32 16 C30 23 24 27 22 33 C20 39 21 45 24 49 C26 52 29 53 30 58 L34 58 C35 53 38 52 40 49 C43 45 44 39 42 33 C40 27 34 23 32 16 Z" fill={secondary} opacity=".9" />
        </g>
        <g className="flame-layer flame-inner">
          <path d="M32 27 C30 31 27 34 27 39 C27 44 30 47 32 47 C34 47 37 44 37 39 C37 34 34 31 32 27 Z" fill="#FFFFFF" opacity=".35" />
        </g>
        {/* White pawn inside the flame */}
        <g className="peaceful-pawn" fill="#FFFFFF" stroke="rgba(15,23,42,.28)" strokeWidth="1.1" strokeLinejoin="round">
          <circle cx="32" cy="35" r="5.2" />
          <path d="M28 40 L36 40 L38.5 50 L25.5 50 Z" />
          <rect x="23.5" y="50.5" width="17" height="4.2" rx="2" />
        </g>
      </svg>
    </div>
  )
}
