import { useAuth } from '../../context/AuthContext'
import { Flag, Crown, Coins, Flame, Target, BookOpen, Palette, Shield, MessageCircle, Microscope, Trophies, Calendar as CalendarIcon, Edit as EditIcon, Upload, X as XIcon } from 'lucide-react'

export default function OverviewSection({ user, onEdit, fontFamily, setFontFamily }) {
  const { updateUser } = useAuth()

  // Format date from ISO string
  const formatDate = (isoDate) => {
    if (!isoDate) return '—'
    const date = new Date(isoDate)
    return `${date.getDate().toString().padStart(2, '0')}.${(date.getMonth() + 1).toString().padStart(2, '0')}.${date.getFullYear()}`
  }

  // Calculate derived stats
  const totalGames = user?.stats?.games || 0
  const totalWins = user?.stats?.wins || 0
  const totalLosses = user?.stats?.losses || 0
  const totalDraws = user?.stats?.draws || 0
  const winRate = totalGames > 0 ? ((totalWins / totalGames) * 100).toFixed(1) : '0.0'

  return (
    <div className="space-y-6">
      {/* Profile Card */}
      <div className="card p-6">
        <h2 className="text-2xl font-bold text-komaru-text mb-2">
          <User className="w-5 h-5 mr-2 text-komaru-accent" /> Профиль
        </h2>
        <p className="text-komaru-textMuted">{user.username}</p>

        {/* Avatar and edit button */}
        <div className="mt-4 flex items-center gap-3">
          {user.avatar ? (
            <img
              src={user.avatar}
              alt={user.username}
              className="w-24 h-24 rounded-full object-cover border-2 border-komaru-border"
            />
          ) : (
            <div
              className="w-24 h-24 rounded-full bg-komaru-accent/20 flex items-center justify-center border-2 border-komaru-border"
            >
              <span className="text-2xl font-bold text-komaru-accent">
                {user.username?.[0]?.toUpperCase() || '?'}</span>
            </div>
          )}
          <button onClick={onEdit} className="p-2 rounded-lg hover:bg-komaru-accent/10 transition-colors">
            <EditIcon className="h-4 w-4 text-komaru-accent" />
          </button>
        </div>

        {/* User metadata */}
        <div className="grid grid-cols-2 gap-4 mt-6">
          <div>
            <p className="text-sm text-komaru-textMuted">Дата регистрации</p>
            <p className="text-komaru-text font-medium">{formatDate(user.createdAt)}</p>
          </div>
          <div>
            <p className="text-sm text-komaru-textMuted">Стрека</p>
            <p className="text-komaru-text font-medium">
              <Flame className="h-3 w-3 mr-1 text-komaru-accent" /> {user.streak || 0} дней
            </p>
          </div>
          <div>
            <p className="text-sm text-komaru-textMuted">Монет</p>
            <p className="text-komaru-text font-medium">
              <Coins className="h-3 w-3 mr-1 text-komaru-accent" /> {user.komaruCoins || 0}
            </p>
          </div>
          <div>
            <p className="text-sm text-komaru-textMuted">Роль</p>
            <p className="text-komaru-text font-medium">
              {user.isCrownAdmin && <Crown className="h-3 w-3 mr-1 text-komaru-accent" /> Администратор}
            </p>
          </div>
        </div>

        {/* Font selector preview */}
        {fontFamily && (
          <div className="mt-6 p-4 bg-komaru-bg/50 rounded-lg border border-komaru-border">
            <p className="text-sm text-komaru-textMuted mb-2">Предварительный просмотр шрифта:</p>
            <p className="font-medium text-lg" style={{ fontFamily }}>
              Пример текста
            </p>
            <button
              onClick={() => setFontFamily('')
              className="mt-2 text-komaru-textMuted text-sm underline">Сбросить шрифт</button>
          </div>
        )}
      </div>

      {/* Quick Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <CardStat
          title="Всего игр"
          value={totalGames}
          icon={Target}
          bg="bg-komaru-bg/50"
        />
        <CardStat
          title="Побед"
          value={totalWins}
          icon={XIcon}
          bg="bg-green-500/10"
          color="text-green-400"
        />
        <CardStat
          title="Ничьих"
          value={totalDraws}
          icon={Shield}
          bg="bg-komaru-bg/50"
        />
        <CardStat
          title="Поражений"
          value={totalLosses}
          icon={XIcon}
          bg="bg-red-500/10"
          color="text-red-400"
        />
      </div>

      {/* Rating by modes grid */}
      <div className="mt-6 grid grid-cols-2 md:grid-cols-5 gap-3">
        {['bullet', 'blitz', 'rapid', 'classical', 'puzzles'].map(mode => {
          const rating = user?.rating?.[mode] || 400
          const modeLabels = {
            bullet: 'Пуля',
            blitz: 'Блиц',
            rapid: 'Рапид',
            classical: 'Классика',
            puzzles: 'Задачи'
          }
          return (
            <div key={mode} className="flex flex-col items-center rounded-lg border p-3 transition-colors hover:bg-komaru-accent/10">
              <div className="text-xs font-medium text-komaru-textMuted mb-1">{modeLabels[mode]}"></div>
              <div className="text-2xl font-bold text-komaru-accent">{rating}</div>
              <small className="text-komaru-textMuted">Эло</small>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function CardStat({ title, value, icon, bg, color }) {
  return (
    <div className={bg}>
      <icon className="h-5 w-5 mb-2 text-[var(--komaru-accent)]" />
      <div className="font-medium text-lg">{value}</div>
      <p className="text-xs">{title}</p>
    </div>
  )
}