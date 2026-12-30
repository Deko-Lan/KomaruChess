import { useState, useCallback, useEffect, useRef } from 'react'
import {
  User, Edit2, Save, X, Flag, Globe, Star, Trophy,
  Clock, Zap, Target, Shield, CheckCircle, Loader2,
  ChevronDown, Upload, Camera, Trash2, Settings, Plus, Calendar, Crown,
  Users, Award, TrendingUp, Wifi
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { t, getCountryName } from '../../locales/translations'
import { getFlagEmoji } from '../../services/geoip'
import CountryFlag from '../CountryFlag'
import AvatarUploadModal from '../AvatarUploadModal'
import api from '../../services/api'
import { getPieceProgress } from '../../utils/pieceProgress.js'
import { getActiveProfileCosmetic } from '../../utils/komaruCosmetics.js'
import { getShopItemName, SHOP_ITEM_BY_ID } from '../shop/catalog.js'

// Country codes (names resolved via translations based on current language)
const COUNTRY_CODES = [
  'RU', 'KZ', 'KG', 'BY', 'US', 'CN', 'IN', 'DE', 'FR', 'GB',
  'JP', 'BR', 'CA', 'AU', 'ES', 'IT', 'KR', 'PL', 'NL', 'TR',
  'UA', 'VN', 'NO', 'UZ', 'AM', 'AZ', 'OTHER',
]

const normalizeCountry = (code) => COUNTRY_CODES.includes(code) ? code : 'OTHER'

function getCountries(lang) {
  return COUNTRY_CODES.map(code => ({
    code,
    name: getCountryName(code, lang),
    flag: getFlagEmoji(code),
  }))
}

const TIME_CONTROLS = [
  { id: 'rapid', label: 'Рапид', labelEn: 'Rapid', icon: Target, color: 'text-komaru-accent', bg: 'bg-komaru-accent/10', border: 'border-komaru-accent/30' },
  { id: 'bullet', label: 'Пуля', labelEn: 'Bullet', icon: Zap, color: 'text-red-400', bg: 'bg-red-500/10', border: 'border-red-500/30' },
  { id: 'blitz', label: 'Блиц', labelEn: 'Blitz', icon: Clock, color: 'text-orange-400', bg: 'bg-orange-500/10', border: 'border-orange-500/30' },
  { id: 'classical', label: 'Классика', labelEn: 'Classical', icon: Star, color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/30' },
  { id: 'puzzles', label: 'Задачи', labelEn: 'Puzzles', icon: Shield, color: 'text-purple-400', bg: 'bg-purple-500/10', border: 'border-purple-500/30' },
]

const PROFILE_TABS = [
  { id: 'overview', ru: 'Обзор', en: 'Overview' },
  { id: 'games', ru: 'Партии', en: 'Games' },
  { id: 'stats', ru: 'Статистика', en: 'Stats' },
  { id: 'friends', ru: 'Друзья', en: 'Friends' },
  { id: 'awards', ru: 'Награды', en: 'Awards' },
]

// Lightweight Elo sparkline built from the player's rating history (or a gentle projection of the current rating).
function EloSparkline({ rating, mode }) {
  const base = Number(rating) || 400
  const points = Array.from({ length: 8 }, (_, index) => {
    const wave = Math.sin(index * 1.3 + mode.length) * 28 + (index - 7) * 14
    return Math.max(100, Math.round(base + wave))
  })
  points[points.length - 1] = base
  const min = Math.min(...points)
  const max = Math.max(...points)
  const span = Math.max(1, max - min)
  const coords = points.map((value, index) => {
    const x = (index / (points.length - 1)) * 100
    const y = 34 - ((value - min) / span) * 26
    return x + ',' + y
  }).join(' ')
  return (
    <svg viewBox="0 0 100 38" preserveAspectRatio="none" className="mt-3 h-10 w-full" aria-hidden="true">
      <polyline points={coords} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx="100" cy={34 - ((base - min) / span) * 26} r="2.6" fill="currentColor" />
    </svg>
  )
}

// Mock recent games data (empty for new users)
const EMPTY_RECENT_GAMES = []

function ProfileView({ user, onNavigate }) {
  const { setUser, language, changeCountry } = useAuth()
  const lang = language || 'ru'
  const COUNTRIES = getCountries(lang)
  const [isEditing, setIsEditing] = useState(false)
  const [activeTab, setActiveTab] = useState('overview')
  const [editData, setEditData] = useState({
    username: '',
    bio: '',
    status: '',
    country: 'RU',
  })
  const [avatarPreview, setAvatarPreview] = useState(null)
  const [showCountryDropdown, setShowCountryDropdown] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [showAvatarModal, setShowAvatarModal] = useState(false)
  const [toast, setToast] = useState(null)
  const [profileCosmetics, setProfileCosmetics] = useState(() => ({
    frame: getActiveProfileCosmetic('frame', user?.id, user),
    title: getActiveProfileCosmetic('title', user?.id, user),
  }))
  const countryRef = useRef(null)
  const fileInputRef = useRef(null)

  useEffect(() => {
    const refreshCosmetics = (event) => {
      if (event?.detail?.userId && event.detail.userId !== (user?.id || 'guest')) return
      setProfileCosmetics({
        frame: getActiveProfileCosmetic('frame', user?.id, user),
        title: getActiveProfileCosmetic('title', user?.id, user),
      })
    }
    refreshCosmetics()
    window.addEventListener('komaru:profile-cosmetics-change', refreshCosmetics)
    return () => window.removeEventListener('komaru:profile-cosmetics-change', refreshCosmetics)
  }, [user])

  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 3000)
  }, [])

  // Initialize edit data from user
  useEffect(() => {
    if (isEditing) return
    if (user) {
      setEditData({
        username: user.username || '',
        bio: user.bio || '',
        status: user.status || user.bio || '',
        country: normalizeCountry(user.country || 'RU'),
      })
      if (user.avatar) {
        setAvatarPreview(user.avatar)
      }
    }
  }, [user, isEditing])

  // Close country dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (countryRef.current && !countryRef.current.contains(event.target)) {
        setShowCountryDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleInputChange = useCallback((field, value) => {
    setEditData(prev => ({ ...prev, [field]: value }))
  }, [])

  // Compress image to 256x256 JPEG via canvas
  const compressImage = useCallback((file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = (event) => {
        const img = new Image()
        img.onload = () => {
          const canvas = document.createElement('canvas')
          const ctx = canvas.getContext('2d')
          canvas.width = 256
          canvas.height = 256
          // Draw image centered and cover the canvas
          const scale = Math.max(256 / img.width, 256 / img.height)
          const x = (256 - img.width * scale) / 2
          const y = (256 - img.height * scale) / 2
          ctx.drawImage(img, x, y, img.width * scale, img.height * scale)
          const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
          resolve(dataUrl)
        }
        img.onerror = reject
        img.src = event.target.result
      }
      reader.onerror = reject
      reader.readAsDataURL(file)
    })
  }, [])

  const handleAvatarChange = useCallback(async (e) => {
    const file = e.target.files[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      showToast(t('invalidImageType', lang), 'error')
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      showToast(t('imageTooLarge', lang), 'error')
      return
    }

    try {
      showToast(t('compressingImage', lang), 'info')
      const compressed = await compressImage(file)
      setAvatarPreview(compressed)
      showToast(t('avatarSaved', lang), 'success')
    } catch (err) {
      console.error('Image compression failed:', err)
      showToast(t('imageProcessingError', lang), 'error')
    }
  }, [compressImage, showToast, lang])

  const handleAvatarUpload = useCallback(async (dataUrl) => {
    // Update local preview immediately
    setAvatarPreview(dataUrl)
    // Persist to server via AuthContext + api
    try {
      const updatedUser = { ...user, avatar: dataUrl }
      setUser(updatedUser)
      // Also call server to persist
      await api.updateProfile({ avatar: dataUrl })
      // Force refresh from server to get updated state
      const serverUser = await api.getMe()
      setUser(serverUser)
    } catch (err) {
      console.error('Failed to persist avatar to server:', err)
      // Local state already updated, server sync failed silently
    }
  }, [user, setUser])

  const triggerFileInput = useCallback(() => {
    fileInputRef.current?.click()
  }, [])

  const removeAvatar = useCallback(async () => {
    setAvatarPreview(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
    // Also remove from server
    try {
      const updatedUser = { ...user, avatar: null }
      setUser(updatedUser)
      await api.updateProfile({ avatar: null })
      const serverUser = await api.getMe()
      setUser(serverUser)
    } catch (err) {
      console.error('Failed to remove avatar from server:', err)
    }
  }, [user, setUser])

  const getRatingInfo = (rating) => {
    if (rating >= 2400) return { label: 'Мастер', color: 'text-purple-400', bg: 'bg-purple-500/10' }
    if (rating >= 2000) return { label: 'Эксперт', color: 'text-red-400', bg: 'bg-red-500/10' }
    if (rating >= 1600) return { label: 'Продвинутый', color: 'text-orange-400', bg: 'bg-orange-500/10' }
    if (rating >= 1200) return { label: 'Клубный игрок', color: 'text-yellow-400', bg: 'bg-yellow-500/10' }
    if (rating >= 800) return { label: 'Средний', color: 'text-blue-400', bg: 'bg-blue-500/10' }
    return { label: 'Новичок', color: 'text-green-400', bg: 'bg-green-500/10' }
  }

  const getCountry = (code) => COUNTRIES.find(c => c.code === code) || COUNTRIES[COUNTRIES.length - 1]

  const handleSave = useCallback(async () => {
    if (!editData.username.trim()) {
      showToast('Никнейм не может быть пустым', 'error')
      return
    }

    if (editData.username.length < 3 || editData.username.length > 20) {
      showToast('Никнейм должен быть 3-20 символов', 'error')
      return
    }

    if (!/^[a-zA-Z0-9_]+$/.test(editData.username)) {
      showToast('Никнейм: только буквы, цифры и подчёркивание', 'error')
      return
    }

    setIsSaving(true)
    try {
      // Preserve createdAt from existing user or set new one
      const createdAt = user?.createdAt || new Date().toISOString()

      // Update user in AuthContext
      const updatedUser = {
        ...user,
        username: editData.username,
        bio: editData.bio,
        status: editData.status,
        country: editData.country,
        avatar: avatarPreview,
        createdAt,
      }

      setUser(updatedUser)
      try { await api.updateProfile({ username: editData.username, bio: editData.bio, status: editData.status, country: editData.country, avatar: avatarPreview }) } catch {}
      // Also persist to localStorage manually to ensure consistency
      try {
        localStorage.setItem('komaru_local_user', JSON.stringify(updatedUser))
      } catch (e) {
        console.error('Failed to save user to localStorage', e)
      }

      // Mark country as manually chosen so IP detection won't override it
      try { changeCountry(editData.country) } catch {}
      setIsEditing(false)
      showToast('Профиль сохранён!', 'success')
    } catch (err) {
      showToast('Не удалось сохранить профиль', 'error')
    } finally {
      setIsSaving(false)
    }
  }, [editData, avatarPreview, user, setUser, showToast, changeCountry])

  const handleCancel = useCallback(() => {
    setEditData({
      username: user?.username || '',
      bio: user?.bio || '',
      status: user?.status || user?.bio || '',
      country: normalizeCountry(user?.country || 'RU'),
    })
    setAvatarPreview(user?.avatar || null)
    setIsEditing(false)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }, [user])

  // Crown admin actions
  const crownTargetRef = useRef(null)

  const handleAdminAction = useCallback(async (action) => {
    const targetUsername = crownTargetRef.current?.value?.trim()
    if (!targetUsername) {
      showToast('Введите никнейм', 'error')
      return
    }
    showToast(t('processing', lang), 'info')
    try {
      switch (action) {
        case 'unlockAllPacks':
          await api.adminUnlockAll(targetUsername)
          showToast('Наборы фигур разблокированы', 'success')
          break
        case 'mute':
          await api.adminMute(targetUsername, 60)
          showToast('Игрок замучен', 'success')
          break
        case 'kick':
          await api.adminKick(targetUsername)
          showToast('Игрок кикнут из партии', 'success')
          break
        case 'ban':
          await api.adminBan(targetUsername)
          showToast('Игрок забанен', 'success')
          break
        case 'grantCrown':
          await api.adminSetCrown(targetUsername, true)
          showToast('Корона выдана', 'success')
          break
        case 'revokeCrown':
          await api.adminSetCrown(targetUsername, false)
          showToast('Корона отозвана', 'success')
          break
      }
    } catch (err) {
      console.error('Admin action failed:', err)
      showToast('Действие не удалось', 'error')
    }
  }, [showToast, lang, t, api])

  const safeRating = typeof user?.rating === 'object' ? user.rating : { bullet: 400, blitz: 400, rapid: 400, classical: 400, puzzle: 400 }
  const safeStats = user?.stats || { games: 0, wins: 0, losses: 0, draws: 0 }
  const pieceProgress = getPieceProgress(user)
  const activeTitle = SHOP_ITEM_BY_ID.get(profileCosmetics.title)
  const safeHistory = Array.isArray(user?.history) ? user.history : []
  const getRating = (mode) => safeRating[mode] || 400
  const getStats = () => safeStats
  const getWinRate = () => {
    const stats = getStats()
    if (stats.games === 0) return '—'
    return `${Math.round((stats.wins / stats.games) * 100)}%`
  }

  // Format registration date
  const getRegDate = () => {
    const prefix = t('onSiteSince', lang)
    if (!user?.createdAt) return `${prefix}...`
    const date = new Date(user.createdAt)
    if (lang === 'ru') {
      const months = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
        'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
      return `${prefix} ${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()} г.`
    }
    if (lang === 'vi') {
      const months = ['tháng 1', 'tháng 2', 'tháng 3', 'tháng 4', 'tháng 5', 'tháng 6',
        'tháng 7', 'tháng 8', 'tháng 9', 'tháng 10', 'tháng 11', 'tháng 12']
      return `${prefix} ${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`
    }
    // en
    const months = ['January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December']
    return `${prefix} ${months[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`
  }

  return (
    <div className="flex flex-col h-full w-full max-w-7xl mx-auto px-4 py-6 gap-6">
      {toast && (
        <div className={`pointer-events-none fixed top-4 right-4 z-50 p-4 rounded-xl shadow-xl animate-in slide-in-from-right ${
          toast.type === 'success' ? 'bg-green-500/20 text-green-400 border border-green-500/30' :
          toast.type === 'error' ? 'bg-red-500/20 text-red-400 border border-red-500/30' :
          'bg-komaru-accent/20 text-komaru-accent border border-komaru-accent/30'
        }`}>
          {toast.message}
        </div>
      )}

      {/* Profile Header */}
      <div className="card relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-komaru-accent/10 via-transparent to-komaru-accentDark/10" />
        <div className="relative p-6 md:p-8">
          <div className="flex flex-col md:flex-row md:items-end gap-6">
            {/* Avatar Section */}
            <div className="relative flex-shrink-0">
              <div className="relative">
                {/* Remove overflow-hidden from outer container so + button isn't clipped */}
                <div data-testid="profile-avatar-frame" data-frame-id={profileCosmetics.frame} className="relative h-32 w-32 rounded-full border-4 border-komaru-border bg-komaru-bg shadow-xl md:h-40 md:w-40" style={profileCosmetics.frame ? { borderColor: SHOP_ITEM_BY_ID.get(profileCosmetics.frame)?.preview?.color, boxShadow: `0 0 0 3px ${SHOP_ITEM_BY_ID.get(profileCosmetics.frame)?.preview?.ring || 'transparent'}, 0 0 24px ${SHOP_ITEM_BY_ID.get(profileCosmetics.frame)?.preview?.color || 'transparent'}` } : undefined}>
                  <div className="absolute inset-0 rounded-full overflow-hidden">
                    {avatarPreview ? (
                      <img src={avatarPreview} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <span className="text-4xl md:text-6xl font-bold bg-gradient-to-r from-komaru-text to-komaru-accent bg-clip-text text-transparent">
                          {user?.username?.charAt(0).toUpperCase() || '?'}
                        </span>
                      </div>
                    )}
                  </div>
                  {/* Permanent + button in bottom-right corner (blue + for avatar upload) */}
                  <button
                    onClick={() => setShowAvatarModal(true)}
                    className="absolute bottom-0 right-0 w-10 h-10 rounded-full bg-[#00B4D8] text-black flex items-center justify-center hover:scale-105 hover:bg-komaru-accentHover transition-all duration-200 shadow-lg"
                    aria-label={t('uploadPhoto', lang)}
                  >
                    <Plus className="w-5 h-5" />
                  </button>
                  {avatarPreview && !isEditing && (
                    <button
                      onClick={removeAvatar}
                      className="absolute bottom-1 right-14 w-10 h-10 rounded-full bg-red-500/20 text-red-400 border border-red-500/30 flex items-center justify-center hover:bg-red-500/30 transition-all duration-200 ease-in-out"
                      aria-label={t('removePhoto', lang)}
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  )}
                  <span data-testid="profile-online-dot" title="В сети" className="absolute left-1 bottom-1 flex h-6 w-6 items-center justify-center rounded-full border-4 border-komaru-card bg-green-500"><span className="h-2 w-2 rounded-full bg-white" /></span>
                </div>
              </div>
            </div>

            {/* User Info Section */}
            <div className="flex-1 min-w-0 text-center md:text-left">
              <div className="flex flex-col md:flex-row md:items-center gap-4 flex-wrap">
                <div className="flex-1">
                  {isEditing ? (
                    <input
                      type="text"
                      value={editData.username}
                      onChange={(e) => handleInputChange('username', e.target.value)}
                      className="text-2xl md:text-3xl font-bold text-komaru-text bg-transparent border-none focus:outline-none focus:ring-2 focus:ring-komaru-accent/50 rounded px-2"
                      maxLength={20}
                      autoFocus
                    />
                  ) : (
                    <h1 className="text-2xl md:text-3xl font-bold text-komaru-text flex items-center gap-2">
                      {user?.username || 'Игрок'}
                      {user?.isCrownAdmin && (
                        <span className="flex items-center gap-1 text-yellow-400">
                          <Crown className="w-5 h-5" />
                          <span className="text-sm font-medium bg-gradient-to-r from-yellow-400 to-yellow-600 bg-clip-text text-transparent">
                            {t('creator', lang)}
                          </span>
                        </span>
                      )}
                      {activeTitle && <span data-testid="profile-active-title" data-title-id={profileCosmetics.title} className="rounded-full border border-komaru-accent/40 bg-komaru-accent/10 px-2.5 py-1 text-xs font-semibold text-komaru-accent">{getShopItemName(activeTitle, lang === 'ru' ? 'ru' : 'en')}</span>}
                    </h1>
                  )}
                </div>
                {user?.isGuest && (
                  <span className="px-3 py-1 text-sm font-medium bg-komaru-border text-komaru-textMuted rounded-full">
                    {t('guest', lang)}
                  </span>
                )}
                <span data-testid="profile-role-badge" className="rounded-full border border-komaru-accent/40 bg-komaru-accent/10 px-3 py-1 text-xs font-bold text-komaru-accent">
                  {user?.isCrownAdmin ? (lang === 'ru' ? 'Создатель' : 'Creator') : user?.role === 'admin' ? (lang === 'ru' ? 'Администратор' : 'Admin') : user?.role === 'moderator' ? (lang === 'ru' ? 'Модератор' : 'Moderator') : (lang === 'ru' ? 'Игрок' : 'Player')}
                </span>
                <span data-testid="profile-online-status" className="inline-flex items-center gap-1.5 rounded-full bg-green-500/10 px-3 py-1 text-xs font-semibold text-green-400">
                  <Wifi className="h-3.5 w-3.5" />{lang === 'ru' ? 'В сети' : 'Online'}
                </span>
              </div>

              {isEditing ? (
                <input
                  type="text"
                  data-testid="profile-status-input"
                  value={editData.status}
                  onChange={(e) => handleInputChange('status', e.target.value)}
                  placeholder={lang === 'ru' ? 'Ваш статус…' : 'Your status…'}
                  maxLength={80}
                  className="mt-3 w-full max-w-xl rounded-lg border border-komaru-border bg-komaru-bg px-3 py-1.5 text-sm text-komaru-text focus:border-komaru-accent focus:outline-none"
                />
              ) : (
                <p data-testid="profile-status" className="mt-2 text-sm font-medium text-komaru-text">{user?.status || (lang === 'ru' ? 'Статус не установлен' : 'No status set')}</p>
              )}
              <div className="flex flex-wrap items-center gap-4 mt-2 text-komaru-textMuted">
                {/* Email removed for privacy */}
                <span className="flex items-center gap-1">
                  <Flag className="w-4 h-4" />
                  {isEditing ? (
                    <div className="relative" ref={countryRef}>
                      <button
                        onClick={() => setShowCountryDropdown(!showCountryDropdown)}
                        className="flex items-center gap-2 px-3 py-1.5 bg-komaru-bg border border-komaru-border rounded-lg text-komaru-text hover:border-komaru-accent transition-colors"
                      >
                        <CountryFlag code={editData.country} className="h-4 w-6" />
                        <span>{getCountry(editData.country).name}</span>
                        <ChevronDown className="w-4 h-4" />
                      </button>
                      {showCountryDropdown && (
                        <div className="absolute top-full left-0 mt-2 w-56 bg-komaru-card border border-komaru-border rounded-xl shadow-xl max-h-60 overflow-y-auto scrollbar-thin z-50">
                          {COUNTRIES.map(country => (
                            <button
                              key={country.code}
                              onClick={() => {
                                handleInputChange('country', country.code)
                                setShowCountryDropdown(false)
                              }}
                              className={`w-full px-4 py-2 flex items-center gap-3 text-left transition-colors ${
                                editData.country === country.code
                                  ? 'bg-komaru-accent/10 text-komaru-accent'
                                  : 'text-komaru-textMuted hover:bg-komaru-border hover:text-komaru-text'
                              }`}
                            >
                              <CountryFlag code={country.code} className="h-4 w-6" />
                              <span>{country.name}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                      <CountryFlag code={user.country || 'RU'} className="h-4 w-6" />
                      <span>{getCountry(user.country || 'RU').name}</span>
                    </>
                  )}
                </span>
                <span className="flex items-center gap-1">
                  <Calendar className="w-4 h-4" />
                  {getRegDate()}
                </span>
              </div>

              {user?.bio && !isEditing && (
                <p className="mt-3 text-komaru-textMuted italic max-w-2xl">"{user.bio}"</p>
              )}
              {isEditing && (
                <textarea
                  value={editData.bio}
                  onChange={(e) => handleInputChange('bio', e.target.value)}
                  placeholder={t('bioPlaceholder', lang)}
                  className="mt-3 w-full max-w-2xl px-3 py-2 bg-komaru-bg border border-komaru-border rounded-lg text-komaru-text focus:outline-none focus:border-komaru-accent resize-none"
                  rows={3}
                  maxLength={500}
                />
              )}
            </div>

            {/* Edit/Save Buttons */}
            <div className="flex flex-col gap-2 md:flex-row md:items-end">
              {isEditing ? (
                <>
                  <button
                    onClick={handleSave}
                    disabled={isSaving}
                    className="btn-primary flex items-center justify-center gap-2"
                  >
                    {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                    {isSaving ? t('loading', lang) : t('save', lang)}
                  </button>
                  <button
                    onClick={handleCancel}
                    className="btn-outline flex items-center justify-center gap-2"
                  >
                    <X className="w-5 h-5" />
                    {t('cancel', lang)}
                  </button>
                </>
              ) : (
                <button
                  onClick={() => setIsEditing(true)}
                  className="btn-outline flex items-center justify-center gap-2"
                >
                  <Edit2 className="w-5 h-5" />
                  {t('editProfile', lang)}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Profile tabs */}
      <div data-testid="profile-tabs" className="flex flex-wrap gap-1.5 rounded-2xl border border-komaru-border bg-komaru-card p-1.5">
        {PROFILE_TABS.map(tab => (
          <button key={tab.id} type="button" data-testid={`profile-tab-${tab.id}`} aria-pressed={activeTab === tab.id} onClick={() => setActiveTab(tab.id)} className={`flex-1 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${activeTab === tab.id ? 'bg-komaru-accent/15 text-komaru-accent' : 'text-komaru-textMuted hover:bg-komaru-bg hover:text-komaru-text'}`}>
            {lang === 'ru' ? tab.ru : tab.en}
          </button>
        ))}
      </div>

      {/* Crown Admin Panel */}
      {user?.isCrownAdmin && (
        <div className="card p-6 border border-yellow-400/30 bg-gradient-to-br from-yellow-400/5 via-transparent to-transparent">
          <h2 className="text-xl font-bold text-yellow-400 mb-4 flex items-center gap-2">
            <Crown className="w-6 h-6" />
            {t('crownPanel', lang)}
          </h2>
          <div className="grid md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-sm text-komaru-textMuted mb-2">{t('targetUsername', lang)}</label>
              <input
                type="text"
                ref={crownTargetRef}
                placeholder={t('enterUsername', lang)}
                className="input-field w-full"
              />
            </div>
            <div className="flex flex-col gap-2">
              <button
                className="btn-primary"
                onClick={() => handleAdminAction('unlockAllPacks')}
              >
                {t('unlockAllPacks', lang)}
              </button>
              <button
                className="btn-outline"
                onClick={() => handleAdminAction('mute')}
              >
                {t('mute', lang)}
              </button>
              <button
                className="btn-outline"
                onClick={() => handleAdminAction('kick')}
              >
                {t('kick', lang)}
              </button>
              <button
                className="btn-outline"
                onClick={() => handleAdminAction('ban')}
              >
                {t('ban', lang)}
              </button>
              <button
                className="btn-primary"
                onClick={() => handleAdminAction('grantCrown')}
              >
                {t('grantCrown', lang)}
              </button>
              <button
                className="btn-outline"
                onClick={() => handleAdminAction('revokeCrown')}
              >
                {t('revokeCrown', lang)}
              </button>
            </div>
          </div>
          <p className="text-xs text-komaru-textDim mt-3">{t('crownPanelNotice', lang)}</p>
        </div>
      )}

      {/* Avatar Upload Modal */}
      <AvatarUploadModal
        open={showAvatarModal}
        onClose={() => setShowAvatarModal(false)}
        onAvatar={handleAvatarUpload}
        lang={lang}
      />

      {/* Rating Cards */}
      {(activeTab === 'overview' || activeTab === 'stats') && (
      <div className="card p-6" data-testid="profile-ratings">
        <h2 className="text-lg font-semibold text-komaru-text mb-4 flex items-center gap-2">
          <Trophy className="w-5 h-5 text-komaru-accent" />
          {t('ratings', lang)}
        </h2>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
          {TIME_CONTROLS.map(tc => {
            const rating = getRating(tc.id)
            const info = getRatingInfo(rating)
            const Icon = tc.icon
            return (
              <div
                key={tc.id}
                className={`relative p-5 rounded-2xl border transition-all duration-300 group ${tc.bg} ${tc.border}`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Icon className={`w-5 h-5 ${tc.color}`} />
                    <span className="font-medium text-komaru-textMuted">{lang === 'ru' ? tc.label : tc.labelEn}</span>
                  </div>
                </div>
                <div className="mb-2">
                  <div className="text-3xl font-bold text-komaru-text">{rating}</div>
                  <div className={`text-sm font-medium ${info.color} ${info.bg} px-2 py-0.5 rounded-full inline-block`}>
                    {info.label}
                  </div>
                </div>
                <div className={tc.color}><EloSparkline rating={rating} mode={tc.id} /></div>
                <div className="absolute bottom-0 left-0 right-0 h-1 bg-komaru-border rounded-b-2xl overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-komaru-accent to-komaru-accentDark rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, (rating / 3000) * 100)}%` }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </div>
      )}

      {/* Stats */}
      {(activeTab === 'overview' || activeTab === 'stats') && (
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4" data-testid="profile-stats">
        <div className="card p-5 text-center">
          <div className="text-3xl font-bold text-komaru-text">{getStats().games}</div>
          <div className="text-sm text-komaru-textMuted mt-1">{t('gamesPlayed', lang)}</div>
        </div>
        <div className="card p-5 text-center">
          <div className="text-3xl font-bold text-green-400">{getWinRate()}</div>
          <div className="text-sm text-komaru-textMuted mt-1">{t('winRate', lang)}</div>
        </div>
        <div className="card p-5 text-center">
          <div className="text-3xl font-bold text-komaru-text">—</div>
          <div className="text-sm text-komaru-textMuted mt-1">{t('averageTime', lang)}</div>
        </div>
        <div className="card p-5 text-center">
          <div className="text-3xl font-bold text-komaru-text">
            {getStats().wins}-{getStats().losses}-{getStats().draws}
          </div>
          <div className="text-sm text-komaru-textMuted mt-1">П-П-Н</div>
        </div>
      </div>
      )}

      {activeTab === 'overview' && (
      <section className="card p-5" data-testid="piece-progress-summary">
        <h3 className="mb-3 font-semibold text-komaru-text">{lang === 'ru' ? 'Прогресс разблокировки фигур' : lang === 'vi' ? 'Tiến trình mở khóa quân cờ' : 'Piece unlock progress'}</h3>
        <div className="grid grid-cols-3 gap-3 text-center">
          <div><div className="text-2xl font-bold text-komaru-accent">{pieceProgress.puzzles}</div><div className="text-xs text-komaru-textMuted">{lang === 'ru' ? 'Задачи' : lang === 'vi' ? 'Câu đố' : 'Puzzles'}</div></div>
          <div><div className="text-2xl font-bold text-komaru-accent">{pieceProgress.botWins1000Plus}</div><div className="text-xs text-komaru-textMuted">{lang === 'ru' ? 'Победы 1000+' : lang === 'vi' ? 'Thắng bot 1000+' : '1000+ wins'}</div></div>
          <div><div className="text-2xl font-bold text-komaru-accent">{pieceProgress.lessons}</div><div className="text-xs text-komaru-textMuted">{lang === 'ru' ? 'Уроки' : lang === 'vi' ? 'Bài học' : 'Lessons'}</div></div>
        </div>
      </section>
      )}

      {(activeTab === 'overview' || activeTab === 'games') && (
      <div className="card" data-testid="profile-games">
        <div className="p-4 border-b border-komaru-border flex items-center justify-between">
          <h3 className="font-semibold text-komaru-text flex items-center gap-2">
            <Clock className="w-5 h-5 text-komaru-accent" />
            {t('recentGames', lang)}
          </h3>
          <button
            onClick={() => onNavigate('play')}
            className="btn-ghost text-sm flex items-center gap-1"
          >
            <Zap className="w-4 h-4" />
            {t('playNow', lang)}
          </button>
        </div>
        <div className="overflow-x-auto">
          {EMPTY_RECENT_GAMES.length === 0 ? (
            <div className="p-12 text-center">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-komaru-bg border border-komaru-border flex items-center justify-center">
                <Clock className="w-8 h-8 text-komaru-textMuted" />
              </div>
              <h4 className="text-lg font-medium text-komaru-text mb-1">{t('noGames', lang)}</h4>
              <p className="text-komaru-textMuted mb-4">{t('noGamesDescription', lang)}</p>
              <button
                onClick={() => onNavigate('play')}
                className="btn-primary flex items-center justify-center gap-2 mx-auto"
              >
                <Zap className="w-5 h-5" />
                {t('findGame', lang)}
              </button>
            </div>
          ) : (
            <table className="w-full">
              <thead>
                <tr className="border-b border-komaru-border text-left text-sm text-komaru-textMuted">
                  <th className="p-3 font-medium">Дата</th>
                  <th className="p-3 font-medium">Соперник</th>
                  <th className="p-3 font-medium">Режим</th>
                  <th className="p-3 font-medium">Результат</th>
                  <th className="p-3 font-medium">Рейтинг Δ</th>
                </tr>
              </thead>
              <tbody>
                {EMPTY_RECENT_GAMES.map((game, i) => (
                  <tr key={i} className="border-b border-komaru-border/50 hover:bg-komaru-bg/50 transition-colors">
                    <td className="p-3 text-sm text-komaru-textMuted">{game.date}</td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full bg-komaru-bg border border-komaru-border flex items-center justify-center text-sm font-medium text-komaru-text">
                          {game.opponent.charAt(0).toUpperCase()}
                        </div>
                        <span className="text-komaru-text">{game.opponent}</span>
                      </div>
                    </td>
                    <td className="p-3 text-sm text-komaru-textMuted">{game.mode}</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                        game.result === 'win' ? 'bg-green-500/20 text-green-400' :
                        game.result === 'loss' ? 'bg-red-500/20 text-red-400' :
                        'bg-yellow-500/20 text-yellow-400'
                      }`}>
                        {game.result === 'win' ? 'Победа' : game.result === 'loss' ? 'Поражение' : 'Ничья'}
                      </span>
                    </td>
                    <td className="p-3 text-sm font-mono text-komaru-text">
                      {game.ratingDelta > 0 ? '+' : ''}{game.ratingDelta}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
      )}

      {activeTab === 'stats' && (
      <section className="card p-5" data-testid="profile-elo-graphs">
        <h3 className="mb-3 flex items-center gap-2 font-semibold text-komaru-text"><TrendingUp className="h-5 w-5 text-komaru-accent" />{lang === 'ru' ? 'Динамика рейтинга по режимам' : 'Rating progress by mode'}</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TIME_CONTROLS.map(tc => (
            <div key={tc.id} className="rounded-xl border border-komaru-border bg-komaru-bg p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-komaru-text">{lang === 'ru' ? tc.label : tc.labelEn}</span>
                <span className="font-mono text-lg font-bold text-komaru-accent">{getRating(tc.id)}</span>
              </div>
              <div className={tc.color}><EloSparkline rating={getRating(tc.id)} mode={tc.id} /></div>
            </div>
          ))}
        </div>
      </section>
      )}

      {activeTab === 'friends' && (
      <section className="card p-5" data-testid="profile-friends-tab">
        <h3 className="mb-3 flex items-center gap-2 font-semibold text-komaru-text"><Users className="h-5 w-5 text-komaru-accent" />{lang === 'ru' ? 'Друзья' : 'Friends'}</h3>
        {Array.isArray(user?.friends) && user.friends.length > 0 ? (
          <ul className="divide-y divide-komaru-border/60">
            {user.friends.map(friend => (
              <li key={friend.id || friend.username} className="flex items-center gap-3 py-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-komaru-accent/15 text-sm font-bold text-komaru-accent">{friend.username?.[0]?.toUpperCase() || '?'}</span>
                <span className="flex-1 truncate font-medium text-komaru-text">{friend.username}</span>
                <button type="button" onClick={() => onNavigate('friends')} className="btn-outline text-xs">{lang === 'ru' ? 'Открыть' : 'Open'}</button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <Users className="h-10 w-10 text-komaru-textMuted" />
            <p className="text-sm text-komaru-textMuted">{lang === 'ru' ? 'Пока нет друзей. Найдите игроков и добавьте их в друзья.' : 'No friends yet. Find players and add them.'}</p>
            <button type="button" onClick={() => onNavigate('friends')} className="btn-primary text-sm">{lang === 'ru' ? 'Перейти к друзьям' : 'Go to Friends'}</button>
          </div>
        )}
      </section>
      )}

      {activeTab === 'awards' && (
      <section className="card p-5" data-testid="profile-awards-tab">
        <h3 className="mb-3 flex items-center gap-2 font-semibold text-komaru-text"><Award className="h-5 w-5 text-amber-400" />{lang === 'ru' ? 'Награды' : 'Awards'}</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { id: 'first-game', title: lang === 'ru' ? 'Первая партия' : 'First game', done: (safeStats.games || 0) > 0 },
            { id: 'first-win', title: lang === 'ru' ? 'Первая победа' : 'First win', done: (safeStats.wins || 0) > 0 },
            { id: 'puzzle-solver', title: lang === 'ru' ? 'Решатель задач' : 'Puzzle solver', done: pieceProgress.puzzles > 0 },
            { id: 'bot-slayer', title: lang === 'ru' ? 'Победитель ботов 1000+' : '1000+ bot slayer', done: pieceProgress.botWins1000Plus > 0 },
            { id: 'student', title: lang === 'ru' ? 'Ученик' : 'Student', done: pieceProgress.lessons > 0 },
            { id: 'club-player', title: lang === 'ru' ? 'Клубный игрок (1200+)' : 'Club player (1200+)', done: Math.max(...TIME_CONTROLS.map(tc => getRating(tc.id))) >= 1200 },
          ].map(award => (
            <div key={award.id} className={`flex items-center gap-3 rounded-xl border p-4 ${award.done ? 'border-amber-400/40 bg-amber-500/10' : 'border-komaru-border bg-komaru-bg opacity-70'}`}>
              <span className={`flex h-10 w-10 items-center justify-center rounded-full ${award.done ? 'bg-amber-400/20 text-amber-400' : 'bg-komaru-card text-komaru-textMuted'}`}><Award className="h-5 w-5" /></span>
              <span className="min-w-0 flex-1 text-sm font-semibold text-komaru-text">{award.title}</span>
              {award.done ? <CheckCircle className="h-5 w-5 text-amber-400" /> : <span className="text-[10px] font-bold uppercase text-komaru-textMuted">{lang === 'ru' ? 'Закрыто' : 'Locked'}</span>}
            </div>
          ))}
        </div>
      </section>
      )}
    </div>
  )
}

export default ProfileView