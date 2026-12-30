import { useState, useCallback, useEffect, useRef } from 'react'
import { useAuth } from '../context/AuthContext'
import { useNavigate } from '@reach/router'
import { useLocation } from 'react-router-dom'
import { X as XIcon, Check, ArrowLeft, ArrowRight, Edit, Upload, Flag, Crown, User, Coins, Calendar, Heart, Target, Zap, BookOpen, Palette, Shield, MessageCircle, Microscope, Trophies, Flame as FlameIcon } from 'lucide-react'
import { useAudio } from '../hooks/useAudio'

export default function Profile() {
  const { user, isAuthenticated, loading, language, changeLanguage, updateUser, geoCountry, changeCountry } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [showEdit, setShowEdit] = useState(false)
  const [selectedTab, setSelectedTab] = useState('overview')
  const [fontFamily, setFontFamily] = useState('')

  // Format date from ISO string
  const formatDate = (isoDate) => {
    if (!isoDate) return '—'
    const date = new Date(isoDate)
    return `${date.getDate().toString().padStart(2, '0')}.${(date.getMonth() + 1).toString().padStart(2, '0')}.${date.getFullYear()}`
  }

  // Tab switching
  const handleTabChange = (tab) => {
    setSelectedTab(tab)
  }

  // Font family from user or default
  useEffect(() => {
    if (user?.fontFamily) {
      setFontFamily(user.fontFamily)
      document.documentElement.style.setProperty('--font-family', user.fontFamily)
    }
  }, [user])

  // Apply font on tab change or user update
  useEffect(() => {
    if (fontFamily) {
      document.documentElement.style.setProperty('--font-family', fontFamily)
    }
  }, [fontFamily])

  // Handle edit profile
  const handleEdit = useCallback(() => {
    setShowEdit(!showEdit)
  }, [])

  // Save profile changes
  const saveProfile = useCallback(async (fields) => {
    await updateUser(fields)
    setShowEdit(false)
  }, [updateUser])

  return (
    <div className="flex min-h-screen bg-komaru-bg flex-col">
      {/* Header */}
      <header className="bg-[var(--komaru-card)] border-b border-komaru-border py-4">
        <div className="max-w-7xl mx-auto px-4 flex items-center justify-between">
          {!isAuthenticated ? (
            <div>
              <h1 className="text-xl font-bold text-komaru-text">
                <Zap className="w-5 h-5 text-komaru-accent" /> КомаруШахматы
              </h1>
              <p className="text-komaru-textMuted">Вход в аккаунт</p>
            </div>
          ) : (
            <div className="flex items-center gap-4">
              {/* User info header */}
              <div className="flex items-center gap-4">
                {/* Avatar with upload */}
                <div className="relative">
                  {user.avatar ? (
                    <img
                      src={user.avatar}
                      alt={user.username}
                      className="w-20 h-20 rounded-full object-cover border-2 border-komaru-border"
                    />
                  ) : (
                    <div
                      className="w-20 h-20 rounded-full bg-komaru-accent/20 flex items-center justify-center border-2 border-komaru-border"
                    >
                      <span className="text-3xl font-bold text-komaru-accent">
                        {user.username?.[0]?.toUpperCase() || '?'}</span>
                    </div>
                  )}
                  <button
                    onClick={handleEdit}
                    className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-komaru-accent/20 border border-komaru-accent flex items-center justify-center text-sm"
                    aria-label="Редактировать профиль"
                  >
                    <Edit className="h-4 w-4 text-komaru-accent" />
                  </button>
                </div>

                {/* User details */}
                <div>
                  <h2 className="text-lg font-bold text-komaru-text">
                    {user.username}
                  </h2>
                  <p className="text-komaru-textMuted">
                    {user.country && user.country !== 'ANON' && (
                      <Flag className="h-3 w-4.5 mr-1" /> {user.country}
                    )}
                  </p>
                  {user.bio && (
                    <p className="text-sm text-komaru-textMuted">{user.bio}</p>
                  )}

                  {/* Stats row */}
                  <div className="flex mt-2 gap-6 text-sm">
                    <div>
                      <FlameIcon className="h-3.5 w-3.5 mr-1 text-komaru-accent" />
                      <span>{user.streak || 0} дней</span>
                    </div>
                    <div>
                      <Crown className="h-3.5 w-3.5 mr-1 text-komaru-accent" />
                      <span>{user.isCrownAdmin ? 'Админ' : ''}</span>
                    </div>
                    <div>
                      <Coins className="h-3.5 w-3.5 mr-1 text-komaru-accent" />
                      <span>{user.komaruCoins || 0} монет</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Navigation tabs */}
              <div className="mt-4 border-t border-komaru-border/20 pt-4 flex gap-2">
                <button
                  onClick={() => setSelectedTab('overview')}
                  className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    selectedTab === 'overview'
                      ? 'bg-komaru-accent/10 text-komaru-accent'
                      : 'text-komaru-textMuted hover:bg-komaru-border/50'
                }`}
                >
                  Обзор
                </button>
                <button
                  onClick={() => setSelectedTab('games')}
                  className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    selectedTab === 'games'
                      ? 'bg-komaru-accent/10 text-komaru-accent'
                      : 'text-komaru-textMuted hover:bg-komaru-border/50'
                }`}
                >
                  Партии
                </button>
                <button
                  onClick={() => setSelectedTab('stats')}
                  className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    selectedTab === 'stats'
                      ? 'bg-komaru-accent/10 text-komaru-accent'
                      : 'text-komaru-textMuted hover:bg-komaru-border/50'
                }`}
                >
                  Статистика
                </button>
                <button
                  onClick={() => setSelectedTab('friends')}
                  className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    selectedTab === 'friends'
                      ? 'bg-komaru-accent/10 text-komaru-accent'
                      : 'text-komaru-textMuted hover:bg-komaru-border/50'
                }`}
                >
                  Друзья
                </button>
                <button
                  onClick={() => setSelectedTab('rewards')}
                  className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    selectedTab === 'rewards'
                      ? 'bg-komaru-accent/10 text-komaru-accent'
                      : 'text-komaru-textMuted hover:bg-komaru-border/50'
                }`}
                >
                  Награды
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-4 overflow-y-auto">
        {isAuthenticated ? (
          <div className="space-y-6">
            {/* Overview Tab */}
            {selectedTab === 'overview' && (
              <OverviewSection user={user} onEdit={handleEdit} fontFamily={fontFamily} setFontFamily={setFontFamily} />
            )}

            {/* Games Tab */}
            {selectedTab === 'games' && (
              <GamesSection user={user} />
            )}

            {/* Stats Tab */}
            {selectedTab === 'stats' && (
              <StatsSection user={user} />
            )}

            {/* Friends Tab */}
            {selectedTab === 'friends' && (
              <FriendsSection user={user} />
            )}

            {/* Rewards Tab */}
            {selectedTab === 'rewards' && (
              <RewardsSection user={user} />
            )}
          </div>
        ) : (
          <div className="p-8 text-center text-komaru-textMuted">
            <h2 className="text-2xl font-bold text-komaru-text mb-4">
              <Zap className="w-7 h-7 text-komaru-accent mb-2" /> Вход в аккаунт
            </h2>
            <p className="text-komaru-textMuted mb-6">
              Чтобы увидеть свой профиль, Войдите или <span className="text-komaru-accent cursor-pointer" onClick={() => navigate('/login')}>Зарегистрируйтесь</span>
            </p>
            {/* Nickname modal for new users */}
            {loading && !isGuest && (
              <div className="mt-8 rounded-xl border border-komaru-border bg-komaru-card p-6 max-w-md mx-auto">
                <h3 className="text-lg font-bold text-komaru-text mb-4">Придумайте ваш игровой никнейм</h3>
                <p className="text-komaru-textMuted mb-4">
                  Придумайте никнейм, который будет отображаться при игре с другими игроками. Он должен быть не короче 3 символов.
                </p>
                <div className="space-y-3">
                  <input
                    type="text"
                    value={nickname || ''}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="МойНикнейм"
                    className="w-full px-4 py-3 bg-komaru-input-bg border border-komaru-border rounded-lg text-komaru-text placeholder-komaru-textMuted focus:border-komaru-accent focus:outline-none transition-colors"
                    maxLength={20}
                    aria-label="Никнейм"
                  />
                  {nicknameError && (
                    <p className="text-red-400 text-sm">{nicknameError}</p>
                  )}
                  {nicknameSuccess && (
                    <p className="text-green-400 text-sm">Никнейм успешно сохранен!</p>
                  )}
                  <div className="flex gap-2">
                    <button
                      onClick={() => saveNickname()}
                      className="flex-1 btn-primary py-2 rounded-lg font-medium transition-colors"
                    >
                      Сохранить
                    </button>
                    <button
                      onClick={() => closeNicknameModal()}
                      className="flex-1 btn-outline py-2 rounded-lg font-medium transition-colors"
                    >
                      Пропустить
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  )
}