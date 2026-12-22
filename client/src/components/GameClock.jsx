import { PlayerTimer } from './PlayerTimer'

export const TIME_CONTROLS = [
  { id: 'bullet', label: 'Bullet', initial: 60, increment: 0 },
  { id: 'blitz', label: 'Blitz', initial: 180, increment: 2 },
  { id: 'rapid', label: 'Rapid', initial: 600, increment: 5 },
  { id: 'classical', label: 'Classical', initial: 1800, increment: 30 },
  { id: 'custom', label: 'Custom', initial: 300, increment: 0 },
]

export function GameClock({
  whiteTime,
  blackTime,
  activeColor,
  isRunning,
  onTimeUp,
  onTimeChange,
  increment = 0,
  initialTime = 600,
  compact = false,
}) {
  return (
    <PlayerTimer
      whiteTime={whiteTime}
      blackTime={blackTime}
      activeColor={activeColor}
      isRunning={isRunning}
      onTimeUp={onTimeUp}
      onTimeChange={onTimeChange}
      increment={increment}
      initialTime={initialTime}
      vertical={false}
      compact={compact}
    />
  )
}

export default GameClock
