import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarDays, Eye, MessageCircle, Play, Users } from 'lucide-react'
import { Chess } from 'chess.js'
import ChessBoard from '../ChessBoard'
import { TIME_CONTROLS } from '../GameClock'
import { useAuth } from '../../context/AuthContext'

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

export function CommunityView({ onNavigate, onlineCount = 0 }) {
  const { language } = useAuth()
  const isRussian = (language || 'ru').startsWith('ru')
  return (
    <section className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8">
      <header className="card flex items-center gap-4 p-6">
        <MessageCircle className="h-8 w-8 text-komaru-accent" />
        <div><h1 className="text-2xl font-bold text-komaru-text">{isRussian ? 'Сообщество' : 'Community'}</h1><p className="text-sm text-komaru-textMuted">{isRussian ? 'Игроки и шахматные партии KomaruChess' : 'KomaruChess players and games'}</p></div>
      </header>
      <div className="card flex flex-col gap-4 p-6">
        <div className="flex items-center gap-3"><Users className="h-5 w-5 text-komaru-accent" /><span className="text-komaru-text">{isRussian ? 'Игроков онлайн' : 'Players online'}</span><strong className="ml-auto font-mono text-xl tabular-nums text-komaru-accent">{onlineCount}</strong></div>
        <p className="text-sm text-komaru-textMuted">{isRussian ? 'Подключитесь к партии или пригласите знакомого. Здесь отображается только подтверждённая статистика соединения.' : 'Join a game or invite a friend. This page only displays the live connection count.'}</p>
        <div className="flex flex-wrap gap-3">
          <button className="btn-primary inline-flex items-center gap-2" onClick={() => continueWithPlay(onNavigate, 'friend')}><Users className="h-4 w-4" />{isRussian ? 'Играть с другом' : 'Play with a friend'}</button>
          <button className="btn-outline" onClick={() => onNavigate('friends')}>{isRussian ? 'Список друзей' : 'Friends list'}</button>
        </div>
      </div>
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
