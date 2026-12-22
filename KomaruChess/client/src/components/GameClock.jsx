import { useState, useEffect, useRef, useCallback } from 'react'
import { AlertCircle, Clock } from 'lucide-react'

export const TIME_CONTROLS = [
  { id: 'bullet', label: 'Bullet', initial: 60, increment: 0 },
  { id: 'blitz', label: 'Blitz', initial: 180, increment: 2 },
  { id: 'rapid', label: 'Rapid', initial: 600, increment: 5 },
  { id: 'classical', label: 'Classical', initial: 1800, increment: 30 },
  { id: 'custom', label: 'Custom', initial: 300, increment: 0 },
]

function ClockFace({ time, active, critical, label, increment }) {
  const progress = time / (increment > 0 ? 60 : 300) // Normalize for visual
  const clampedProgress = Math.max(0, Math.min(1, progress))
  const angle = clampedProgress * 2 * Math.PI - Math.PI / 2
  const radius = 48
  const centerX = 56
  const centerY = 56
  const x = centerX + radius * Math.cos(angle)
  const y = centerY + radius * Math.sin(angle)

  const color = time <= 10 ? '#EF4444' : time <= 30 ? '#F59E0B' : '#00B4D8'

  return (
    <div className="relative w-28 h-28 flex flex-col items-center justify-center">
      <svg width="112" height="112" viewBox="0 0 112 112" className="transform -rotate-90">
        {/* Background track */}
        <circle
          cx="56"
          cy="56"
          r="48"
          fill="none"
          stroke="#1E293B"
          strokeWidth="6"
        />
        {/* Progress arc */}
        <circle
          cx="56"
          cy="56"
          r="48"
          fill="none"
          stroke={color}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={`${2 * Math.PI * 48}`}
          strokeDashoffset={`${2 * Math.PI * 48 * (1 - clampedProgress)}`}
          className="transition-all duration-200 ease-out"
          style={{ filter: critical ? 'drop-shadow(0 0 6px currentColor)' : 'none' }}
        />
        {/* Center */}
        <circle
          cx="56"
          cy="56"
          r="42"
          fill="#0B0D10"
          stroke={active && !critical ? color : 'transparent'}
          strokeWidth={active && !critical ? 3 : 0}
          className="transition-all duration-200"
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <span className={`font-mono font-bold text-2xl ${critical ? 'text-red-400 animate-pulse' : 'text-komaru-text'}`}>
          {formatTimeShort(time)}
        </span>
        {increment > 0 && (
          <span className="text-xs text-komaru-textMuted font-medium">+{increment}</span>
        )}
      </div>

      <div className="mt-2 text-center">
        <span className={`text-xs font-medium uppercase tracking-wide ${label === 'White' ? 'text-white' : 'text-komaru-textMuted'}`}>
          {label}
        </span>
      </div>
    </div>
  )
}

function formatTimeShort(seconds) {
  if (seconds < 0) seconds = 0
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
}

function formatTimeFull(seconds) {
  if (seconds < 0) seconds = 0
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  const centis = Math.floor((seconds % 1) * 100)
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${centis.toString().padStart(2, '0')}`
}

export function GameClock({
  whiteTime,
  blackTime,
  activeColor,
  isRunning,
  onTimeUp,
  increment = 0,
  initialTime = 600,
  compact = false,
}) {
  const [wTime, setWTime] = useState(whiteTime)
  const [bTime, setBTime] = useState(blackTime)
  const [running, setRunning] = useState(isRunning)
  const animationRef = useRef(null)
  const lastTickRef = useRef(performance.now())

  // Sync with props
  useEffect(() => {
    setWTime(whiteTime)
  }, [whiteTime])

  useEffect(() => {
    setBTime(blackTime)
  }, [blackTime])

  useEffect(() => {
    setRunning(isRunning)
  }, [isRunning])

  const tick = useCallback((now) => {
    if (!running) {
      animationRef.current = requestAnimationFrame(tick)
      return
    }

    const delta = (now - lastTickRef.current) / 1000
    lastTickRef.current = now

    if (activeColor === 'w') {
      setWTime(prev => {
        const newTime = Math.max(0, prev - delta)
        if (newTime <= 0 && prev > 0) {
          setRunning(false)
          onTimeUp?.('black')
        }
        return newTime
      })
    } else {
      setBTime(prev => {
        const newTime = Math.max(0, prev - delta)
        if (newTime <= 0 && prev > 0) {
          setRunning(false)
          onTimeUp?.('white')
        }
        return newTime
      })
    }

    animationRef.current = requestAnimationFrame(tick)
  }, [running, activeColor, onTimeUp])

  useEffect(() => {
    lastTickRef.current = performance.now()
    animationRef.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(animationRef.current)
  }, [tick])

  const whiteCritical = wTime <= 10
  const blackCritical = bTime <= 10

  if (compact) {
    return (
      <div className="flex items-center gap-4 p-3 bg-komaru-card border border-komaru-border rounded-xl">
        <ClockFace
          time={wTime}
          active={activeColor === 'w' && running}
          critical={whiteCritical}
          label="White"
          increment={increment}
        />
        <div className="flex flex-col items-center gap-1">
          {running && activeColor === 'w' && (
            <div className="w-2 h-2 rounded-full bg-komaru-accent animate-pulse" />
          )}
          <div className="w-2 h-2 rounded-full bg-komaru-bg" />
        </div>
        <ClockFace
          time={bTime}
          active={activeColor === 'b' && running}
          critical={blackCritical}
          label="Black"
          increment={increment}
        />
      </div>
    )
  }

  return (
    <div className="flex items-center justify-center gap-8 w-full">
      <ClockFace
        time={bTime}
        active={activeColor === 'b' && running}
        critical={blackCritical}
        label="Black"
        increment={increment}
      />
      <ClockFace
        time={wTime}
        active={activeColor === 'w' && running}
        critical={whiteCritical}
        label="White"
        increment={increment}
      />
    </div>
  )
}

export default GameClock