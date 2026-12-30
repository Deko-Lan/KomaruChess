import { useEffect, useState } from 'react'
import api from '../services/api'
import CountryFlag from './CountryFlag'

// Handles the ?friend=<id> invite link: shows a self-link notice or a compact
// profile card for the invited player with "Add to friends" and "Challenge" actions.
export default function FriendInviteCard({ user }) {
  const [mode, setMode] = useState(null) // null | 'self' | 'open'
  const [target, setTarget] = useState(null)

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const friendId = new URLSearchParams(window.location.search).get('friend')
    if (!friendId) return undefined
    if (user && friendId === user.id) {
      setMode('self')
      return undefined
    }
    let cancelled = false
    api.getUser(friendId)
      .then((data) => { if (!cancelled) setTarget(data?.user || data || null) })
      .catch(() => { if (!cancelled) setTarget(null) })
    return () => { cancelled = true }
  }, [user?.id])

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    if (mode === 'self') {
      // Remove the query param without adding a history entry.
      window.history.replaceState({}, '', window.location.pathname + window.location.hash)
      return undefined
    }
  }, [mode])

  if (!mode) return null

  const isRu = true // messages are Russian by default for this feature

  if (mode === 'self') {
    return (
      <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4" data-testid="friend-invite-self">
        <div className="modal-overlay w-full max-w-sm rounded-2xl p-6" onClick={(event) => event.stopPropagation()}>
          <h3 className="text-lg font-bold text-komaru-text">Личная ссылка</h3>
          <p className="mt-2 text-sm text-komaru-textMuted">Это ваша личная ссылка приглашения — отправьте её другу!</p>
          <button type="button" className="btn-primary mt-4 w-full" onClick={() => window.history.replaceState({}, '', window.location.pathname)}>Закрыть</button>
        </div>
      </div>
    )
  }

  if (!target) return null

  const ratings = target.rating || {}
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4" data-testid="friend-invite-card">
      <div className="modal-overlay w-full max-w-sm rounded-2xl p-6" onClick={(event) => event.stopPropagation()}>
        <h3 className="text-lg font-bold text-komaru-text">Карточка игрока</h3>
        <div className="mt-4 flex items-center gap-4">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-komaru-border bg-komaru-accent/10">
            {target.avatar ? <img src={target.avatar} alt={target.username} className="h-full w-full object-cover" /> : (
              <span className="flex h-full w-full items-center justify-center text-2xl font-bold text-komaru-accent">{target.username?.[0]?.toUpperCase() || '?'}</span>
            )}
          </span>
          <div className="min-w-0">
            <span className="block truncate text-lg font-bold text-komaru-text">{target.username}</span>
            <span className="block truncate text-sm text-komaru-textMuted">{target.status || (isRu ? 'Без статуса' : 'No status')}</span>
            {target.country && <CountryFlag code={target.country} className="mt-1 h-4 w-6" />}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 text-xs text-komaru-textMuted">
          <span>Blitz: {ratings.blitz ?? 400}</span>
          <span>Bullet: {ratings.bullet ?? 400}</span>
          <span>Rapid: {ratings.rapid ?? 400}</span>
        </div>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            className="btn-primary flex-1"
            onClick={async () => { try { await api.sendFriendRequest(target.username); } catch {} }}
          >Добавить в друзья</button>
          <button
            type="button"
            className="btn-outline flex-1"
            onClick={async () => { try { await navigator.clipboard?.writeText(`${window.location.origin}${window.location.pathname}?invite=${encodeURIComponent(target.username)}`); } catch {} }}
          >Вызвать на партию</button>
        </div>
      </div>
    </div>
  )
}
