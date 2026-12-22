import { useState, useRef, useEffect, useMemo } from 'react'
import { Globe, Flag, ChevronDown, Check, Sun, Moon, Trash2, Search, X, Eye, EyeOff, Palette, Pipette, Shield } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import { t, getCountryName, LANGUAGES } from '../../locales/translations'
import { getFlagEmoji } from '../../services/geoip'
import { ColorPicker } from './ColorPicker'
import { PIECE_SETS, DEFAULT_PIECE_SET, getBoardColors, getSavedPieceSet, getPieceAssetUrl, savePieceSet } from '../../utils/pieceSets'


// Board color schemes (default: blue-white, like Lichess)
const colorChannels = (color) => {
  if (color.startsWith('rgb')) return (color.match(/[\d.]+/g) || []).slice(0, 3).map(value => Math.round(Number(value))).join(' ')
  const value = Number.parseInt(color.replace('#', ''), 16)
  return `${(value >> 16) & 255} ${(value >> 8) & 255} ${value & 255}`
}

const BOARD_SCHEMES = [
  { id: 'blue-white', label: 'Голубо-белая', light: '#E0F2FE', dark: '#3298DB' },
  { id: 'green-black', label: 'Зелёно-кремовая', light: '#EEEED2', dark: '#779552' },
  { id: 'brown-blue', label: 'Коричневая классика', light: '#F0D9B5', dark: '#B58863' },
  { id: 'purple-orange', label: 'Лавандовая', light: '#E6C9F5', dark: '#A267B8' },
  { id: 'gray-red', label: 'Серо-сиреневая', light: '#F2F2F2', dark: '#9999FF' },
]

const BACKGROUND_OPTIONS = [
  { id: 'default', label: 'Default', color: '#0B0D10' },
  { id: 'dark', label: 'Dark', color: '#0B0D10' },
  { id: 'light', label: 'Light', color: '#F1F5F9' },
]

const COUNTRY_CODES = [
  'RU', 'KZ', 'KG', 'BY', 'US', 'CN', 'IN', 'DE', 'FR', 'GB',
  'JP', 'BR', 'CA', 'AU', 'ES', 'IT', 'KR', 'PL', 'NL', 'TR',
  'UA', 'VN', 'OTHER',
]

function SettingsView({ user, onNavigate }) {
  const { language, changeLanguage, geoCountry, changeCountry, resetCache, updateUser } = useAuth()
  const { theme, toggleTheme, isDark, setTheme } = useTheme()
  const lang = language || 'ru'
  const [showCountryDropdown, setShowCountryDropdown] = useState(false)
  const [showResetConfirm, setShowResetConfirm] = useState(false)
  const [languageSearch, setLanguageSearch] = useState('')
  const [selectedColor, setSelectedColor] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('komaru_accent_color') || '#00B4D8'
    }
    return '#00B4D8'
  })
  const countryRef = useRef(null)
  const languageRef = useRef(null)
  const [boardTab, setBoardTab] = useState('boards')
  const [boardScheme, setBoardScheme] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('komaru_board_scheme') || 'blue-white'
    }
    return 'blue-white'
  })
  const [customBoardColors, setCustomBoardColors] = useState(() => getBoardColors())
  const [pieceSetState, setPieceSetState] = useState(() => {
    if (typeof window !== 'undefined') {
      return getSavedPieceSet()
    }
    return DEFAULT_PIECE_SET
  })
  const [boardBg, setBoardBg] = useState(() => {
    if (typeof window !== 'undefined') return localStorage.getItem('komaru_board_bg') || 'default'
    return 'default'
  })
  const [customBackgroundImage, setCustomBackgroundImage] = useState(() => localStorage.getItem('komaru_board_bg_image') || '')

  // Filter languages based on search
  const filteredLanguages = useMemo(() => {
    if (!languageSearch) return LANGUAGES
    const search = languageSearch.toLowerCase()
    return LANGUAGES.filter(l =>
      l.label.toLowerCase().includes(search) ||
      l.code.toLowerCase().includes(search) ||
      l.short.toLowerCase().includes(search)
    )
  }, [languageSearch])

  // Combined useEffect for dropdown closing
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (countryRef.current && !countryRef.current.contains(event.target)) {
        setShowCountryDropdown(false)
      }
      if (languageRef.current && !languageRef.current.contains(event.target)) {
        setLanguageSearch('')
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const getCountry = (code) => ({
    code,
    name: getCountryName(code, lang),
    flag: getFlagEmoji(code),
  })

  const storedCountryCode = geoCountry || user?.country || 'RU'
  const currentCountry = getCountry(storedCountryCode === 'ANON' ? 'OTHER' : storedCountryCode)
  const activeBoardColors = boardScheme === 'custom'
    ? customBoardColors
    : BOARD_SCHEMES.find((scheme) => scheme.id === boardScheme) || BOARD_SCHEMES[0]

  // Save color theme to localStorage and apply CSS variables immediately
  const saveColorTheme = (color) => {
    setSelectedColor(color)
    localStorage.setItem('komaru_accent_color', color)

    // Apply color to CSS variables for immediate visual feedback
    if (typeof window !== 'undefined') {
      const root = document.documentElement
      const isDark = root.getAttribute('data-theme') === 'dark'

      const adjustColorBrightness = (hex, factor) => {
        const num = parseInt(hex.replace('#', ''), 16)
        const amt = Math.round(255 * factor)
        const r = Math.min(255, Math.max(0, ((num >> 16) & 0xff) * amt / 255))
        const g = Math.min(255, Math.max(0, (((num >> 8) & 0xff) * amt / 255)))
        const b = Math.min(255, Math.max(0, ((num & 0xff) * amt / 255)))
        return `rgb(${r}, ${g}, ${b})`
      }

      root.style.setProperty('--accent-primary', color)
      root.style.setProperty('--accent-hover', adjustColorBrightness(color, 1.5))
      root.style.setProperty('--accent-soft', adjustColorBrightness(color, 0.8))
      root.style.setProperty('--board-dark', isDark ? adjustColorBrightness(color, 0.6) : '#0284C7')
      root.style.setProperty('--board-light', isDark ? '#E0F2FE' : adjustColorBrightness(color, 0.95))

      // Also update komaru- prefix variables for consistency
      root.style.setProperty('--komaru-accent', color)
      root.style.setProperty('--komaru-accent-rgb', colorChannels(color))
      const accentHover = adjustColorBrightness(color, 1.5)
      const accentLight = adjustColorBrightness(color, 0.8)
      const accentDark = isDark ? adjustColorBrightness(color, 0.6) : '#0284C7'
      root.style.setProperty('--komaru-accent-hover', accentHover)
      root.style.setProperty('--komaru-accent-hover-rgb', colorChannels(accentHover))
      root.style.setProperty('--komaru-accent-light', accentLight)
      root.style.setProperty('--komaru-accent-light-rgb', colorChannels(accentLight))
      root.style.setProperty('--komaru-accent-dark', accentDark)
      root.style.setProperty('--komaru-accent-dark-rgb', colorChannels(accentDark))
      root.style.setProperty('--komaru-btn-primary-bg', color)
      root.style.setProperty('--komaru-btn-primary-hover', adjustColorBrightness(color, 1.5))
      root.style.setProperty('--komaru-btn-outline-border', color)
      root.style.setProperty('--komaru-btn-outline-text', color)
      root.style.setProperty('--komaru-btn-outline-hover-bg', adjustColorBrightness(color, 0.8))
    }
  }

  // Apply saved color on mount and when theme changes
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedColor = localStorage.getItem('komaru_accent_color')
      if (savedColor) {
        setSelectedColor(savedColor)
        // Apply the color to CSS variables
        const root = document.documentElement
        const isDark = root.getAttribute('data-theme') === 'dark'

        const adjustColorBrightness = (hex, factor) => {
          const num = parseInt(hex.replace('#', ''), 16)
          const amt = Math.round(255 * factor)
          const r = Math.min(255, Math.max(0, ((num >> 16) & 0xff) * amt / 255))
          const g = Math.min(255, Math.max(0, (((num >> 8) & 0xff) * amt / 255)))
          const b = Math.min(255, Math.max(0, ((num & 0xff) * amt / 255)))
          return `rgb(${r}, ${g}, ${b})`
        }

        root.style.setProperty('--accent-primary', savedColor)
        root.style.setProperty('--accent-hover', adjustColorBrightness(savedColor, 1.5))
        root.style.setProperty('--accent-soft', adjustColorBrightness(savedColor, 0.8))
        root.style.setProperty('--board-dark', isDark ? adjustColorBrightness(savedColor, 0.6) : '#0284C7')
        root.style.setProperty('--board-light', isDark ? '#E0F2FE' : adjustColorBrightness(savedColor, 0.95))

        root.style.setProperty('--komaru-accent', savedColor)
        root.style.setProperty('--komaru-accent-rgb', colorChannels(savedColor))
        const accentHover = adjustColorBrightness(savedColor, 1.5)
        const accentLight = adjustColorBrightness(savedColor, 0.8)
        const accentDark = isDark ? adjustColorBrightness(savedColor, 0.6) : '#0284C7'
        root.style.setProperty('--komaru-accent-hover', accentHover)
        root.style.setProperty('--komaru-accent-hover-rgb', colorChannels(accentHover))
        root.style.setProperty('--komaru-accent-light', accentLight)
        root.style.setProperty('--komaru-accent-light-rgb', colorChannels(accentLight))
        root.style.setProperty('--komaru-accent-dark', accentDark)
        root.style.setProperty('--komaru-accent-dark-rgb', colorChannels(accentDark))
        root.style.setProperty('--komaru-btn-primary-bg', savedColor)
        root.style.setProperty('--komaru-btn-primary-hover', adjustColorBrightness(savedColor, 1.5))
        root.style.setProperty('--komaru-btn-outline-border', savedColor)
        root.style.setProperty('--komaru-btn-outline-text', savedColor)
        root.style.setProperty('--komaru-btn-outline-hover-bg', adjustColorBrightness(savedColor, 0.8))
      }
    }
  }, [theme]) // Re-apply when theme changes

  // Apply board scheme to CSS variables
  const applyBoardScheme = (scheme) => {
    const root = document.documentElement
    root.style.setProperty('--komaru-board-dark', scheme.dark)
    root.style.setProperty('--komaru-board-light', scheme.light)
    root.style.setProperty('--board-dark', scheme.dark)
    root.style.setProperty('--board-light', scheme.light)
    localStorage.setItem('komaru_board_colors', JSON.stringify({ light: scheme.light, dark: scheme.dark }))
  }

  useEffect(() => {
    const scheme = boardScheme === 'custom' ? customBoardColors : BOARD_SCHEMES.find((item) => item.id === boardScheme) || BOARD_SCHEMES[0]
    applyBoardScheme(scheme)
  }, [boardScheme, customBoardColors])

  // Save board scheme to localStorage
  const saveBoardScheme = (schemeId) => {
    localStorage.setItem('komaru_board_scheme', schemeId)
  }

  // Save and apply board background to localStorage and CSS variables
  const saveBoardBg = (bgId) => {
    localStorage.setItem('komaru_board_bg', bgId)
  }

  const applyBoardBackground = (bgId) => {
    if (bgId === 'custom-image') return
    const background = BACKGROUND_OPTIONS.find((option) => option.id === bgId) || BACKGROUND_OPTIONS[0]
    document.documentElement.style.setProperty('--komaru-bg', background.color)
    document.documentElement.style.setProperty('--komaru-sbg', background.color)
  }

  useEffect(() => {
    applyBoardBackground(boardBg)
  }, [boardBg])

  useEffect(() => {
    if (customBackgroundImage) document.documentElement.style.setProperty('--komaru-page-bg-image', `url("${customBackgroundImage}")`)
    else document.documentElement.style.removeProperty('--komaru-page-bg-image')
  }, [customBackgroundImage])

  return (
    <div className="flex flex-col h-full w-full max-w-3xl mx-auto px-4 py-6 gap-6">
      <h1 className="text-2xl md:text-3xl font-bold text-komaru-text">
        {t('settings', lang)}
      </h1>

      {/* Language */}
      <div className="card p-6">
        <h2 className="text-lg font-semibold text-komaru-text mb-1 flex items-center gap-2">
          <Globe className="w-5 h-5 text-komaru-accent" />
          {lang === 'ru' ? 'Язык интерфейса' : lang === 'vi' ? 'Ngôn ngữ giao diện' : 'Interface language'}
        </h2>
        <p className="text-sm text-komaru-textMuted mb-4">
          {lang === 'ru'
            ? 'Выберите язык интерфейса. Выбор сохраняется и не зависит от вашего IP/VPN.'
            : lang === 'vi'
            ? 'Chọn ngôn ngữ giao diện. Lựa chọn của bạn được lưu và độc lập với IP/VPN.'
            : 'Choose the interface language. Your choice is saved and independent of your IP/VPN.'}
        </p>
        <div className="flex flex-col gap-2" ref={languageRef}>
          {/* Language search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-komaru-textMuted" />
            <input
              type="text"
              placeholder={lang === 'ru' ? 'Поиск языка...' : lang === 'vi' ? 'Tìm kiếm ngôn ngữ...' : 'Search language...'}
              value={languageSearch}
              onChange={(e) => setLanguageSearch(e.target.value)}
              className="w-full px-4 py-2 pl-10 pr-4 bg-komaru-bg border border-komaru-border rounded-xl text-komaru-text placeholder-komaru-textMuted focus:border-komaru-accent focus:outline-none transition-colors"
            />
            {languageSearch && (
              <button
                onClick={() => setLanguageSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 hover:bg-komaru-border rounded-full"
              >
                <X className="w-4 h-4 text-komaru-textMuted" />
              </button>
            )}
          </div>
          <div className="max-h-60 overflow-y-auto scrollbar-thin grid grid-cols-2 sm:grid-cols-3 gap-3">
            {filteredLanguages.map(l => (
              <button
                key={l.code}
                onClick={() => {
                  changeLanguage(l.code)
                  setLanguageSearch('')
                }}
                className={`flex items-center justify-between px-4 py-3 rounded-xl border transition-all ${
                  lang === l.code
                    ? 'border-komaru-accent bg-komaru-accent/10 text-komaru-text'
                    : 'border-komaru-border bg-komaru-bg text-komaru-textMuted hover:border-komaru-accent/50 hover:text-komaru-text'
                }`}
              >
                <span className="flex items-center gap-3">
                  <span className="text-xl">{l.flag}</span>
                  <span className="font-medium">{l.label}</span>
                  <span className="text-xs font-bold uppercase opacity-60">{l.short}</span>
                </span>
                {lang === l.code && <Check className="w-5 h-5 text-komaru-accent" />}
              </button>
            ))}
            {filteredLanguages.length === 0 && (
              <div className="px-4 py-3 text-center text-komaru-textMuted">
                {lang === 'ru' ? 'Язык не найден' : lang === 'vi' ? 'Không tìm thấy ngôn ngữ' : 'Language not found'}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Country */}
      <div className="card p-6">
        <h2 className="text-lg font-semibold text-komaru-text mb-1 flex items-center gap-2">
          <Flag className="w-5 h-5 text-komaru-accent" />
          {lang === 'ru' ? 'Страна' : lang === 'vi' ? 'Quốc gia' : 'Country'}
        </h2>
        <p className="text-sm text-komaru-textMuted mb-4">
          {lang === 'ru'
            ? 'Флаг и название страны в вашем профиле. По умолчанию страна определяется по вашему IP.'
            : lang === 'vi'
            ? 'Cờ và tên quốc gia trong hồ sơ của bạn. Mặc định được xác định theo IP của bạn.'
            : 'Flag and country name in your profile. By default detected from your IP.'}
        </p>
        <div className="relative" ref={countryRef}>
          <button
            onClick={() => setShowCountryDropdown(!showCountryDropdown)}
            className="w-full flex items-center justify-between px-4 py-3 bg-komaru-bg border border-komaru-border rounded-xl text-komaru-text hover:border-komaru-accent transition-colors"
          >
            <span className="flex items-center gap-3">
              <span className="text-xl">{currentCountry.flag}</span>
              <span className="font-medium">{currentCountry.name}</span>
              <span className="text-xs font-bold uppercase opacity-60">{currentCountry.code}</span>
            </span>
            <ChevronDown className="w-5 h-5 text-komaru-textMuted" />
          </button>
          {showCountryDropdown && (
            <div className="absolute top-full left-0 mt-2 w-full bg-komaru-card border border-komaru-border rounded-xl shadow-xl max-h-60 overflow-y-auto scrollbar-thin z-50">
              {COUNTRY_CODES.map(code => {
                const c = getCountry(code)
                return (
                  <button
                    key={code}
                    onClick={() => {
                      changeCountry(code)
                      setShowCountryDropdown(false)
                    }}
                    className={`w-full px-4 py-2.5 flex items-center justify-between text-left transition-colors ${
                      currentCountry.code === code
                        ? 'bg-komaru-accent/10 text-komaru-accent'
                        : 'text-komaru-textMuted hover:bg-komaru-border hover:text-komaru-text'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <span className="text-lg">{c.flag}</span>
                      <span>{c.name}</span>
                    </span>
                    {currentCountry.code === code && <Check className="w-4 h-4" />}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Theme */}
      <div className="card p-6">
        <h2 className="text-lg font-semibold text-komaru-text mb-1 flex items-center gap-2">
          {isDark ? <Sun className="w-5 h-5 text-yellow-400" /> : <Moon className="w-5 h-5 text-komaru-accent" />}
          {lang === 'ru' ? 'Тема оформления' : lang === 'vi' ? 'Chủ đề giao diện' : 'Theme'}
        </h2>
        <p className="text-sm text-komaru-textMuted mb-4">
          {lang === 'ru'
            ? 'Тёмная или светлая тема интерфейса.'
            : lang === 'vi'
            ? 'Giao diện tối hoặc sáng.'
            : 'Dark or light interface theme.'}
        </p>
        <button
          onClick={toggleTheme}
          className="btn-outline flex items-center gap-2"
        >
          {isDark ? <Sun className="w-5 h-5 text-yellow-400" /> : <Moon className="w-5 h-5" />}
          {isDark
            ? (lang === 'ru' ? 'Светлая тема' : lang === 'vi' ? 'Chủ đề sáng' : 'Light theme')
            : (lang === 'ru' ? 'Тёмная тема' : lang === 'vi' ? 'Chủ đề tối' : 'Dark theme')}
        </button>

        {/* Color Theme Selector */}
        <div className="mt-6 border-t border-komaru-border pt-6">
          <h2 className="text-lg font-semibold text-komaru-text mb-1 flex items-center gap-2">
            {lang === 'ru' ? 'Цветовая тема' : lang === 'vi' ? 'Màu chủ đề' : 'Color Theme'}
          </h2>
          <p className="text-sm text-komaru-textMuted mb-4">
            {lang === 'ru'
              ? 'Выберите цветовую тему для фигур и доски. Выбор сохраняется в локальном хранилище.'
              : lang === 'vi'
              ? 'Chọn chủ đề màu cho cờ và bàn. Lựa chọn của bạn được lưu trong bộ nhớ cục bộ.'
              : 'Select a color theme for pieces and board. Your choice is saved in local storage.'}
          </p>
          <div className="flex flex-col gap-3">
            {/* Paint-style color picker */}
            <ColorPicker
              color={selectedColor || '#00B4D8'}
              onChange={setSelectedColor}
              onSave={saveColorTheme}
              lang={lang}
            />
          </div>
        </div>
      </div>

      {/* Board & Pieces Section */}
      <div className="card p-6">
        <h2 className="text-lg font-semibold text-komaru-text mb-1 flex items-center gap-2">
          {lang === 'ru' ? 'Доска и фигуры' : lang === 'vi' ? 'Bàn và quân cờ' : 'Board & Pieces'}
        </h2>
        <p className="text-sm text-komaru-textMuted mb-4">
          {lang === 'ru'
            ? 'Выберите цветовую схему доски, набор фигур и фон. Выбор сохраняется в локальном хранилище.'
            : lang === 'vi'
            ? 'Chọn màu sắc bàn, bộ quân cờ và nền. Lựa chọn của bạn được lưu trong bộ nhớ cục bộ.'
            : 'Choose board color scheme, piece set and background. Your choice is saved in local storage.'}
        </p>

        <div className="flex flex-col lg:flex-row gap-6">
          {/* Left: Tabs & controls */}
          <div className="flex-1 min-w-0">
            {/* Tabs */}
            <div className="flex border-b border-komaru-border mb-6">
              <button
                onClick={() => setBoardTab('boards')}
                className={`flex items-center gap-2 px-4 py-3 border-b-2 font-medium transition-colors ${
                  boardTab === 'boards'
                    ? 'border-komaru-accent text-komaru-accent'
                    : 'border-transparent text-komaru-textMuted hover:text-komaru-text'
                }`}
              >
                {lang === 'ru' ? 'Доски' : lang === 'vi' ? 'Bàn' : 'Boards'}
              </button>
              <button
                onClick={() => setBoardTab('pieces')}
                className={`flex items-center gap-2 px-4 py-3 border-b-2 font-medium transition-colors ${
                  boardTab === 'pieces'
                    ? 'border-komaru-accent text-komaru-accent'
                    : 'border-transparent text-komaru-textMuted hover:text-komaru-text'
                }`}
              >
                {lang === 'ru' ? 'Фигуры' : lang === 'vi' ? 'Quân cờ' : 'Pieces'}
              </button>
              <button
                onClick={() => setBoardTab('background')}
                className={`flex items-center gap-2 px-4 py-3 border-b-2 font-medium transition-colors ${
                  boardTab === 'background'
                    ? 'border-komaru-accent text-komaru-accent'
                    : 'border-transparent text-komaru-textMuted hover:text-komaru-text'
                }`}
              >
                {lang === 'ru' ? 'Фон' : lang === 'vi' ? 'Nền' : 'Background'}
              </button>
            </div>

            {/* Boards tab content */}
            {boardTab === 'boards' && (
              <>
                <p className="text-sm text-komaru-textMuted mb-4">
                  {lang === 'ru'
                    ? 'Цветовая схема доски по умолчанию — голубо-белая.'
                    : lang === 'vi'
                    ? 'Màu sẵn của bàn cờ mặc định là trắng xanh.'
                    : 'Default board color scheme is blue-white.'}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {BOARD_SCHEMES.map((scheme) => (
                    <button
                      key={scheme.id}
                      onClick={() => {
                        setBoardScheme(scheme.id)
                        saveBoardScheme(scheme.id)
                        applyBoardScheme(scheme)
                      }}
                      className={`flex items-center gap-3 px-4 py-4 rounded-xl border transition-all ${
                        boardScheme === scheme.id
                          ? 'border-komaru-accent bg-komaru-accent/10 text-komaru-text'
                          : 'border-komaru-border bg-komaru-bg text-komaru-textMuted hover:border-komaru-accent/50 hover:text-komaru-text'
                      }`}
                    >
                      <div className="w-10 h-10 rounded-lg border border-komaru-border flex items-center justify-center overflow-hidden relative">
                        <div className="absolute inset-0 flex">
                          <div className="w-1/2 h-full" style={{ backgroundColor: scheme.light }} />
                          <div className="w-1/2 h-full" style={{ backgroundColor: scheme.dark }} />
                        </div>
                      </div>
                      <div>
                        <span className="font-medium text-komaru-text">{scheme.label}</span>
                      </div>
                      {boardScheme === scheme.id && <Check className="w-4 h-4 text-komaru-accent ml-auto" />}
                    </button>
                  ))}
                </div>
                <div className="mt-5 rounded-xl border border-komaru-border p-4">
                  <p className="mb-3 text-sm font-semibold text-komaru-text">Свои цвета клеток</p>
                  <div className="grid grid-cols-2 gap-4">
                    <label className="flex items-center gap-3 text-sm text-komaru-textMuted">Светлая<input type="color" value={customBoardColors.light} onChange={(event) => { const colors = { ...customBoardColors, light: event.target.value }; setCustomBoardColors(colors); setBoardScheme('custom'); saveBoardScheme('custom') }} className="h-10 w-full cursor-pointer rounded border border-komaru-border bg-komaru-bg p-1" /></label>
                    <label className="flex items-center gap-3 text-sm text-komaru-textMuted">Тёмная<input type="color" value={customBoardColors.dark} onChange={(event) => { const colors = { ...customBoardColors, dark: event.target.value }; setCustomBoardColors(colors); setBoardScheme('custom'); saveBoardScheme('custom') }} className="h-10 w-full cursor-pointer rounded border border-komaru-border bg-komaru-bg p-1" /></label>
                  </div>
                </div>
              </>
            )}

            {/* Pieces tab content */}
            {boardTab === 'pieces' && (
              <>
                <p className="text-sm text-komaru-textMuted mb-4">
                  {lang === 'ru'
                    ? 'Выберите набор фигур. Выбор сохраняется в локальном хранилище.'
                    : lang === 'vi'
                    ? 'Chọn bộ quân cờ. Lựa chọn của bạn được lưu trong bộ nhớ cục bộ.'
                    : 'Choose a piece set. Your choice is saved in local storage.'}
                </p>
                <div className="flex flex-col gap-2">
                  {PIECE_SETS.map((pieceSet) => (
                    <button
                      key={pieceSet.id}
                      onClick={() => {
                        savePieceSet(pieceSet.id)
                        setPieceSetState(pieceSet.id)
                        if (typeof window !== 'undefined') {
                          const root = document.documentElement
                          root.style.setProperty('--komaru-piece-set', pieceSet.id)
                        }
                      }}
                      className={`flex items-center justify-between px-4 py-3 rounded-xl border transition-all ${
                        pieceSetState === pieceSet.id
                          ? 'border-komaru-accent bg-komaru-accent/10 text-komaru-text'
                          : 'border-komaru-border bg-komaru-bg text-komaru-textMuted hover:border-komaru-accent/50 hover:text-komaru-text'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <img src={getPieceAssetUrl(pieceSet.id, 'wK')} alt="Король" className="w-8 h-8 object-contain" loading="lazy" onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = '/pieces/lichess/cburnett/wK.svg' }} />
                        <img src={getPieceAssetUrl(pieceSet.id, 'wN')} alt="Конь" className="w-8 h-8 object-contain" loading="lazy" onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = '/pieces/lichess/cburnett/wN.svg' }} />
                        <span className="font-medium">{pieceSet.label}</span>
                      </span>
                      {pieceSetState === pieceSet.id && <Check className="w-5 h-5 text-komaru-accent" />}
                    </button>
                  ))}
                </div>
              </>
            )}

            {/* Background tab content */}
            {boardTab === 'background' && (
              <>
                <p className="text-sm text-komaru-textMuted mb-4">
                  {lang === 'ru'
                    ? 'Фон приложения. Выбор сохраняется в локальном хранилище.'
                    : lang === 'vi'
                    ? 'Nền tảng ứng dụng. Lựa chọn của bạn được lưu trong bộ nhớ cục bộ.'
                    : 'Application background. Your choice is saved in local storage.'}
                </p>
                <div className="grid grid-cols-3 gap-3">
                  {BACKGROUND_OPTIONS.map((bg) => (
                    <button
                      key={bg.id}
                      onClick={() => {
                        setBoardBg(bg.id)
                        saveBoardBg(bg.id)
                        localStorage.removeItem('komaru_board_bg_image')
                        setCustomBackgroundImage('')
                        if (typeof window !== 'undefined') {
                          applyBoardBackground(bg.id)
                        }
                      }}
                      className={`flex items-center justify-between px-4 py-3 rounded-xl border transition-all ${
                        boardBg === bg.id
                          ? 'border-komaru-accent bg-komaru-accent/10 text-komaru-text'
                          : 'border-komaru-border bg-komaru-bg text-komaru-textMuted hover:border-komaru-accent/50 hover:text-komaru-text'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <span className="w-8 h-8 rounded-lg border border-komaru-border" style={{ backgroundColor: bg.color }} />
                        <span className="font-medium">{bg.label}</span>
                      </span>
                      {boardBg === bg.id && <Check className="w-5 h-5 text-komaru-accent" />}
                    </button>
                  ))}
                </div>
                <label className="mt-4 block space-y-2 text-sm text-komaru-text">
                  <span>Загрузить фон игрового экрана (до 2 МБ)</span>
                  <input type="file" accept="image/*" className="block w-full text-sm text-komaru-textMuted" onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (!file) return
                    if (!file.type.startsWith('image/') || file.size > 2 * 1024 * 1024) {
                      window.alert('Выберите изображение размером не более 2 МБ.')
                      event.target.value = ''
                      return
                    }
                    const reader = new FileReader()
                    reader.onload = () => {
                      const image = String(reader.result || '')
                      localStorage.setItem('komaru_board_bg_image', image)
                      setCustomBackgroundImage(image)
                      setBoardBg('custom-image')
                      saveBoardBg('custom-image')
                    }
                    reader.readAsDataURL(file)
                  }} />
                  {customBackgroundImage && <button type="button" onClick={() => { localStorage.removeItem('komaru_board_bg_image'); setCustomBackgroundImage(''); setBoardBg('default'); saveBoardBg('default') }} className="btn-ghost text-xs">Убрать изображение</button>}
                </label>
              </>
            )}
          </div>

          {/* Right: Live board preview with figures */}
          <div className="w-full max-w-sm lg:w-72 aspect-square grid grid-cols-8 grid-rows-8 border border-komaru-border rounded-xl overflow-hidden shadow-lg">
            {Array.from({ length: 64 }, (_, i) => {
              const row = Math.floor(i / 8)
              const col = i % 8
              const type = row === 0 || row === 7
                ? ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'][col]
                : row === 1 || row === 6 ? 'P' : null
              const color = row < 2 ? 'b' : 'w'
              return (
                <div key={i} className="aspect-square flex items-center justify-center" style={{ backgroundColor: (row + col) % 2 === 0 ? activeBoardColors.light : activeBoardColors.dark }}>
                  {type && <img src={getPieceAssetUrl(pieceSetState, `${color}${type}`)} alt={`${color === 'w' ? 'Белые' : 'Чёрные'} ${type}`} className="w-[88%] h-[88%] object-contain" loading="lazy" onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = `/pieces/lichess/cburnett/${color}${type}.svg` }} />}
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Danger zone */}
      <div className="card p-6 border-red-500/30">
        <h2 className="text-lg font-semibold text-red-400 mb-1 flex items-center gap-2">
          <Trash2 className="w-5 h-5" />
          {lang === 'ru' ? 'Опасная зона' : lang === 'vi' ? 'Khu vực nguy hiểm' : 'Danger zone'}
        </h2>
        <p className="text-sm text-komaru-textMuted mb-4">
          {lang === 'ru'
            ? 'Сбросить все локальные данные (профиль, настройки языка и страны) и перезагрузить страницу.'
            : lang === 'vi'
            ? 'Đặt lại mọi dữ liệu cục bộ (hồ sơ, cài đặt ngôn ngữ và quốc gia) và tải lại trang.'
            : 'Reset all local data (profile, language and country settings) and reload the page.'}
        </p>
        {!showResetConfirm ? (
          <button
            onClick={() => setShowResetConfirm(true)}
            className="px-4 py-2 rounded-lg bg-red-500/10 text-red-400 border border-red-500/30 hover:bg-red-500/20 transition-colors font-medium"
          >
            {lang === 'ru' ? 'Сбросить всё' : lang === 'vi' ? 'Đặt lại tất cả' : 'Reset everything'}
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-sm text-red-400">
              {lang === 'ru' ? 'Вы уверены?' : lang === 'vi' ? 'Bạn chắc chắn?' : 'Are you sure?'}
            </span>
            <button
              onClick={resetCache}
              className="px-4 py-2 rounded-lg bg-red-500 text-white font-medium hover:bg-red-600 transition-colors"
            >
              {lang === 'ru' ? 'Да, сбросить' : lang === 'vi' ? 'Đúng, đặt lại' : 'Yes, reset'}
            </button>
            <button
              onClick={() => setShowResetConfirm(false)}
              className="btn-outline"
            >
              {t('cancel', lang)}
            </button>
          </div>
        )}
      </div>

      {/* Anonymity Settings */}
      <div className="card p-6">
        <h2 className="text-lg font-semibold text-komaru-text mb-1 flex items-center gap-2">
          {user?.anonymityEnabled ? <EyeOff className="w-5 h-5 text-komaru-accent" /> : <Eye className="w-5 h-5 text-komaru-accent" />}
          {lang === 'ru' ? 'Анонимность' : lang === 'vi' ? 'Ẩn danh' : 'Anonymity'}
        </h2>
        <p className="text-sm text-komaru-textMuted mb-4">
          {lang === 'ru'
            ? 'Скрыть ваш никнейм и флаг страны в партиях от оппонентов.'
            : lang === 'vi'
            ? 'Ẩn biệt danh và cờ quốc gia của bạn trong các ván cờ với đối thủ.'
            : 'Hide your nickname and country flag from opponents in games.'}
        </p>
        <button
          onClick={() => updateUser({ anonymityEnabled: !user?.anonymityEnabled })}
          className={`btn-outline flex items-center gap-2 ${user?.anonymityEnabled ? 'border-komaru-accent text-komaru-accent' : ''}`}
        >
          {user?.anonymityEnabled ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
          {user?.anonymityEnabled
            ? (lang === 'ru' ? 'Анонимность включена' : lang === 'vi' ? 'Đã bật ẩn danh' : 'Anonymity enabled')
            : (lang === 'ru' ? 'Анонимность выключена' : lang === 'vi' ? 'Đã tắt ẩn danh' : 'Anonymity disabled')}
        </button>
      </div>
    </div>
  )
}

export default SettingsView

