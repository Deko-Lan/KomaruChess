import { forwardRef, isValidElement, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { AlertCircle, Clock, Zap } from 'lucide-react'
import CountryFlag from './CountryFlag'
import { useAudio } from '../hooks/useAudio'

function formatTime(seconds) {
  if (seconds >= 999000) return '∞'
  if (seconds >= 86400) return `${Math.floor(seconds / 86400)} д. ${Math.floor((seconds % 86400) / 3600)} ч.`
  if (seconds >= 3600) {
    const hours = Math.floor(seconds / 3600)
    return `${hours}:${Math.floor((seconds % 3600) / 60).toString().padStart(2, '0')}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`
  }
  const safeSeconds = Math.max(0, seconds)
  // Strictly MM:SS, no fractions; the countdown rounds up so a fresh 3:00 clock reads 03:00 for its first second.
  const totalSeconds = Math.ceil(safeSeconds - 1e-6)
  const minutes = Math.floor(totalSeconds / 60)
  const wholeSeconds = totalSeconds % 60
  return `${minutes.toString().padStart(2, '0')}:${wholeSeconds.toString().padStart(2, '0')}`
}

function PlayerTimerCard({ label, time, isActive, increment, initialTime, className = '', boardStrip = false, avatar = null, flag = '', rating = null, material = 0, capturedPieces = [] }) {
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

  if (boardStrip) {
    const materialLabel = material > 0 ? `+${material}` : String(material)
    const hasRating = rating !== null && rating !== undefined && rating !== '' && Number.isFinite(Number(rating))
    return (
      <div data-testid="player-timer" data-player-strip="true" className={`relative flex h-12 min-w-0 shrink-0 items-center justify-between gap-2 overflow-hidden rounded-xl border px-2.5 ${background} ${className}`}>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-komaru-border bg-komaru-accent/15 text-xs font-bold text-komaru-accent">{isValidElement(avatar) ? <span className="absolute inset-0 block h-full w-full">{avatar}</span> : <>{String(label || '?').slice(0, 1).toUpperCase()}{avatar && <img src={avatar} alt="" className="absolute inset-0 h-full w-full rounded-full object-cover" onError={event => { event.currentTarget.remove() }} />}</>}</span>
          <div className="flex min-w-0 items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-komaru-text">
            <span className="truncate">{label}</span>
            {hasRating && <span className="shrink-0 font-normal text-komaru-textMuted">({Number(rating)})</span>}
            {flag && <CountryFlag code={flag} className="h-3.5 w-5" />}
          </div>
          <div className="flex shrink-0 items-center gap-0.5 whitespace-nowrap text-[13px] leading-none text-komaru-textMuted" title={capturedPieces.length ? `Взятые фигуры: ${capturedPieces.join(' ')}` : 'Нет взятых фигур'}>
            {capturedPieces.slice(0, 8).map((piece, index) => <span key={`${piece}-${index}`} aria-hidden="true">{piece}</span>)}
            {capturedPieces.length > 8 && <span className="text-[10px]">+{capturedPieces.length - 8}</span>}
            {material > 0 && <span className="ml-1 text-xs font-semibold text-green-500">{materialLabel}</span>}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {isActive ? <span className="h-2 w-2 animate-pulse rounded-full bg-komaru-accent" /> : critical ? <AlertCircle className="h-3.5 w-3.5 text-red-400" /> : <Clock className="h-3.5 w-3.5 text-komaru-textMuted" />}
          <span className={`font-mono text-base font-bold tabular-nums ${tone}`} aria-live={isActive ? 'off' : undefined}>{formatTime(time)}</span>
          {increment > 0 && <span className="text-[10px] text-komaru-textMuted">+{increment}</span>}
        </div>
        <div className="absolute inset-x-0 bottom-0 h-0.5 bg-komaru-bg"><div className="h-full bg-komaru-accent transition-[width]" style={{ width: `${progress}%` }} /></div>
      </div>
    )
  }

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

function PlayerClock({ warnLowTime = false, color, time, label, isActive, increment, initialTime, onTimeUp, onTimeChange, onRegister, className = '', boardStrip = false, avatar = null, flag = '', rating = null, material = 0, capturedPieces = [] }) {
  const [displayTime, setDisplayTime] = useState(time)
  const timeRef = useRef(time)
  const isActiveRef = useRef(isActive)
  const timeUpRef = useRef(false)
  const lastReportedRef = useRef(0)
  const addSecondsRef = useRef(null)
  const { playLowTime } = useAudio()
  const lastLowSecondRef = useRef(null)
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

  // Tick once per second while the player's own clock runs below 10 seconds.
  useEffect(() => {
    if (!warnLowTime || !isActive || displayTime <= 0 || displayTime >= 10) { lastLowSecondRef.current = null; return }
    const wholeSecond = Math.ceil(displayTime)
    if (lastLowSecondRef.current === wholeSecond) return
    lastLowSecondRef.current = wholeSecond
    playLowTime()
  }, [displayTime, warnLowTime, isActive, playLowTime])

  return <PlayerTimerCard label={label} time={displayTime} isActive={isActive} increment={increment} initialTime={initialTime} className={className} boardStrip={boardStrip} avatar={avatar} flag={flag} rating={rating} material={material} capturedPieces={capturedPieces} />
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
  whiteName = 'Белые',
  blackName = 'Чёрные',
  whiteAvatar = null,
  blackAvatar = null,
  whiteFlag = '',
  blackFlag = '',
  whiteRating = null,
  blackRating = null,
  whiteMaterial = 0,
  blackMaterial = 0,
  whiteCapturedPieces = [],
  blackCapturedPieces = [],
  vertical = true,
  compact = false,
  boardLayout = false,
  flipped = false,
  lowTimeColor = null,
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
        warnLowTime={lowTimeColor === color}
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
        boardStrip={boardLayout}
        avatar={isWhite ? whiteAvatar : blackAvatar}
        flag={isWhite ? whiteFlag : blackFlag}
        rating={isWhite ? whiteRating : blackRating}
        material={isWhite ? whiteMaterial : blackMaterial}
        capturedPieces={isWhite ? whiteCapturedPieces : blackCapturedPieces}
      />
    )
  }

  if (boardLayout) {
    const topColor = flipped ? 'w' : 'b'
    const bottomColor = flipped ? 'b' : 'w'
    return (
      <div className="mx-auto flex min-w-0 flex-col items-center gap-2" style={{ width: 'min(80vh, 740px, 100%)' }}>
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
