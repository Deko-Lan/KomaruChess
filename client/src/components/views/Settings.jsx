import { useState, useRef, useEffect } from 'react'
import { Globe, Flag, ChevronDown, Check, Sun, Moon, Trash2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import { t, getCountryName } from '../../locales/translations'
import { getFlagEmoji } from '../../services/geoip'

const LANGUAGES = [
  { code: 'ru', label: 'Русский', short: 'RU', flag: '🇷🇺' },
  { code: 'vi', label: 'Tiếng Việt', short: 'VI', flag: '🇻🇳' },
  { code: 'en', label: 'English', short: 'EN', flag: '🇬🇧' },
]

const COUNTRY_CODES = [
  'RU', 'KZ', 'KG', 'BY', 'US', 'CN', 'IN', 'DE', 'FR', 'GB',
  'JP', 'BR', 'CA', 'AU', 'ES', 'IT', 'KR', 'PL', 'NL', 'TR',
  'UA', 'VN', 'OTHER', 'ANON',
]

function SettingsView({ user, onNavigate }) {
  const { language, changeLanguage, geoCountry, changeCountry, resetCache } = useAuth()
  const { theme, toggleTheme, isDark, setTheme } = useTheme()
  const lang = language || 'ru'
  const [showCountryDropdown, setShowCountryDropdown] = useState(false)
  const [showResetConfirm, setShowResetConfirm] = useState(false)
  const [selectedColor, setSelectedColor] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('komaru_accent_color') || '#00B4D8'
    }
    return '#00B4D8'
  })
  const countryRef = useRef(null)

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

  const getCountry = (code) => ({
    code,
    name: getCountryName(code, lang),
    flag: getFlagEmoji(code),
  })

  const currentCountry = getCountry(geoCountry || user?.country || 'RU')

  // Save color theme to localStorage
  const saveColorTheme = (color) => {
    setSelectedColor(color)
    localStorage.setItem('komaru_accent_color', color)
    // Update CSS variables via inline style or class
    const root = document.documentElement
    root.style.setProperty('--accent-primary', color)
    root.style.setProperty('--accent-hover', adjustColorBrightness(color, 1.5))
    root.style.setProperty('--accent-soft', adjustColorBrightness(color, 0.8))
    // Board colors - derive from accent
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark'
    const boardDark = isDark ? adjustColorBrightness(color, 0.6) : '#0284C7'
    const boardLight = isDark ? '#E0F2FE' : adjustColorBrightness(color, 0.95)
    root.style.setProperty('--board-dark', boardDark)
    root.style.setProperty('--board-light', boardLight)
  }

  // Helper to adjust color brightness
  const adjustColorBrightness = (hex, factor) => {
    const num = parseInt(hex.replace('#', ''), 16)
    const amt = Math.round(255 * factor)
    const r = Math.min(255, Math.max(0, ((num >> 16) & 0xff) * amt / 255))
    const g = Math.min(255, Math.max(0, (((num >> 8) & 0xff) * amt / 255)))
    const b = Math.min(255, Math.max(0, ((num & 0xff) * amt / 255)))
    return `rgb(${r}, ${g}, ${b})`
  }

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedColor = localStorage.getItem('komaru_accent_color')
      if (savedColor) {
        setSelectedColor(savedColor)
        const root = document.documentElement
        root.style.setProperty('--accent-primary', savedColor)
        root.style.setProperty('--accent-hover', adjustColorBrightness(savedColor, 1.5))
        root.style.setProperty('--accent-soft', adjustColorBrightness(savedColor, 0.8))
        const isDark = root.getAttribute('data-theme') === 'dark'
        root.style.setProperty('--board-dark', isDark ? adjustColorBrightness(savedColor, 0.6) : '#0284C7')
        root.style.setProperty('--board-light', isDark ? '#E0F2FE' : adjustColorBrightness(savedColor, 0.95))
      }
    }
  }, [])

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
        <div className="flex flex-col gap-2">
          {LANGUAGES.map(l => (
            <button
              key={l.code}
              onClick={() => changeLanguage(l.code)}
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
                      (geoCountry || user?.country) === code
                        ? 'bg-komaru-accent/10 text-komaru-accent'
                        : 'text-komaru-textMuted hover:bg-komaru-border hover:text-komaru-text'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <span className="text-lg">{c.flag}</span>
                      <span>{c.name}</span>
                    </span>
                    {(geoCountry || user?.country) === code && <Check className="w-4 h-4" />}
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
        <div className="card p-6">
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
            {/* Preset colors grid */}
            <div className="grid grid-cols-4 gap-2">
              {['#00B4D8', '#10B981', '#8B5CF6', '#EC4899', '#F97316', '#EF4444', '#EAB308', '#3B82F6'].map((color, idx) => (
                <button
                  key={idx}
                  onClick={() => setSelectedColor(color)}
                  className={`w-10 h-10 rounded-full border-2 transition-all duration-150 ${
                    selectedColor === color
                      ? 'border-komaru-accent shadow-lg shadow-komaru-accent/30'
                      : 'border-transparent'
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>

            {/* Custom color picker */}
            <div className="flex gap-3">
              <label className="flex items-center gap-2 text-sm text-komaru-textMuted">
                <span>{lang === 'ru' ? 'Кастомный' : lang === 'vi' ? 'Tùy chỉnh' : 'Custom'}</span>
                <input
                  type="color"
                  value={selectedColor || '#00B4D8'}
                  onChange={(e) => setSelectedColor(e.target.value)}
                  className="w-14 h-14 rounded-border appearance-none border border-komaru-border"
                />
              </label>

              {/* Save button */}
              <button
                onClick={() => saveColorTheme(selectedColor || '#00B4D8')}
                className="px-4 py-2 rounded-lg bg-komaru-accent text-white font-medium hover:bg-komaru-accentDark transition-colors"
              >
                {lang === 'ru' ? 'Сохранить' : lang === 'vi' ? 'Lưu' : 'Save'}
              </button>
            </div>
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
    </div>
  )
}

export default SettingsView
