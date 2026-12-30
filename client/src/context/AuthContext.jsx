import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react'
import { api } from '../services/api'
import { detectGeo, getStoredCountry, getStoredLanguage, hasGeoDetected, saveCountryAndLanguage, setManualOverride } from '../services/geoip'

const AuthContext = createContext(null)
const DEFAULT_RATING_MAP = { bullet: 400, blitz: 400, rapid: 400, classical: 400, puzzle: 400, puzzles: 400 }
const RATING_MODES = new Set(['bullet', 'blitz', 'rapid', 'classical'])

export function normalizeRatingMap(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return { bullet: value, blitz: value, rapid: value, classical: value, puzzle: value, puzzles: value }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ...DEFAULT_RATING_MAP }
  const rating = { ...DEFAULT_RATING_MAP, ...value }
  if (value.puzzle !== undefined && value.puzzles === undefined) rating.puzzles = value.puzzle
  if (value.puzzles !== undefined && value.puzzle === undefined) rating.puzzles = value.puzzles
  for (const mode of RATING_MODES) {
    if (typeof rating[mode] !== 'number' || !Number.isFinite(rating[mode])) rating[mode] = 400
  }
  return rating
}

export function applyRatingUpdate(userObj, update) {
  const mode = update?.mode
  const rating = Number(update?.rating)
  if (!userObj || !RATING_MODES.has(mode) || !Number.isSafeInteger(rating) || rating < 0) return userObj
  const currentRating = normalizeRatingMap(userObj.rating)
  if (currentRating[mode] === rating) return userObj
  return { ...userObj, rating: { ...currentRating, [mode]: rating } }
}

export function sanitizeUser(userObj) {
  if (!userObj) return null

  const rating = normalizeRatingMap(userObj.rating)

  // Ensure stats object
  const defaultStats = { games: 0, wins: 0, losses: 0, draws: 0, botWins: 0, botWins1000Plus: 0, lessonsCompleted: 0 }
  const stats = { ...defaultStats, ...(userObj.stats || {}) }

  // Ensure arrays
  const history = Array.isArray(userObj.history) ? userObj.history : []
  const friends = Array.isArray(userObj.friends) ? userObj.friends : []
  const openedPacks = Array.isArray(userObj.openedPacks) ? userObj.openedPacks : []
  const shopInventory = Array.isArray(userObj.shopInventory)
    ? [...new Set(userObj.shopInventory.filter(item => typeof item === 'string' && item.length > 0 && item.length <= 100))].slice(0, 500)
    : []
  const komaruCoins = Math.max(0, Math.min(1_000_000_000, Math.floor(Number(userObj.komaruCoins) || 0)))
  const anonymityEnabled = !!userObj.anonymityEnabled

  return {
    __sanitized: true,
    id: userObj.id || 'user_' + Date.now(),
    username: userObj.username || 'Игрок',
    email: userObj.email || null,
    bio: userObj.bio || '',
    status: typeof userObj.status === 'string' ? userObj.status : '',
    role: userObj.role || 'user',
    country: userObj.country || 'RU',
    avatar: userObj.avatar || null,
    isGuest: false,
    anonymityEnabled,
    createdAt: userObj.createdAt || new Date().toISOString(),
    rating,
    stats,
    history,
    friends,
    openedPacks,
    shopInventory,
    komaruCoins,
    puzzlesSolved: Math.max(0, Math.floor(Number(userObj.puzzlesSolved) || 0)),
    lessonsCompleted: Math.max(0, Math.floor(Number(userObj.lessonsCompleted ?? stats.lessonsCompleted) || 0)),
    isCrownAdmin: !!userObj.isCrownAdmin,
    isCreator: !!userObj.isCreator,
  }
}

// Synchronously read initial user from localStorage on mount
function getInitialAuthState() {
  try {
    const savedUser = localStorage.getItem('komaru_local_user')
    const token = localStorage.getItem('komaru_token')

    if (savedUser) {
      const parsed = JSON.parse(savedUser)
      // Don't sanitize yet - preserve all local fields (avatar, country, username, createdAt, etc.)
      // sanitizeUser will be applied after potential server merge
      // If we have both user and token, we'll validate in background
      // If we have user but no token (local-only account), we're authenticated
      return {
        user: parsed, // Keep raw parsed user with all local fields intact
        loading: !!token, // loading only if we need to validate token with backend
        isGuest: false, // Guest mode removed - all users have accounts
      }
    }
  } catch (e) {
    console.warn('Failed to parse saved user:', e)
    localStorage.removeItem('komaru_local_user')
    localStorage.removeItem('komaru_token')
  }
  return { user: null, loading: false, isGuest: false }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getInitialAuthState().user)
  const [loading, setLoading] = useState(() => getInitialAuthState().loading)
  // isGuest state removed - all users have accounts
  const [language, setLanguage] = useState(() => {
    // Synchronous: read stored language or default to 'ru' for first paint
    return getStoredLanguage() || localStorage.getItem('komaru_lang') || 'ru'
  })
  const [geoCountry, setGeoCountry] = useState(() => getStoredCountry() || 'RU')

  // Auto-detect country/language by IP on first launch (if not manually set)
  useEffect(() => {
    let cancelled = false
    const initGeo = async () => {
      // If user already manually set language/country, respect it
      const hasManualLang = localStorage.getItem('komaru_lang_manual') === '1'
      const hasManualCountry = localStorage.getItem('komaru_country_manual') === '1'
      if (hasManualLang && hasManualCountry) return

      // If already detected (cached), apply cached values if not yet applied
      if (hasGeoDetected()) {
        const cachedCountry = getStoredCountry()
        const cachedLang = getStoredLanguage()
        if (cachedCountry && !hasManualCountry) {
          setGeoCountry(cachedCountry)
          // Update user country if user doesn't have a manual set
          setUser(prev => {
            if (!prev || hasManualCountry) return prev
            if (prev.country === cachedCountry) return prev
            const updated = { ...prev, country: cachedCountry }
            // Persist
            try {
              localStorage.setItem('komaru_local_user', JSON.stringify(updated))
            } catch {}
            return updated
          })
        }
        if (cachedLang && !hasManualLang) {
          setLanguage(cachedLang)
        }
        return
      }

      // First launch: detect by IP
      try {
        const geo = await detectGeo()
        if (cancelled) return
        if (geo.country_code && !hasManualCountry) {
          setGeoCountry(geo.country_code)
          setUser(prev => {
            if (!prev) return prev
            // Only auto-set country if user hasn't manually chosen one
            // New users get detected country; existing users keep theirs if already set to non-default
            const updated = { ...prev, country: geo.country_code }
            try {
              localStorage.setItem('komaru_local_user', JSON.stringify(updated))
            } catch {}
            return updated
          })
        }
        if (geo.lang && !hasManualLang) {
          setLanguage(geo.lang)
        }
      } catch (e) {
        console.warn('Geo detection failed:', e)
      }
    }
    initGeo()
    return () => { cancelled = true }
  }, [])

  const changeLanguage = useCallback((lang) => {
    setLanguage(lang)
    localStorage.setItem('komaru_lang', lang)
    localStorage.setItem('komaru_lang_manual', '1')
    // Also update geoip storage
    try {
      const cc = getStoredCountry() || geoCountry
      saveCountryAndLanguage(cc, lang)
    } catch {}
  }, [geoCountry])

  const changeCountry = useCallback((countryCode) => {
    setGeoCountry(countryCode)
    localStorage.setItem('komaru_country_manual', '1')
    // Set manual override in geoip to prevent auto-detection from overwriting
    setManualOverride(true)
    try {
      saveCountryAndLanguage(countryCode, language)
    } catch {}
    // Update user country too
    setUser(prev => {
      if (!prev) return prev
      const updated = { ...prev, country: countryCode }
      try {
        localStorage.setItem('komaru_local_user', JSON.stringify(updated))
      } catch {}
      return updated
    })
  }, [language])

  function saveLocalUser(userObj) {
    const cleanUser = sanitizeUser(userObj)
    if (!cleanUser) return
    localStorage.setItem('komaru_local_user', JSON.stringify(cleanUser))
    const rawUsers = localStorage.getItem('komaru_users')
    let users = []
    try { users = JSON.parse(rawUsers || '[]') } catch { users = [] }

    if (!Array.isArray(users)) users = []

    const sanitizedUsers = users.map(u => sanitizeUser(u)).filter(Boolean)
    const idx = sanitizedUsers.findIndex(u => u.id === cleanUser.id || (cleanUser.email && u.email === cleanUser.email))
    if (idx >= 0) {
      sanitizedUsers[idx] = cleanUser
    } else {
      sanitizedUsers.push(cleanUser)
    }
    localStorage.setItem('komaru_users', JSON.stringify(sanitizedUsers))
  }

  const updateUser = useCallback((fields) => {
    if (!fields || typeof fields !== 'object') return null
    setUser(prev => {
      if (!prev) return prev
      const updated = sanitizeUser({ ...prev, ...fields })
      saveLocalUser(updated)
      return updated
    })
    const profileFields = {}
    if ('anonymityEnabled' in fields) profileFields.anonymityEnabled = fields.anonymityEnabled
    if ('puzzlesSolved' in fields) profileFields.puzzlesSolved = Math.max(0, Math.floor(Number(fields.puzzlesSolved) || 0))
    if ('lessonsCompleted' in fields) profileFields.lessonsCompleted = Math.max(0, Math.floor(Number(fields.lessonsCompleted) || 0))
    if ('komaruCoins' in fields) profileFields.komaruCoins = Math.max(0, Math.min(1_000_000_000, Math.floor(Number(fields.komaruCoins) || 0)))
    if ('shopInventory' in fields) profileFields.shopInventory = Array.isArray(fields.shopInventory)
      ? [...new Set(fields.shopInventory.filter(item => typeof item === 'string' && item.length > 0 && item.length <= 100))].slice(0, 500)
      : []
    if (fields.stats && typeof fields.stats === 'object') {
      if ('botWins' in fields.stats) profileFields.botWins = Math.max(0, Math.floor(Number(fields.stats.botWins) || 0))
      if ('botWins1000Plus' in fields.stats) profileFields.botWins1000Plus = Math.max(0, Math.floor(Number(fields.stats.botWins1000Plus) || 0))
    }
    const profileToken = localStorage.getItem('komaru_token')
    if (Object.keys(profileFields).length && profileToken && !profileToken.startsWith('local_token_')) {
      api.updateProfile(profileFields).catch(err => console.warn('Profile sync failed', err))
    }
    return true
  }, [])

  // Apply the server's { mode, rating } ratingUpdate without a client-side profile write.
  const syncRating = useCallback((update) => {
    if (!RATING_MODES.has(update?.mode) || !Number.isSafeInteger(Number(update?.rating)) || Number(update.rating) < 0) return false
    setUser(previous => {
      if (!previous || previous.isGuest) return previous
      const updated = applyRatingUpdate(previous, update)
      if (updated !== previous) saveLocalUser(updated)
      return updated
    })
    return true
  }, [])

  const showNicknameModal = useRef(false)
  const [nickname, setNickname] = useState('')
  const [nicknameError, setNicknameError] = useState('')
  const [nicknameSuccess, setNicknameSuccess] = useState(false)

  // Nickname modal handling
  const openNicknameModal = useCallback(() => {
    showNicknameModal.current = true
    setNickname('')
    setNicknameError('')
    setNicknameSuccess(false)
  }, [])

  const closeNicknameModal = useCallback(() => {
    showNicknameModal.current = false
    setNickname('')
    setNicknameError('')
    setNicknameSuccess(false)
  }, [])

  const handleNicknameChange = useCallback((value) => {
    setNickname(value)
    setNicknameError('')
  }, [])

  const validateNickname = useCallback(async (name) => {
    if (!name || name.trim().length < 3) {
      setNicknameError('Никнейм должен быть не короче 3 символов')
      return false
    }
    if (name.trim().length > 20) {
      setNicknameError('Никнейм не может быть длиннее 20 символов')
      return false
    }
    // Check for invalid characters
    const invalidChars = /[^a-zA-Z0-9а-яА-ЯёЁ0-9\s_-]/
    if (invalidChars.test(name)) {
      setNicknameError('Никнейм может содержать только буквы, цифры, пробелы, дефисы и подчеркивания')
      return false
    }
    // Check uniqueness against locally stored users
    if (user?.id) {
      let users = []
      try { users = JSON.parse(localStorage.getItem('komaru_users') || '[]') } catch { users = [] }
      if (!Array.isArray(users)) users = []
      const existing = users.find(u => u && u.username === name && u.id !== user.id)
      if (existing) {
        setNicknameError('Этот никнейм уже занят. Выберите другой.')
        return false
      }
    }
    return true
  }, [user])

  const saveNickname = useCallback(async () => {
    if (!nickname.trim()) return

    const isValid = await validateNickname(nickname)
    if (!isValid) return

    try {
      // Save nickname to user profile
      const updatedUser = sanitizeUser({
        ...user,
        username: nickname.trim()
      })
      setUser(updatedUser)
      saveLocalUser(updatedUser)

      // Also save to server if authenticated
      const token = localStorage.getItem('komaru_token')
      if (token && !token.startsWith('local_token_')) {
        await api.updateProfile({ username: nickname.trim() })
      }

      setNicknameSuccess(true)
      // Close modal after short delay
      setTimeout(closeNicknameModal, 2000)
    } catch (e) {
      console.warn('Failed to save nickname:', e)
      setNicknameError('Не удалось сохранить никнейм. Попробуйте еще раз.')
    }
  }, [user, validateNickname, closeNicknameModal, saveLocalUser])

  // Auto-open nickname modal on first login if no nickname set
  useEffect(() => {
    // Check if user has a nickname (not default 'Игрок')
    const hasNickname = user && user.username && user.username !== 'Игрок' && !user.username.startsWith('Гость_')
    if (!hasNickname && user?.id && !nicknameSuccess) {
      // Small delay to ensure user is fully loaded
      const delay = user.id.includes('guest') ? 500 : 100
      const timer = setTimeout(() => {
        openNicknameModal()
      }, delay)
      return () => clearTimeout(timer)
    }
  }, [user, openNicknameModal, nicknameSuccess])

  const login = useCallback(async (email, password) => {
    try {
      const data = await api.login(email, password)
      api.setToken(data.token)
      localStorage.setItem('komaru_token', data.token)
      const cleanUser = sanitizeUser(data.user)
      setUser(cleanUser)
      setNicknameSuccess(false)
      // Save user and open nickname modal if needed
      saveLocalUser(cleanUser)
      return { token: data.token, user: cleanUser }
    } catch (e) {
      console.warn('Backend login failed, using local fallback:', e)
      const rawUsers = localStorage.getItem('komaru_users')
      let users = []
      try { users = JSON.parse(rawUsers || '[]') } catch { users = [] }

      const found = users.find(u => u && u.email === email)
      const userObj = sanitizeUser(found || {
        id: 'user_' + Date.now(),
        username: email ? email.split('@')[0] : 'Игрок',
        email: email,
        rating: { bullet: 400, blitz: 400, rapid: 400, classical: 400, puzzle: 400 },
        stats: { games: 0, wins: 0, losses: 0, draws: 0 },
        history: [],
        friends: []
      })
      const fakeToken = 'local_token_' + Date.now()
      api.setToken(fakeToken)
      localStorage.setItem('komaru_token', fakeToken)
      setUser(userObj)
      saveLocalUser(userObj)
      // Open nickname modal for new local accounts
      setTimeout(() => openNicknameModal(), 500)
      return { token: fakeToken, user: userObj }
    }
  }, [openNicknameModal, saveLocalUser])

  const register = useCallback(async (username, email, password) => {
    try {
      const data = await api.register(username, email, password)
      api.setToken(data.token)
      localStorage.setItem('komaru_token', data.token)
      const cleanUser = sanitizeUser(data.user)
      setUser(cleanUser)
      setNicknameSuccess(false)
      // Save user and open nickname modal if needed
      saveLocalUser(cleanUser)
      return { token: data.token, user: cleanUser }
    } catch (e) {
      console.warn('Backend register failed, using local fallback:', e)
      const newUser = sanitizeUser({
        id: 'user_' + Date.now(),
        username: username || (email ? email.split('@')[0] : 'Игрок'),
        email: email,
        rating: { bullet: 400, blitz: 400, rapid: 400, classical: 400, puzzle: 400 },
        stats: { games: 0, wins: 0, losses: 0, draws: 0 },
        history: [],
        friends: []
      })
      const fakeToken = 'local_token_' + Date.now()
      api.setToken(fakeToken)
      localStorage.setItem('komaru_token', fakeToken)
      setUser(newUser)
      saveLocalUser(newUser)
      // Open nickname modal for new local accounts
      setTimeout(() => openNicknameModal(), 500)
      return { token: fakeToken, user: newUser }
    }
  }, [openNicknameModal, saveLocalUser])

  const logout = useCallback(async () => {
    try { await api.logout() } catch {}
    api.setToken(null)
    localStorage.removeItem('komaru_local_user')
    localStorage.removeItem('komaru_token')
    setUser(null)
    setNicknameSuccess(false)
  }, [])

  const resetCache = useCallback(() => {
    localStorage.clear()
    api.setToken(null)
    setUser(null)
    setNicknameSuccess(false)
    window.location.hash = ''
    window.location.reload()
  }, [])

  // Background token validation - only if we have a token
  useEffect(() => {
    const token = localStorage.getItem('komaru_token')
    if (!token) {
      // No token - we're either logged in locally or not at all
      // Loading already set to false in initial state
      // But we still need to sanitize the raw user from localStorage
      if (user && !user.__sanitized) {
        const cleanUser = sanitizeUser({ ...user, __sanitized: true })
        setUser(cleanUser)
      }
      return
    }

    // Have token - validate with backend in background
    api.setToken(token)

    let cancelled = false
    api.getMe()
      .then(data => {
        if (cancelled) return
        // Merge server user with local user to preserve avatar, country, username, createdAt
        // BUT server wins for crown/admin fields (isCrownAdmin, isCreator, openedPacks)
        const serverUser = sanitizeUser(data.user)
        const mergedUser = {
          ...serverUser,
          // Local fields take priority for avatar, country, username, createdAt, bio
          avatar: user?.avatar || serverUser.avatar,
          country: user?.country || serverUser.country,
          username: user?.username || serverUser.username,
          createdAt: user?.createdAt || serverUser.createdAt,
          bio: user?.bio || serverUser.bio,
          anonymityEnabled: user?.anonymityEnabled ?? serverUser.anonymityEnabled,
          // Server ALWAYS wins for crown/admin fields (security)
          isCrownAdmin: serverUser.isCrownAdmin,
          isCreator: serverUser.isCreator,
          openedPacks: serverUser.openedPacks,
        }
        setUser(mergedUser)
        saveLocalUser(mergedUser)
      })
      .catch(e => {
        if (cancelled) return
        console.warn('Token validation failed, keeping local user:', e)
        // Don't clear localStorage or user on API failure!
        // Keep the locally saved user - they might be offline or using local-only account
        // Just clear the invalid token
        api.setToken(null)
        localStorage.removeItem('komaru_token')
        // Sanitize the local user if not already done
        if (user && !user.__sanitized) {
          const cleanUser = sanitizeUser({ ...user, __sanitized: true })
          setUser(cleanUser)
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => { cancelled = true }
  }, [user])

  const value = {
    user,
    setUser,
    loading,
    login,
    register,
    // guestLogin removed - no guest mode
    logout,
    resetCache,
    isAuthenticated: !!user,
    isGuest: false, // Guest mode removed - always false
    language,
    changeLanguage,
    geoCountry,
    changeCountry,
    updateUser,
    syncRating,
    // Nickname modal functions
    showNicknameModal: showNicknameModal,
    nickname,
    setNickname: setNickname,
    nicknameError,
    setNicknameError: setNicknameError,
    nicknameSuccess,
    setNicknameSuccess: setNicknameSuccess,
    openNicknameModal,
    closeNicknameModal,
    handleNicknameChange,
    saveNickname
  }

  // Listen for external auth events (e.g., Google OAuth callback)
  useEffect(() => {
    const handleAuthEvent = (event) => {
      const { token, user: userData } = event.detail
      if (token && userData) {
        api.setToken(token)
        localStorage.setItem('komaru_token', token)
        const cleanUser = sanitizeUser(userData)
        setUser(cleanUser)
        saveLocalUser(cleanUser)
        setNicknameSuccess(false)
      }
    }
    window.addEventListener('komaru:auth', handleAuthEvent)
    return () => window.removeEventListener('komaru:auth', handleAuthEvent)
  }, [])

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return context
}