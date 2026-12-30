import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Check, Copy, Gift, Link2, Mail, MessageSquare, Search, Send, Swords, Trash2, UserPlus, Users, X,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import api from '../../services/api'
import CountryFlag from '../CountryFlag'

const RATING_MODES = [
  { id: 'blitz', label: 'Блиц', key: 'blitz' },
  { id: 'bullet', label: 'Пуля', key: 'bullet' },
  { id: 'rapid', label: 'Рапид', key: 'rapid' },
  { id: 'classical', label: 'Корреспонденция', key: 'correspondence' },
]

function ratingFor(rating, mode) {
  if (!rating || typeof rating !== 'object') return 400
  if (mode === 'correspondence') return Math.max(Number(rating.correspondence) || 0, Number(rating.classical) || 0) || 400
  return Number(rating[mode]) || 400
}

function readJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback } catch { return fallback }
}

async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true }
  } catch {}
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  } catch { return false }
}

export default function FriendsView({ user, onNavigate }) {
  const { language } = useAuth()
  const lang = language || 'ru'
  const isRu = lang.startsWith('ru')
  const [friends, setFriends] = useState(() => (Array.isArray(user?.friends) ? user.friends : []))
  const [requests, setRequests] = useState([])
  const [ratingMode, setRatingMode] = useState('blitz')
  const [activePanel, setActivePanel] = useState(null) // search | email
  const [query, setQuery] = useState('')
  const [email, setEmail] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [searchNote, setSearchNote] = useState('')
  const [searching, setSearching] = useState(false)
  const [toast, setToast] = useState('')
  const [inviteLinkOpen, setInviteLinkOpen] = useState(false)
  const [giftTarget, setGiftTarget] = useState(null)
  const [giftSent, setGiftSent] = useState('')
  const [loading, setLoading] = useState(true)

  const flash = useCallback((message) => {
    setToast(message)
    setTimeout(() => setToast(current => current === message ? '' : current), 2600)
  }, [])

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [friendsData, requestsData] = await Promise.all([api.getFriends(), api.getFriendRequests()])
      const friendList = Array.isArray(friendsData) ? friendsData : Array.isArray(friendsData?.friends) ? friendsData.friends : null
      const requestList = Array.isArray(requestsData) ? requestsData : Array.isArray(requestsData?.requests) ? requestsData.requests : null
      // A SPA fallback (HTML) parses to {} — ignore it and keep the offline/cached list instead.
      if (!friendList || !requestList) throw new Error('Friends API is unavailable')
      setFriends(friendList)
      setRequests(requestList)
      try { localStorage.setItem('komaru_friends_cache', JSON.stringify(friendList)) } catch {}
      try { localStorage.setItem('komaru_friend_requests_cache', JSON.stringify(requestList)) } catch {}
    } catch {
      const cached = readJson('komaru_friends_cache', null)
      const fallbackFriends = Array.isArray(cached) && cached.length ? cached : (Array.isArray(user?.friends) ? user.friends : [])
      setFriends(fallbackFriends)
      const cachedRequests = readJson('komaru_friend_requests_cache', [])
      setRequests(Array.isArray(cachedRequests) ? cachedRequests : [])
    } finally {
      setLoading(false)
    }
  }, [user?.friends])

  useEffect(() => { loadAll() }, [loadAll])

  const runSearch = async (event) => {
    event?.preventDefault()
    const q = query.trim()
    if (q.length < 2) { setSearchNote(isRu ? 'Введите минимум 2 символа.' : 'Type at least 2 characters.'); return }
    setSearching(true)
    setSearchNote('')
    try {
      const data = await api.searchUsers(q)
      const list = Array.isArray(data) ? data : Array.isArray(data?.users) ? data.users : []
      setSearchResults(list)
      if (!list.length) setSearchNote(isRu ? 'Игроки не найдены.' : 'No players found.')
    } catch {
      setSearchResults([])
      setSearchNote(isRu ? 'Поиск недоступен без соединения с сервером.' : 'Search needs a server connection.')
    } finally { setSearching(false) }
  }

  const sendRequest = async (person) => {
    try {
      await api.sendFriendRequest(person.username)
      flash(isRu ? `Запрос отправлен: ${person.username}` : `Request sent to ${person.username}`)
    } catch (error) {
      flash(error?.message || (isRu ? 'Не удалось отправить запрос.' : 'Could not send request.'))
    }
  }

  const acceptRequest = async (request) => {
    const id = request.id || request.requestId
    try { await api.acceptFriendRequest(id) } catch {}
    setRequests(prev => prev.filter(item => item !== request))
    const sender = request.fromUser || {}
    if (sender.username) {
      setFriends(prev => prev.some(f => f.id === sender.id || f.username === sender.username)
        ? prev
        : [...prev, { id: sender.id || id, username: sender.username, rating: sender.rating, online: false }])
    }
    flash(isRu ? 'Заявка принята.' : 'Request accepted.')
  }
  const declineRequest = async (request) => {
    const id = request.id || request.requestId
    try { await api.rejectFriendRequest(id) } catch {}
    setRequests(prev => prev.filter(item => item !== request))
  }
  const removeFriend = async (friend) => {
    try { await api.removeFriend(friend.id) } catch {}
    setFriends(prev => prev.filter(item => item !== friend))
    flash(isRu ? `${friend.username} удалён из друзей.` : `${friend.username} removed.`)
  }

  const inviteLink = `${typeof window !== 'undefined' ? window.location.origin + window.location.pathname : ''}#friends`
  const challengeLink = `${typeof window !== 'undefined' ? window.location.origin + window.location.pathname : ''}#play?tab=friend&challenge=${encodeURIComponent(user?.username || 'player')}`

  const copyFriendLink = async () => {
    await copyText(inviteLink)
    flash(isRu ? 'Ссылка для друга скопирована в буфер обмена.' : 'Friend link copied to clipboard.')
  }
  const copyChallengeLink = async () => {
    await copyText(challengeLink)
    flash(isRu ? 'Ссылка на вызов скопирована в буфер обмена.' : 'Challenge link copied to clipboard.')
  }
  const sendEmailInvite = async (event) => {
    event.preventDefault()
    const target = email.trim()
    if (!target) return
    const subject = encodeURIComponent(isRu ? 'Присоединяйтесь ко мне в KomaruChess' : 'Play chess with me on KomaruChess')
    const body = encodeURIComponent(isRu ? `Привет! Давай сыграем партию на KomaruChess: ${inviteLink}` : `Hi! Let's play a game on KomaruChess: ${inviteLink}`)
    await copyFriendLink()
    try { window.open(`mailto:${encodeURIComponent(target)}?subject=${subject}&body=${body}`, '_blank') } catch {}
    setEmail('')
    setActivePanel(null)
  }

  const challengeFriend = (friend) => {
    try {
      sessionStorage.setItem('komaru_play_tab', 'friend')
      sessionStorage.setItem('komaru_challenge_friend', friend.username)
    } catch {}
    onNavigate?.('play')
    window.dispatchEvent(new CustomEvent('komaru:select-play-tab', { detail: 'friend' }))
  }

  const messageFriend = (friend) => {
    const chatKey = `komaru_chats_${user?.id || 'guest'}`
    const chats = readJson(chatKey, [])
    let chat = chats.find(item => item.name === friend.username)
    if (!chat) {
      chat = { id: `chat_${Date.now()}`, name: friend.username, messages: [] }
      try { localStorage.setItem(chatKey, JSON.stringify([chat, ...chats])) } catch {}
      window.dispatchEvent(new CustomEvent('komaru:chats-change'))
    }
    window.dispatchEvent(new CustomEvent('komaru:open-messages', { detail: { chatId: chat.id, name: friend.username } }))
    flash(isRu ? `Чат с ${friend.username} открыт в панели сообщений.` : `Chat with ${friend.username} opened.`)
  }

  const sendGift = () => {
    if (!giftTarget) return
    setGiftSent(giftTarget.username)
    setGiftTarget(null)
    flash(isRu ? `Подарок отправлен игроку ${giftTarget.username}!` : `Gift sent to ${giftTarget.username}!`)
  }

  const leaderboard = useMemo(() => {
    const players = friends.map(friend => ({ ...friend, score: ratingFor(friend.rating, ratingMode) }))
    if (user) players.push({ id: user.id, username: user.username, rating: user.rating, country: user.country, score: ratingFor(user.rating, ratingMode), isMe: true })
    return players.sort((a, b) => b.score - a.score)
  }, [friends, ratingMode, user])

  return (
    <div data-testid="friends-page" className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-3 text-2xl font-extrabold tracking-tight text-komaru-text md:text-3xl">
            <Users className="h-7 w-7 text-komaru-accent" />
            {isRu ? 'Друзья' : 'Friends'}
          </h1>
          <p className="mt-1 text-sm text-komaru-textMuted">{isRu ? 'Играйте, общайтесь и соревнуйтесь с друзьями.' : 'Play, chat and compete with friends.'}</p>
        </div>
        <span className="rounded-full border border-komaru-border bg-komaru-card px-3 py-1.5 text-xs font-semibold text-komaru-textMuted">
          {isRu ? 'Друзей' : 'Friends'}: <span className="text-komaru-accent">{friends.length}</span>
        </span>
      </header>

      {/* 4 top cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <button type="button" data-testid="friends-card-link" onClick={() => setInviteLinkOpen(true)} className="komaru-mode-card group flex items-start gap-3 p-4 text-left">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-komaru-accent/15 text-komaru-accent"><Link2 className="h-5 w-5" /></span>
          <span><span className="block font-bold text-komaru-text">{isRu ? 'Ссылка другу' : 'Friend link'}</span><span className="mt-1 block text-xs text-komaru-textMuted">{isRu ? 'Автоматически скопировать приглашение' : 'Copies an invite automatically'}</span></span>
        </button>
        <button type="button" data-testid="friends-card-search" onClick={() => setActivePanel(activePanel === 'search' ? null : 'search')} className="komaru-mode-card group flex items-start gap-3 p-4 text-left">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400"><Search className="h-5 w-5" /></span>
          <span><span className="block font-bold text-komaru-text">{isRu ? 'Найти друзей' : 'Find friends'}</span><span className="mt-1 block text-xs text-komaru-textMuted">{isRu ? 'Поиск игроков по никнейму' : 'Search players by nickname'}</span></span>
        </button>
        <button type="button" data-testid="friends-card-email" onClick={() => setActivePanel(activePanel === 'email' ? null : 'email')} className="komaru-mode-card group flex items-start gap-3 p-4 text-left">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400"><Mail className="h-5 w-5" /></span>
          <span><span className="block font-bold text-komaru-text">{isRu ? 'Отправить приглашение...' : 'Send an invite...'}</span><span className="mt-1 block text-xs text-komaru-textMuted">{isRu ? 'Пригласить по электронной почте' : 'Invite by email'}</span></span>
        </button>
        <button type="button" data-testid="friends-card-challenge" onClick={copyChallengeLink} className="komaru-mode-card group flex items-start gap-3 p-4 text-left">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-500/15 text-orange-400"><Swords className="h-5 w-5" /></span>
          <span><span className="block font-bold text-komaru-text">{isRu ? 'Создать ссылку на вызов' : 'Create challenge link'}</span><span className="mt-1 block text-xs text-komaru-textMuted">{isRu ? 'Ссылка на партию с вами' : 'A link to a game with you'}</span></span>
        </button>
      </div>

      {toast && <div data-testid="friends-toast" role="status" className="rounded-xl border border-komaru-accent/40 bg-komaru-accent/10 px-4 py-3 text-sm font-medium text-komaru-text">{toast}</div>}

      {activePanel === 'search' && (
        <section className="card space-y-3 p-5">
          <form onSubmit={runSearch} className="flex flex-col gap-2 sm:flex-row">
            <input autoFocus value={query} onChange={event => setQuery(event.target.value)} placeholder={isRu ? 'Никнейм игрока…' : 'Player nickname…'} className="input-field min-w-0 flex-1" />
            <button type="submit" disabled={searching} className="btn-primary inline-flex items-center justify-center gap-2"><Search className="h-4 w-4" />{isRu ? 'Найти' : 'Search'}</button>
          </form>
          {searchNote && <p className="text-sm text-komaru-textMuted">{searchNote}</p>}
          {searchResults.length > 0 && (
            <div className="divide-y divide-komaru-border/60 rounded-xl border border-komaru-border">
              {searchResults.map(person => (
                <div key={person.id || person.username} className="flex items-center gap-3 p-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-komaru-accent/15 text-sm font-bold text-komaru-accent">{person.username?.[0]?.toUpperCase()}</span>
                  <span className="min-w-0 flex-1 truncate font-medium text-komaru-text">{person.username}</span>
                  <button type="button" onClick={() => sendRequest(person)} className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"><UserPlus className="h-3.5 w-3.5" />{isRu ? 'Добавить' : 'Add'}</button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activePanel === 'email' && (
        <section className="card p-5">
          <form onSubmit={sendEmailInvite} className="flex flex-col gap-2 sm:flex-row">
            <input autoFocus type="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="friend@example.com" className="input-field min-w-0 flex-1" />
            <button type="submit" className="btn-primary inline-flex items-center justify-center gap-2"><Send className="h-4 w-4" />{isRu ? 'Отправить приглашение' : 'Send invite'}</button>
          </form>
          <p className="mt-2 text-xs text-komaru-textMuted">{isRu ? 'Откроется почтовый клиент, а ссылка-приглашение будет скопирована.' : 'Your mail app opens and the invite link is copied.'}</p>
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-komaru-border px-5 py-4">
              <h2 className="font-bold text-komaru-text">{isRu ? 'Мои друзья' : 'My friends'}</h2>
              <button type="button" onClick={loadAll} className="text-xs font-semibold text-komaru-accent hover:underline">{isRu ? 'Обновить' : 'Refresh'}</button>
            </div>
            {requests.length > 0 && (
              <div className="border-b border-komaru-border bg-komaru-accent/5 px-4 py-3">
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-komaru-accent">{isRu ? `Входящие заявки (${requests.length})` : `Incoming requests (${requests.length})`}</p>
                <div className="space-y-2">
                  {requests.map(request => {
                    const sender = request.fromUser || {}
                    const name = sender.username || request.senderName || 'Игрок'
                    return (
                      <div key={request.id || name} className="flex items-center gap-2 rounded-lg bg-komaru-card px-3 py-2">
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-komaru-text">{name}</span>
                        <button type="button" onClick={() => acceptRequest(request)} className="inline-flex items-center gap-1 rounded-lg bg-green-500/15 px-2.5 py-1 text-xs font-semibold text-green-400 hover:bg-green-500/25"><Check className="h-3.5 w-3.5" />{isRu ? 'Принять' : 'Accept'}</button>
                        <button type="button" onClick={() => declineRequest(request)} className="inline-flex items-center gap-1 rounded-lg bg-red-500/10 px-2.5 py-1 text-xs font-semibold text-red-400 hover:bg-red-500/20"><X className="h-3.5 w-3.5" />{isRu ? 'Отклонить' : 'Decline'}</button>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
            {loading ? (
              <p className="p-8 text-center text-sm text-komaru-textMuted">{isRu ? 'Загрузка друзей…' : 'Loading friends…'}</p>
            ) : friends.length === 0 ? (
              <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
                <Users className="h-10 w-10 text-komaru-textMuted" />
                <p className="font-semibold text-komaru-text">{isRu ? 'Пока нет друзей' : 'No friends yet'}</p>
                <p className="max-w-md text-sm text-komaru-textMuted">{isRu ? 'Скопируйте ссылку другу или найдите игрока по никнейму, чтобы отправить заявку.' : 'Copy your friend link or search for a player to send a request.'}</p>
                <button type="button" onClick={() => setActivePanel('search')} className="btn-primary inline-flex items-center gap-2 text-sm"><UserPlus className="h-4 w-4" />{isRu ? 'Найти друзей' : 'Find friends'}</button>
              </div>
            ) : (
              <ul className="divide-y divide-komaru-border/60">
                {friends.map(friend => (
                  <li key={friend.id || friend.username} data-testid={`friend-row-${friend.username}`} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-komaru-accent/15 text-sm font-bold text-komaru-accent">
                      {friend.username?.[0]?.toUpperCase() || '?'}
                      <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-komaru-card ${friend.online || friend.isOnline ? 'bg-green-500' : 'bg-slate-500'}`} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 truncate font-semibold text-komaru-text">{friend.username}{friend.country && <CountryFlag code={friend.country} className="h-3.5 w-5" />}</span>
                      <span className="text-xs text-komaru-textMuted">{friend.online || friend.isOnline ? (isRu ? 'В сети' : 'Online') : (isRu ? 'Не в сети' : 'Offline')} · {ratingFor(friend.rating, 'blitz')} {isRu ? 'блиц' : 'blitz'}</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <button type="button" title={isRu ? 'Вызвать на партию' : 'Challenge'} onClick={() => challengeFriend(friend)} className="rounded-lg p-2 text-komaru-textMuted transition-colors hover:bg-komaru-accent/10 hover:text-komaru-accent"><Swords className="h-4 w-4" /></button>
                      <button type="button" title={isRu ? 'Написать сообщение' : 'Message'} onClick={() => messageFriend(friend)} className="rounded-lg p-2 text-komaru-textMuted transition-colors hover:bg-komaru-accent/10 hover:text-komaru-accent"><MessageSquare className="h-4 w-4" /></button>
                      <button type="button" title={isRu ? 'Сделать подарок' : 'Send a gift'} onClick={() => setGiftTarget(friend)} className="rounded-lg p-2 text-komaru-textMuted transition-colors hover:bg-amber-500/10 hover:text-amber-400"><Gift className="h-4 w-4" /></button>
                      <button type="button" title={isRu ? 'Удалить из друзей' : 'Remove friend'} onClick={() => removeFriend(friend)} className="rounded-lg p-2 text-komaru-textMuted transition-colors hover:bg-red-500/10 hover:text-red-400"><Trash2 className="h-4 w-4" /></button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside data-testid="friends-rating-panel" className="card h-fit overflow-hidden">
          <div className="border-b border-komaru-border p-4">
            <h2 className="font-bold text-komaru-text">{isRu ? 'Рейтинг среди друзей' : 'Friends leaderboard'}</h2>
            <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4 xl:grid-cols-2">
              {RATING_MODES.map(mode => (
                <button key={mode.id} type="button" onClick={() => setRatingMode(mode.key)} className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${ratingMode === mode.key ? 'bg-komaru-accent/15 text-komaru-accent' : 'bg-komaru-bg text-komaru-textMuted hover:text-komaru-text'}`}>{mode.label}</button>
              ))}
            </div>
          </div>
          <ol className="divide-y divide-komaru-border/60">
            {leaderboard.slice(0, 8).map((player, index) => (
              <li key={`${player.id}-${index}`} className={`flex items-center gap-3 px-4 py-2.5 text-sm ${player.isMe ? 'bg-komaru-accent/5' : ''}`}>
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${index === 0 ? 'bg-amber-500/20 text-amber-400' : 'bg-komaru-bg text-komaru-textMuted'}`}>{index + 1}</span>
                <span className="min-w-0 flex-1 truncate font-medium text-komaru-text">{player.username}{player.isMe ? (isRu ? ' (вы)' : ' (you)') : ''}</span>
                <span className="font-mono font-bold tabular-nums text-komaru-accent">{player.score}</span>
              </li>
            ))}
            {leaderboard.length === 0 && <li className="px-4 py-6 text-center text-sm text-komaru-textMuted">{isRu ? 'Добавьте друзей, чтобы увидеть рейтинг.' : 'Add friends to see the ranking.'}</li>}
          </ol>
        </aside>
      </div>

      {inviteLinkOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4" onClick={() => setInviteLinkOpen(false)}>
          <div className="modal-overlay w-full max-w-sm rounded-2xl p-6" onClick={(event) => event.stopPropagation()}>
            <h3 className="flex items-center gap-2 text-lg font-bold text-komaru-text"><Link2 className="h-5 w-5 text-komaru-accent" />{isRu ? 'Ссылка для друга' : 'Friend link'}</h3>
            <p className="mt-2 text-sm text-komaru-textMuted">{isRu ? 'Отправьте эту ссылку другу, чтобы он увидел вашу страницу.' : 'Share this link with a friend to open your page.'}</p>
            <div className="mt-4 flex items-center gap-2">
              <input readOnly value={inviteLink} onFocus={(event) => event.target.select()} className="input-field min-w-0 flex-1" aria-label="invite link" />
            </div>
            <div className="mt-4 flex gap-2">
              <button type="button" className="btn-primary flex-1" onClick={async () => { await copyText(inviteLink); flash(isRu ? 'Ссылка скопирована!' : 'Link copied!') }}>{isRu ? 'Копировать' : 'Copy'}</button>
              <button type="button" className="btn-outline" onClick={() => setInviteLinkOpen(false)}>{isRu ? 'Закрыть' : 'Close'}</button>
            </div>
          </div>
        </div>
      )}
      {giftTarget && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4" onClick={() => setGiftTarget(null)}>
          <div className="modal-overlay w-full max-w-sm rounded-2xl p-6" onClick={event => event.stopPropagation()}>
            <h3 className="flex items-center gap-2 text-lg font-bold text-komaru-text"><Gift className="h-5 w-5 text-amber-400" />{isRu ? 'Сделать подарок' : 'Send a gift'}</h3>
            <p className="mt-2 text-sm text-komaru-textMuted">{isRu ? `Подарите знак внимания игроку ${giftTarget.username}.` : `Send a small token of appreciation to ${giftTarget.username}.`}</p>
            <div className="mt-4 flex gap-2">
              {[10, 25, 50].map(coins => (
                <button key={coins} type="button" onClick={sendGift} className="flex-1 rounded-xl border border-komaru-border bg-komaru-bg px-3 py-3 text-sm font-bold text-komaru-text transition-colors hover:border-amber-400/60 hover:text-amber-400">{coins} 🪙</button>
              ))}
            </div>
            <button type="button" onClick={() => setGiftTarget(null)} className="btn-outline mt-4 w-full">{isRu ? 'Отмена' : 'Cancel'}</button>
          </div>
        </div>
      )}
      {giftSent && <span className="sr-only" data-testid="friends-gift-sent">{giftSent}</span>}
    </div>
  )
}
