import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarDays, Crown, Eye, Medal, MessageCircle, Play, Shield, Sparkles, Star, Trophy, Users } from 'lucide-react'
import { Chess } from 'chess.js'
import ChessBoard from '../ChessBoard'
import { TIME_CONTROLS } from '../GameClock'
import { useAuth } from '../../context/AuthContext'
import api from '../../services/api'

function continueWithPlay(onNavigate, tab) {
  try { sessionStorage.setItem('komaru_play_tab', tab) } catch {}
  onNavigate('play')
  window.dispatchEvent(new CustomEvent('komaru:select-play-tab', { detail: tab }))
}

export function TournamentView({ onNavigate }) {
  const { language } = useAuth()
  const isRussian = (language || 'ru').startsWith('ru')
  return (
    <section className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8">
      <header className="card flex items-center gap-4 p-6">
        <CalendarDays className="h-8 w-8 text-komaru-accent" />
        <div><h1 className="text-2xl font-bold text-komaru-text">{isRussian ? 'Турниры' : 'Tournaments'}</h1><p className="text-sm text-komaru-textMuted">{isRussian ? 'Список и расписание турниров' : 'Tournament listings and schedules'}</p></div>
      </header>
      <div className="card flex flex-col items-center gap-4 py-12 text-center">
        <CalendarDays className="h-12 w-12 text-komaru-textMuted" />
        <h2 className="text-lg font-semibold text-komaru-text">{isRussian ? 'Сейчас турниры не запланированы' : 'No tournaments are scheduled yet'}</h2>
        <p className="max-w-lg text-sm text-komaru-textMuted">{isRussian ? 'Этот экран уже доступен. Серверный модуль турниров пока не подключён.' : 'This screen is available, but tournament services are not connected in this build.'}</p>
        <button className="btn-primary inline-flex items-center gap-2" onClick={() => continueWithPlay(onNavigate, 'lobby')}><Play className="h-4 w-4" />{isRussian ? 'Открыть зал ожидания' : 'Open waiting room'}</button>
      </div>
    </section>
  )
}

const TIERS = [
  { id: 'novice', name: 'Новичок', nameEn: 'Novice', min: 0, max: 599, color: '#94A3B8' },
  { id: 'pawn', name: 'Пешка', nameEn: 'Pawn', min: 600, max: 799, color: '#A3A3A3' },
  { id: 'knight', name: 'Конь', nameEn: 'Knight', min: 800, max: 999, color: '#60A5FA' },
  { id: 'bishop', name: 'Слон', nameEn: 'Bishop', min: 1000, max: 1199, color: '#34D399' },
  { id: 'rook', name: 'Ладья', nameEn: 'Rook', min: 1200, max: 1499, color: '#FBBF24' },
  { id: 'queen', name: 'Ферзь', nameEn: 'Queen', min: 1500, max: 1899, color: '#F472B6' },
  { id: 'king', name: 'Король', nameEn: 'King', min: 1900, max: 2199, color: '#F97316' },
  { id: 'master', name: 'Мастер', nameEn: 'Master', min: 2200, max: 2399, color: '#A855F7' },
  { id: 'gm', name: 'Гроссмейстер', nameEn: 'Grandmaster', min: 2400, max: 2699, color: '#EF4444' },
  { id: 'legend', name: 'Легенда', nameEn: 'Legend', min: 2700, max: 9999, color: '#22D3EE' },
]

const FALLBACK_PLAYERS = [
  { id: 'demo-1', username: 'KomaruMaster', rating: 2140, country: 'RU', online: true, stats: { games: 842, wins: 511 } },
  { id: 'demo-2', username: 'PawnStorm', rating: 1895, country: 'KZ', online: true, stats: { games: 610, wins: 322 } },
  { id: 'demo-3', username: 'SilentRook', rating: 1712, country: 'BY', online: false, stats: { games: 455, wins: 221 } },
  { id: 'demo-4', username: 'KnightOwl', rating: 1508, country: 'DE', online: true, stats: { games: 301, wins: 139 } },
  { id: 'demo-5', username: 'BishopByte', rating: 1327, country: 'US', online: false, stats: { games: 198, wins: 84 } },
]

function tierForRating(rating) {
  const value = Number(rating) || 0
  return TIERS.find(tier => value >= tier.min && value <= tier.max) || TIERS[0]
}

export function CommunityView({ onNavigate, onlineCount = 0 }) {
  const { language } = useAuth()
  const isRussian = (language || 'ru').startsWith('ru')
  const [mode, setMode] = useState('rapid')
  const [players, setPlayers] = useState([])
  const [loading, setLoading] = useState(true)
  const modes = [
    { id: 'bullet', label: isRussian ? 'Пуля' : 'Bullet', icon: Sparkles },
    { id: 'blitz', label: isRussian ? 'Блиц' : 'Blitz', icon: Star },
    { id: 'rapid', label: isRussian ? 'Рапид' : 'Rapid', icon: Shield },
    { id: 'classical', label: isRussian ? 'Классика' : 'Classical', icon: Crown },
    { id: 'puzzles', label: isRussian ? 'Задачи' : 'Puzzles', icon: Medal },
  ]

  useEffect(() => {
    let alive = true
    setLoading(true)
    api.getLeaderboard(mode)
      .then(data => {
        if (!alive) return
        const list = Array.isArray(data?.players) ? data.players : []
        setPlayers(list.length ? list : FALLBACK_PLAYERS)
      })
      .catch(() => { if (alive) setPlayers(FALLBACK_PLAYERS) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [mode])

  const hallOfFame = useMemo(() => {
    const top = [...players].sort((a, b) => (b.rating || 0) - (a.rating || 0)).slice(0, 3)
    return top.length ? top : FALLBACK_PLAYERS.slice(0, 3)
  }, [players])

  return (
    <section data-testid="community-page" className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6">
      <header className="card flex flex-wrap items-center gap-4 p-6">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-komaru-accent/15 text-komaru-accent"><MessageCircle className="h-7 w-7" /></span>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold text-komaru-text">{isRussian ? 'Сообщество' : 'Community'}</h1>
          <p className="text-sm text-komaru-textMuted">{isRussian ? 'Рейтинги, зал славы и уровни игроков KomaruChess' : 'Ratings, hall of fame and player tiers on KomaruChess'}</p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-komaru-border bg-komaru-bg px-4 py-2">
          <Users className="h-5 w-5 text-komaru-accent" />
          <span className="text-sm text-komaru-textMuted">{isRussian ? 'Онлайн' : 'Online'}</span>
          <strong className="font-mono text-xl tabular-nums text-komaru-accent">{onlineCount}</strong>
        </div>
      </header>

      {/* Hall of fame */}
      <section data-testid="hall-of-fame" className="card p-5">
        <h2 className="mb-4 flex items-center gap-2 text-lg font-bold text-komaru-text"><Trophy className="h-5 w-5 text-amber-400" />{isRussian ? 'Зал славы' : 'Hall of fame'}</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {hallOfFame.map((player, index) => {
            const tier = tierForRating(player.rating)
            return (
              <div key={player.id || player.username} className="flex items-center gap-3 rounded-xl border border-komaru-border bg-komaru-bg p-4">
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg font-black ${index === 0 ? 'bg-amber-400/20 text-amber-400' : index === 1 ? 'bg-slate-300/20 text-slate-300' : 'bg-orange-500/20 text-orange-400'}`}>{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold text-komaru-text">{player.username}</p>
                  <p className="text-xs font-semibold" style={{ color: tier.color }}>{isRussian ? tier.name : tier.nameEn}</p>
                </div>
                <span className="font-mono text-lg font-bold tabular-nums text-komaru-accent">{player.rating ?? 400}</span>
              </div>
            )
          })}
        </div>
      </section>

      {/* Tier list */}
      <section data-testid="tier-list" className="card p-5">
        <h2 className="mb-1 flex items-center gap-2 text-lg font-bold text-komaru-text"><Medal className="h-5 w-5 text-komaru-accent" />{isRussian ? 'Уровни игроков' : 'Player tiers'}</h2>
        <p className="mb-4 text-sm text-komaru-textMuted">{isRussian ? 'От Новичка до Легенды и Гроссмейстера — где находитесь вы?' : 'From Novice to Legend and Grandmaster — where do you stand?'}</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {TIERS.map(tier => (
            <div key={tier.id} className="rounded-xl border border-komaru-border bg-komaru-bg p-3" style={{ borderLeft: `4px solid ${tier.color}` }}>
              <p className="text-sm font-bold" style={{ color: tier.color }}>{isRussian ? tier.name : tier.nameEn}</p>
              <p className="mt-1 font-mono text-xs text-komaru-textMuted">{tier.max > 9000 ? `${tier.min}+` : `${tier.min}–${tier.max}`}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Mode leaderboards */}
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-komaru-border p-4">
          {modes.map(item => {
            const Icon = item.icon
            const active = mode === item.id
            return (
              <button key={item.id} type="button" data-testid={`community-mode-${item.id}`} aria-pressed={active} onClick={() => setMode(item.id)} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${active ? 'bg-komaru-accent/15 text-komaru-accent' : 'bg-komaru-bg text-komaru-textMuted hover:text-komaru-text'}`}>
                <Icon className="h-4 w-4" />{item.label}
              </button>
            )
          })}
          <button type="button" onClick={() => onNavigate('friends')} className="btn-outline ml-auto text-sm">{isRussian ? 'Друзья' : 'Friends'}</button>
        </div>
        <div data-testid="community-leaderboard" className="overflow-x-auto">
          <table className="w-full min-w-[32rem] border-collapse text-left">
            <thead>
              <tr className="border-b border-komaru-border text-xs uppercase tracking-wide text-komaru-textMuted">
                <th className="p-3">{isRussian ? '#' : '#'}</th>
                <th className="p-3">{isRussian ? 'Игрок' : 'Player'}</th>
                <th className="p-3">{isRussian ? 'Уровень' : 'Tier'}</th>
                <th className="p-3 text-right">{isRussian ? 'Рейтинг' : 'Rating'}</th>
              </tr>
            </thead>
            <tbody>
              {(loading ? FALLBACK_PLAYERS : players).map((player, index) => {
                const tier = tierForRating(player.rating)
                return (
                  <tr key={`${player.id || player.username}-${index}`} className="border-b border-komaru-border/60 last:border-0">
                    <td className="p-3 font-mono text-sm text-komaru-textMuted">{index + 1}</td>
                    <td className="p-3">
                      <span className="flex items-center gap-2 font-semibold text-komaru-text">
                        <span className="relative flex h-7 w-7 items-center justify-center rounded-full bg-komaru-accent/15 text-xs font-bold text-komaru-accent">
                          {player.username?.[0]?.toUpperCase()}
                          <span className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-komaru-card ${player.online || player.isOnline ? 'bg-green-500' : 'bg-slate-500'}`} />
                        </span>
                        {player.username}
                      </span>
                    </td>
                    <td className="p-3 text-sm font-semibold" style={{ color: tier.color }}>{isRussian ? tier.name : tier.nameEn}</td>
                    <td className="p-3 text-right font-mono font-bold tabular-nums text-komaru-accent">{player.rating ?? 400}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  )
}

export function SpectateView({ socket }) {
  const { language } = useAuth()
  const isRussian = (language || 'ru').startsWith('ru')
  const [games, setGames] = useState([])
  const [watching, setWatching] = useState(null)
  const updateGames = useCallback((payload) => setGames(Array.isArray(payload?.games) ? payload.games : []), [])
  const updateState = useCallback((payload) => setWatching(payload || null), [])
  const updateMove = useCallback((payload) => {
    setWatching(current => current?.gameId === payload?.gameId ? { ...current, ...payload } : current)
  }, [])
  const activeGame = useMemo(() => watching?.fen ? new Chess(watching.fen) : null, [watching?.fen])

  useEffect(() => {
    if (!socket) return undefined
    const handleEnd = (payload) => {
      setWatching(current => current?.gameId === payload?.gameId ? { ...current, status: 'finished', clockStarted: false } : current)
      socket.emit('spectate:leave')
      socket.emit('spectate:list')
    }
    const requestList = () => socket.emit('spectate:list')
    socket.on('spectate:list', updateGames)
    socket.on('spectate:state', updateState)
    socket.on('spectate:move', updateMove)
    socket.on('spectate:ended', handleEnd)
    socket.on('connect', requestList)
    if (socket.connected) requestList()
    return () => {
      socket.off('spectate:list', updateGames)
      socket.off('spectate:state', updateState)
      socket.off('spectate:move', updateMove)
      socket.off('spectate:ended', handleEnd)
      socket.off('connect', requestList)
      socket.emit('spectate:leave')
    }
  }, [socket, updateGames, updateState, updateMove])

  return (
    <section className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-8">
      <header className="card flex items-center gap-4 p-6"><Eye className="h-8 w-8 text-komaru-accent" /><div><h1 className="text-2xl font-bold text-komaru-text">{isRussian ? 'Смотреть партии' : 'Watch games'}</h1><p className="text-sm text-komaru-textMuted">{isRussian ? 'Только текущие партии, опубликованные сервером' : 'Live games published by the server'}</p></div></header>
      {watching && activeGame ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold text-komaru-text">{watching.whiteName} — {watching.blackName}</h2><button className="btn-outline" onClick={() => { socket?.emit('spectate:leave'); setWatching(null); socket?.emit('spectate:list') }}>{isRussian ? 'Закрыть просмотр' : 'Close viewer'}</button></div>
          <ChessBoard game={activeGame} gameDisabled onGameEnd={() => {}} orientation="white" flipped={false} showCoords timeControl={watching.timeControl || TIME_CONTROLS[1]} whiteTime={watching.whiteTime} blackTime={watching.blackTime} clockRunning={watching.status === 'playing' && watching.clockStarted} whiteName={watching.whiteName} blackName={watching.blackName} />
        </div>
      ) : games.length ? (
        <div className="card overflow-x-auto p-4"><table className="w-full min-w-[34rem] border-collapse text-left"><thead><tr className="border-b border-komaru-border text-sm text-komaru-textMuted"><th className="p-3">{isRussian ? 'Белые' : 'White'}</th><th className="p-3">{isRussian ? 'Чёрные' : 'Black'}</th><th className="p-3">{isRussian ? 'Контроль' : 'Time control'}</th><th className="p-3 text-right">{isRussian ? 'Действие' : 'Action'}</th></tr></thead><tbody>{games.map(game => <tr key={game.gameId} className="border-b border-komaru-border/60"><td className="p-3 text-komaru-text">{game.whiteName}</td><td className="p-3 text-komaru-text">{game.blackName}</td><td className="p-3 font-mono text-komaru-textMuted">{game.timeControl?.label || '—'}</td><td className="p-3 text-right"><button className="btn-primary" onClick={() => socket?.emit('spectate:join', { gameId: game.gameId })}>{isRussian ? 'Смотреть' : 'Watch'}</button></td></tr>)}</tbody></table></div>
      ) : (
        <div className="card flex flex-col items-center gap-3 py-12 text-center"><Eye className="h-12 w-12 text-komaru-textMuted" /><h2 className="font-semibold text-komaru-text">{isRussian ? 'Сейчас нет доступных партий' : 'No games are available to watch'}</h2><p className="text-sm text-komaru-textMuted">{isRussian ? 'Список обновляется при подключении к серверу и начале новых партий.' : 'The list refreshes when the server publishes live games.'}</p><button className="btn-outline" disabled={!socket?.connected} onClick={() => socket?.emit('spectate:list')}>{isRussian ? 'Обновить список' : 'Refresh list'}</button></div>
      )}
    </section>
  )
}
