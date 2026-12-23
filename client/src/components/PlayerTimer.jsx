import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { AlertCircle, Clock, Zap } from 'lucide-react'

function formatTime(seconds) {
  const safeSeconds = Math.max(0, seconds)
  const minutes = Math.floor(safeSeconds / 60)
  const wholeSeconds = Math.floor(safeSeconds % 60)
  const centiseconds = Math.floor((safeSeconds % 1) * 100)
  return `${minutes.toString().padStart(2, '0')}:${wholeSeconds.toString().padStart(2, '0')}.${centiseconds.toString().padStart(2, '0')}`
}

function PlayerTimerCard({ label, time, isActive, increment, initialTime, className = '' }) {
  const critical = time <= 10
  const warning = time <= 30 && !critical
  const tone = critical ? 'text-red-400' : warning ? 'text-amber-400' : 'text-komaru-text'
  const background = critical
    ? 'bg-red-500/20 border-red-500/50'
    : warning
      ? 'bg-amber-500/20 border-amber-500/50'
      : isActive
        ? 'bg-komaru-accent/10 border-komaru-accent/30'
        : 'bg-komaru-bg border-komaru-border'
  const progress = Math.max(0, Math.min(100, (time / Math.max(1, initialTime)) * 100))

  return (
    <div data-testid="player-timer" className={`relative flex min-w-0 flex-col items-center rounded-xl border-2 p-3 sm:p-4 ${background} ${className}`}>
      <div className="mb-2 flex min-h-5 items-center gap-2">
        {isActive ? <><span className="h-2 w-2 animate-pulse rounded-full bg-komaru-accent" /><Zap className="h-4 w-4 animate-pulse text-komaru-accent" /></> : critical ? <AlertCircle className="h-4 w-4 animate-pulse text-red-400" /> : <Clock className="h-4 w-4 text-komaru-textMuted" />}
        <span className="truncate text-xs font-semibold uppercase tracking-wider text-komaru-textMuted">{label}</span>
      </div>
      <div className={`font-mono text-2xl font-bold tabular-nums sm:text-3xl ${tone}`} aria-live={isActive ? 'off' : undefined}>{formatTime(time)}</div>
      {increment > 0 && <div className="mt-1 text-xs font-medium text-komaru-textMuted">+{increment}s</div>}
      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-komaru-bg">
        <div className="h-full rounded-full bg-gradient-to-r from-komaru-accent to-komaru-accentLight" style={{ width: `${progress}%` }} />
      </div>
    </div>
  )
}

function PlayerClock({ color, time, label, isActive, increment, initialTime, onTimeUp, onTimeChange, onRegister, className = '' }) {
  const [displayTime, setDisplayTime] = useState(time)
  const timeRef = useRef(time)
  const isActiveRef = useRef(isActive)
  const timeUpRef = useRef(false)
  const lastReportedRef = useRef(0)
  const addSecondsRef = useRef(null)
  const controller = useMemo(() => ({
    getTime: () => timeRef.current,
    addTime: (seconds) => addSecondsRef.current?.(seconds),
  }), [color])
  isActiveRef.current = isActive
  addSecondsRef.current = (seconds) => {
    const updated = Math.max(0, timeRef.current + seconds)
    timeRef.current = updated
    setDisplayTime(updated)
    onTimeChange?.(color, updated, true)
  }

  useEffect(() => {
    onRegister(color, controller)
    return () => onRegister(color, null)
  }, [color, controller, onRegister])

  useEffect(() => {
    timeRef.current = time
    setDisplayTime(time)
    if (time > 0) timeUpRef.current = false
  }, [time])

  useEffect(() => {
    if (!isActive) return undefined
    let deadline = performance.now() + Math.max(0, timeRef.current) * 1000
    lastReportedRef.current = performance.now()
    const timerId = window.setInterval(() => {
      const now = performance.now()
      const remaining = Math.max(0, (deadline - now) / 1000)
      timeRef.current = remaining
      setDisplayTime(remaining)
      if (now - lastReportedRef.current >= 900) {
        lastReportedRef.current = now
        onTimeChange?.(color, remaining, false)
      }
      if (remaining === 0) {
        window.clearInterval(timerId)
        if (!timeUpRef.current) {
          timeUpRef.current = true
          onTimeUp?.(color === 'w' ? 'black' : 'white')
        }
      }
    }, 100)
    return () => {
      window.clearInterval(timerId)
      if (!isActiveRef.current) onTimeChange?.(color, timeRef.current, true)
    }
  }, [color, isActive, time, onTimeChange, onTimeUp])

  return <PlayerTimerCard label={label} time={displayTime} isActive={isActive} increment={increment} initialTime={initialTime} className={className} />
}

export const PlayerTimer = forwardRef(function PlayerTimer({
  whiteTime = 600,
  blackTime = 600,
  activeColor,
  isRunning = false,
  onTimeUp,
  onTimeChange,
  increment = 0,
  initialTime = 600,
  whiteName = 'White',
  blackName = 'Black',
  vertical = true,
  compact = false,
  boardLayout = false,
  flipped = false,
  children,
}, forwardedRef) {
  const timesRef = useRef({ whiteTime, blackTime })
  const clockControlsRef = useRef({ w: null, b: null })
  const lastCallbackRef = useRef(0)
  const registerClock = useCallback((color, controller) => {
    clockControlsRef.current[color] = controller
  }, [])
  useImperativeHandle(forwardedRef, () => ({
    addIncrement: (color, seconds) => clockControlsRef.current[color]?.addTime(seconds),
    getTimes: () => ({
      whiteTime: clockControlsRef.current.w?.getTime() ?? timesRef.current.whiteTime,
      blackTime: clockControlsRef.current.b?.getTime() ?? timesRef.current.blackTime,
    }),
  }), [])
  useEffect(() => {
    timesRef.current = { whiteTime, blackTime }
  }, [whiteTime, blackTime])

  const reportTime = useCallback((color, time, force = false) => {
    timesRef.current = color === 'w'
      ? { ...timesRef.current, whiteTime: time }
      : { ...timesRef.current, blackTime: time }
    const now = performance.now()
    if (onTimeChange && (force || now - lastCallbackRef.current >= 850)) {
      lastCallbackRef.current = now
      onTimeChange({ ...timesRef.current })
    }
  }, [onTimeChange])

  const renderClock = (color, className = '') => {
    const isWhite = color === 'w'
    return (
      <PlayerClock
        key={color}
        color={color}
        time={isWhite ? whiteTime : blackTime}
        label={isWhite ? whiteName : blackName}
        isActive={isRunning && activeColor === color}
        increment={increment}
        initialTime={initialTime}
        onTimeUp={onTimeUp}
        onTimeChange={reportTime}
        onRegister={registerClock}
        className={className}
      />
    )
  }

  if (boardLayout) {
    const topColor = flipped ? 'w' : 'b'
    const bottomColor = flipped ? 'b' : 'w'
    return (
      <div className="flex w-full max-w-[560px] flex-col items-center gap-3">
        {renderClock(topColor, 'w-full')}
        {children}
        {renderClock(bottomColor, 'w-full')}
      </div>
    )
  }

  if (children) return <div className="flex w-full flex-col items-center">{children}</div>

  if (compact) {
    return <div className="flex w-full items-center gap-3 rounded-xl border border-komaru-border bg-komaru-card p-3">{renderClock('w', 'flex-1')}{renderClock('b', 'flex-1')}</div>
  }

  if (vertical) {
    return <div className="flex w-full flex-col gap-4">{renderClock('w')}{renderClock('b')}</div>
  }

  return <div className="flex w-full items-center gap-4">{renderClock('w', 'flex-1')}{renderClock('b', 'flex-1')}</div>
})

export default PlayerTimer
