import { STAT_ROWS } from '../utils/gameStats.js'

// Per-player move-quality table shown in the end-of-game dialogs (bots and online games).
export default function GameResultStats({ stats, progress = 0, total = 0, playerColor = 'w', playerName = 'Вы', opponentName = 'Соперник' }) {
  if (!stats) {
    return (
      <div data-testid="game-stats-loading" className="rounded-xl border border-komaru-border bg-komaru-bg px-4 py-5 text-center text-sm text-komaru-textMuted">
        Считаем статистику ходов… {total ? `${progress} / ${total}` : ''}
        <div className="mx-auto mt-3 h-1.5 w-48 overflow-hidden rounded-full bg-komaru-border"><div className="h-full bg-komaru-accent transition-[width]" style={{ width: `${total ? Math.round((progress / total) * 100) : 5}%` }} /></div>
      </div>
    )
  }
  const mine = stats[playerColor]
  const theirs = stats[playerColor === 'w' ? 'b' : 'w']
  const accuracy = side => side.accuracy === null ? '—' : `${side.accuracy.toFixed(1)}%`
  return (
    <div data-testid="game-stats" className="overflow-hidden rounded-xl border border-komaru-border bg-komaru-bg">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-komaru-border text-xs uppercase tracking-wide text-komaru-textMuted">
            <th className="px-3 py-2 text-left font-medium">Ходы</th>
            <th className="max-w-[7rem] truncate px-3 py-2 text-center font-semibold text-komaru-text">{playerName}</th>
            <th className="max-w-[7rem] truncate px-3 py-2 text-center font-semibold text-komaru-text">{opponentName}</th>
          </tr>
          <tr className="border-b border-komaru-border">
            <td className="px-3 py-2 font-medium text-komaru-text">Точность</td>
            <td data-testid="stats-accuracy-player" className="px-3 py-2 text-center text-lg font-bold text-komaru-accent">{accuracy(mine)}</td>
            <td data-testid="stats-accuracy-opponent" className="px-3 py-2 text-center text-lg font-bold text-komaru-text">{accuracy(theirs)}</td>
          </tr>
        </thead>
        <tbody>
          {STAT_ROWS.map(row => (
            <tr key={row.id} data-stat-row={row.id} className="border-b border-komaru-border/50 last:border-0">
              <td className="px-3 py-1.5">
                <span className="inline-flex items-center gap-2 text-komaru-text">
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold" style={{ backgroundColor: row.color, color: '#0B1220' }}>{row.symbol}</span>
                  {row.label}
                </span>
              </td>
              <td className="px-3 py-1.5 text-center font-semibold text-komaru-text">{mine.counts[row.id]}</td>
              <td className="px-3 py-1.5 text-center font-semibold text-komaru-text">{theirs.counts[row.id]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
