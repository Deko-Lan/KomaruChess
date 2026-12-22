import { useState, useEffect, useRef, useCallback } from 'react'
import { AlertCircle, Clock, Zap } from 'lucide-react'

function formatTime(seconds) {
  if (seconds < 0) seconds = 0
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  const centis = Math.floor((seconds % 1) * 100)
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${centis.toString().padStart(2, '0')}`
}

function formatTimeShort(seconds) {
  if (seconds < 0) seconds = 0
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
}

function PlayerTimerCard({
  label,
  time,
  isActive,
  isCritical,
  increment = 0,
  className = '',
  showIncrement = true
}) {
  const [displayTime, setDisplayTime] = useState(time)
  const lastTickRef = useRef(performance.now())
  const animationRef = useRef(null)
  const runningRef = useRef(isActive)

  // Sync display time with prop time when not running
  useEffect(() => {
    if (!runningRef.current) {
      setDisplayTime(time)
    }
  }, [time, isActive])

  const tick = useCallback((now) => {
    if (!runningRef.current) {
      animationRef.current = requestAnimationFrame(tick)
      return
    }

    const delta = (now - lastTickRef.current) / 1000
    lastTickRef.current = now

    setDisplayTime(prev => {
      const newTime = Math.max(0, prev - delta)
      return newTime
    })

    animationRef.current = requestAnimationFrame(tick)
  }, [])

  useEffect(() => {
    runningRef.current = isActive
    if (isActive) {
      lastTickRef.current = performance.now()
      animationRef.current = requestAnimationFrame(tick)
    }
    return () => cancelAnimationFrame(animationRef.current)
  }, [isActive, tick])

  const critical = displayTime <= 10
  const warning = displayTime <= 30 && displayTime > 10

  const bgColor = critical
    ? 'bg-red-500/20 border-red-500/50'
    : warning
    ? 'bg-amber-500/20 border-amber-500/50'
    : isActive
    ? 'bg-komaru-accent/10 border-komaru-accent/30'
    : 'bg-komaru-bg border-komaru-border'

  const textColor = critical
    ? 'text-red-400'
    : warning
    ? 'text-amber-400'
    : 'text-komaru-text'

  const iconColor = critical
    ? 'text-red-400'
    : warning
    ? 'text-amber-400'
    : isActive
    ? 'text-komaru-accent'
    : 'text-komaru-textMuted'

  return (
    <div className={`relative flex flex-col items-center p-4 rounded-xl border-2 transition-all duration-300 ${bgColor} ${className}`}>
      {/* Status indicator */}
      <div className="flex items-center gap-2 mb-3">
        {isActive && (
          <>
            <div className="w-2 h-2 rounded-full bg-komaru-accent animate-pulse" />
            <Zap className={`w-4 h-4 ${iconColor} animate-pulse`} />
          </>
        )}
        {!isActive && !critical && (
          <Clock className={`w-4 h-4 ${iconColor}`} />
        )}
        {critical && (
          <AlertCircle className={`w-4 h-4 ${iconColor} animate-pulse`} />
        )}
      </div>

      {/* Player label */}
      <div className="text-xs font-semibold uppercase tracking-wider text-komaru-textMuted mb-2">
        {label}
      </div>

      {/* Digital timer display */}
      <div className="font-mono font-bold text-3xl tabular-nums transition-colors duration-200" style={{ fontFamily: "'JetBrains Mono', 'Fira Code', monospace" }}>
        <span className={textColor}>
          {formatTime(displayTime)}
        </span>
      </div>

      {/* Increment display */}
      {showIncrement && increment > 0 && (
        <div className="mt-2 flex items-center gap-1 text-xs font-medium text-komaru-textMuted">
          <Zap className="w-3 h-3" />
          <span>+{increment}s</span>
        </div>
      )}

      {/* Progress bar */}
      <div className="mt-4 w-full h-1.5 bg-komaru-bg rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-komaru-accent to-komaru-accentLight rounded-full transition-all duration-300 ease-out"
          style={{
            width: `${Math.max(0, Math.min(100, (displayTime / (increment > 0 ? 60 : 300)) * 100))}%`
          }}
        />
      </div>
    </div>
  )
}

export function PlayerTimer({
  whiteTime,
  blackTime,
  activeColor,
  isRunning,
  onTimeUp,
  onTimeChange,
  increment = 0,
  initialTime = 600,
  whiteName = 'White',
  blackName = 'Black',
  whiteRating,
  blackRating,
  vertical = true,
  compact = false,
}) {
  const [wTime, setWTime] = useState(whiteTime)
  const [bTime, setBTime] = useState(blackTime)
  const [running, setRunning] = useState(isRunning)
  const lastTickRef = useRef(performance.now())
  const animationRef = useRef(null)
  const lastReportedAt = useRef(0)

  // Keep the ticking display aligned with authoritative game-clock updates.
  useEffect(() => setWTime(whiteTime), [whiteTime])
  useEffect(() => setBTime(blackTime), [blackTime])

  useEffect(() => {
    setRunning(isRunning)
  }, [isRunning])

  useEffect(() => {
    const now = performance.now()
    if (now - lastReportedAt.current >= 900) {
      lastReportedAt.current = now
      onTimeChange?.({ whiteTime: wTime, blackTime: bTime })
    }
  }, [wTime, bTime, onTimeChange])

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

  const whiteActive = activeColor === 'w' && running
  const blackActive = activeColor === 'b' && running

  if (compact) {
    return (
      <div className="flex items-center gap-4 p-3 bg-komaru-card border border-komaru-border rounded-xl">
        <PlayerTimerCard
          label="WHITE"
          time={wTime}
          isActive={whiteActive}
          isCritical={wTime <= 10}
          increment={increment}
          className="flex-1"
        />
        <PlayerTimerCard
          label="BLACK"
          time={bTime}
          isActive={blackActive}
          isCritical={bTime <= 10}
          increment={increment}
          className="flex-1"
        />
      </div>
    )
  }

  if (vertical) {
    return (
      <div className="flex flex-col gap-4 w-full">
        {/* White player card (top) */}
        <PlayerTimerCard
          label={whiteName.toUpperCase()}
          time={wTime}
          isActive={whiteActive}
          isCritical={wTime <= 10}
          increment={increment}
        />

        {/* Black player card (bottom) */}
        <PlayerTimerCard
          label={blackName.toUpperCase()}
          time={bTime}
          isActive={blackActive}
          isCritical={bTime <= 10}
          increment={increment}
        />
      </div>
    )
  }

  // Horizontal layout
  return (
    <div className="flex items-center gap-4 w-full">
      <PlayerTimerCard
        label={whiteName.toUpperCase()}
        time={wTime}
        isActive={whiteActive}
        isCritical={wTime <= 10}
        increment={increment}
        className="flex-1"
      />
      <PlayerTimerCard
        label={blackName.toUpperCase()}
        time={bTime}
        isActive={blackActive}
        isCritical={bTime <= 10}
        increment={increment}
        className="flex-1"
      />
    </div>
  )
}

export default PlayerTimer