import { memo, useState, useRef, useEffect, useMemo, useCallback } from 'react'
import { Globe, Flag, ChevronDown, Check, Sun, Moon, Trash2, Search, X, Eye, EyeOff, Lock, Volume2, VolumeX, ShoppingBag } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useTheme } from '../../context/ThemeContext'
import { t, getCountryName, LANGUAGES } from '../../locales/translations'
import CountryFlag, { LANGUAGE_FLAG_CODES } from '../CountryFlag'
import { ColorPicker } from './ColorPicker'
import { PIECE_SETS, FREE_PIECE_SETS, EXCLUSIVE_PIECE_SETS, applyBoardColors as setBoardColorScheme, getBoardColors, getSavedPieceSet, getPieceAssetUrl, handlePieceImageError, getPieceSetDefinition, getPieceSetProgress, getPieceSetUnlockLabel, isPieceSetUnlocked, savePieceSet } from '../../utils/pieceSets'
import { getKomaruWallet } from '../../utils/komaruWallet.js'
import { ANNOTATION_COLORS, getSavedAnnotationColor, saveAnnotationColor } from '../../utils/annotationColors'
import { getSavedAudioEnabled, saveAudioEnabled, getSavedAudioVolume, saveAudioVolume, AUDIO_THEMES, SOUND_SLOTS, getAudioPrefs, saveAudioTheme, saveAudioToggle, saveCustomSound } from '../../utils/audioSettings.js'
import { previewSoundSlot } from '../../hooks/useAudio'
import FontSelector from '../FontSelector'
import Switch from '../Switch'
import { readBoardPrefs, saveBoardPrefs, readPageTransitions, savePageTransitions, ANIMATION_SPEEDS, BOARD_ARROW_COLORS, getBoardSize, setBoardSize as persistBoardSize, BOARD_SIZES } from '../../utils/boardPrefs'


// Board color schemes (default: blue-white, like Lichess)
const colorChannels = (color) => {
  if (color.startsWith('rgb')) return (color.match(/[\d.]+/g) || []).slice(0, 3).map(value => Math.round(Number(value))).join(' ')
  const value = Number.parseInt(color.replace('#', ''), 16)
  return `${(value >> 16) & 255} ${(value >> 8) & 255} ${value & 255}`
}

const BOARD_SCHEMES = [
  { id: 'blue-white', label: 'Голубо-белая', labelEn: 'Blue and white', labelVi: 'Xanh và trắng', light: '#E0F2FE', dark: '#3298DB' },
  { id: 'green-black', label: 'Зелёно-кремовая', labelEn: 'Green and cream', labelVi: 'Xanh lá và kem', light: '#EEEED2', dark: '#779552' },
  { id: 'brown-blue', label: 'Коричневая классика', labelEn: 'Classic brown', labelVi: 'Nâu cổ điển', light: '#F0D9B5', dark: '#B58863' },
  { id: 'purple-orange', label: 'Лавандовая', labelEn: 'Lavender', labelVi: 'Tím oải hương', light: '#E6C9F5', dark: '#A267B8' },
  { id: 'gray-red', label: 'Серо-сиреневая', labelEn: 'Gray and lilac', labelVi: 'Xám và tím nhạt', light: '#F2F2F2', dark: '#9999FF' },
  { id: 'neon', label: 'Неоновая', labelEn: 'Neon', labelVi: 'Neon', light: '#E9F8FF', dark: '#1D6B91', premium: true },
  { id: 'marble', label: 'Мрамор', labelEn: 'Marble', labelVi: 'Đá cẩm thạch', light: '#F5F1EA', dark: '#77756E', premium: true },
  { id: 'emerald', label: 'Изумрудная', labelEn: 'Emerald', labelVi: 'Ngọc lục bảo', light: '#D6F0E0', dark: '#0F6B4F', premium: true },
  { id: 'royal', label: 'Королевская', labelEn: 'Royal', labelVi: 'Hoàng gia', light: '#E8DBFF', dark: '#59369B', premium: true },
]

const BACKGROUND_OPTIONS = [
  { id: 'default', label: 'По умолчанию', labelEn: 'Default', labelVi: 'Mặc định', color: '#0B0D10' },
  { id: 'dark', label: 'Тёмный', labelEn: 'Dark', labelVi: 'Tối', color: '#0B0D10' },
  { id: 'light', label: 'Светлый', labelEn: 'Light', labelVi: 'Sáng', color: '#F1F5F9' },
]

const COUNTRY_CODES = [
  'RU', 'KZ', 'KG', 'BY', 'US', 'CN', 'IN', 'DE', 'FR', 'GB',
  'JP', 'BR', 'CA', 'AU', 'ES', 'IT', 'KR', 'PL', 'NL', 'TR',
  'UA', 'VN', 'NO', 'UZ', 'AM', 'AZ', 'OTHER',
]

const PIECE_PAGE_SIZE = 24
const PIECE_PREVIEW_KEYS = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP']

// Compact segmented choice (used for instantly-applied personalisation options).
function SegmentedChoice({ options, value, onChange, testId }) {
  return (
    <div role="group" data-testid={testId} className="inline-flex divide-x divide-komaru-border overflow-hidden rounded-lg border border-komaru-border">
      {options.map(([optionValue, label]) => (
        <button key={optionValue} type="button" aria-pressed={value === optionValue} onClick={() => onChange(optionValue)} className={`whitespace-nowrap px-3 py-1.5 text-sm font-medium transition-colors ${value === optionValue ? 'bg-komaru-accent/15 text-komaru-accent' : 'bg-komaru-bg text-komaru-textMuted hover:text-komaru-text'}`}>{label}</button>
      ))}
    </div>
  )
}

const PIECE_THUMB_KEYS = ['wK', 'wN', 'bQ', 'bP']
const PREVIEW_BACK_RANK = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R']
const PREVIEW_FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']

// Square thumbnail, memoised so that picking a set re-renders two cards instead of the whole catalogue.
const PieceSetCard = memo(function PieceSetCard({ pieceSet, unlocked, selected, name, condition, onPick }) {
  return (
    <button type="button" data-piece-set-id={pieceSet.id} data-piece-set-locked={!unlocked} aria-pressed={selected} onClick={() => onPick(pieceSet, unlocked)} className="group min-w-0 text-left">
      <span className={`relative block aspect-square overflow-hidden rounded-xl border-2 bg-komaru-sbg/60 p-1.5 transition-colors ${selected ? 'border-komaru-accent' : unlocked ? 'border-komaru-border group-hover:border-komaru-accent/50' : 'border-komaru-border/70 group-hover:border-komaru-accent/40'}`}>
        <span className="grid h-full w-full grid-cols-2 grid-rows-2 gap-0.5" aria-hidden="true">
          {PIECE_THUMB_KEYS.map(pieceKey => <img key={pieceKey} src={getPieceAssetUrl(pieceSet.id, pieceKey)} alt="" onError={(event) => handlePieceImageError(event, pieceKey)} className="h-full w-full object-contain" loading="lazy" decoding="async" style={pieceSet.filter === 'none' ? undefined : { filter: pieceSet.filter }} />)}
        </span>
        {selected && <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-green-500 text-white"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>}
        {!unlocked && <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white"><Lock className="h-3 w-3" aria-hidden="true" /></span>}
      </span>
      <span data-piece-name className="mt-1.5 block break-words text-xs font-semibold leading-tight text-komaru-text">{name}</span>
      {!unlocked && <span className="mt-0.5 block text-[10px] leading-tight text-amber-400">{condition}</span>}
    </button>
  )
})

// Live fragment of a board (white's half) with the chosen colours, pieces, coordinates and last-move highlight.
function BoardFragmentPreview({ colors, pieceSetId, pieceFilter, coordsOutside, coordsHidden = false, highlightLast, pageBg, lang }) {
  const showCoords = !coordsHidden
  const ranks = [4, 3, 2, 1]
  const pieceAt = (file, rank) => {
    if (rank === 1) return `w${PREVIEW_BACK_RANK[PREVIEW_FILES.indexOf(file)]}`
    if (rank === 2) return file === 'e' ? null : 'wP'
    if (rank === 4 && file === 'e') return 'wP'
    return null
  }
  return (
    <div data-testid="settings-board-preview" data-coords={coordsOutside ? 'outside' : 'inside'} className="rounded-xl border border-komaru-border p-3" style={{ backgroundColor: pageBg }}>
      <div className={`relative ${showCoords && coordsOutside ? 'pb-5 pl-5' : ''}`}>
        <div className="grid grid-cols-8 overflow-hidden rounded-lg border border-komaru-border shadow-lg">
          {ranks.flatMap(rank => PREVIEW_FILES.map((file, col) => {
            const dark = (col + rank) % 2 === 1
            const piece = pieceAt(file, rank)
            const labelColor = dark ? colors.light : colors.dark
            const last = highlightLast && file === 'e' && (rank === 2 || rank === 4)
            return (
              <div key={`${file}${rank}`} data-preview-cell={`${file}${rank}`} className="relative aspect-square" style={{ backgroundColor: dark ? colors.dark : colors.light }}>
                {last && <span data-last-move-highlight className="absolute inset-0" style={{ backgroundColor: 'rgba(255, 221, 51, 0.45)' }} />}
                {piece && <img src={getPieceAssetUrl(pieceSetId, piece)} alt="" className="absolute inset-[6%] h-[88%] w-[88%] object-contain" style={pieceFilter === 'none' ? undefined : { filter: pieceFilter }} />}
                {showCoords && !coordsOutside && col === 0 && <span className="absolute left-0.5 top-0 text-[10px] font-bold leading-none" style={{ color: labelColor }}>{rank}</span>}
                {showCoords && !coordsOutside && rank === 1 && <span className="absolute bottom-0 right-0.5 text-[10px] font-bold leading-none" style={{ color: labelColor }}>{file}</span>}
              </div>
            )
          }))}
        </div>
        {showCoords && coordsOutside && (
          <>
            <div aria-hidden="true" className="absolute left-0 top-0 flex w-5 flex-col text-[11px] font-semibold text-komaru-textMuted" style={{ height: 'calc(100% - 1.25rem)' }}>
              {ranks.map(rank => <span key={rank} className="flex flex-1 items-center justify-center">{rank}</span>)}
            </div>
            <div aria-hidden="true" className="absolute bottom-0 left-5 right-0 flex h-5 text-[11px] font-semibold text-komaru-textMuted">
              {PREVIEW_FILES.map(file => <span key={file} className="flex flex-1 items-center justify-center">{file}</span>)}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function SettingsView({ user, onNavigate }) {
  const { language, changeLanguage, geoCountry, changeCountry, resetCache, updateUser } = useAuth()
  const { theme, toggleTheme, isDark } = useTheme()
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
  const [boardSize, setBoardSizeState] = useState(getBoardSize)
  const [draftScheme, setDraftScheme] = useState(() => (typeof window !== 'undefined' ? localStorage.getItem('komaru_board_scheme') : null) || 'blue-white')
  const [savedBoardPrefs, setSavedBoardPrefs] = useState(readBoardPrefs)
  const [draftCoordsPosition, setDraftCoordsPosition] = useState(() => readBoardPrefs().coordsPosition)
  const [draftHighlight, setDraftHighlight] = useState(() => readBoardPrefs().highlightLast)
  const [personal, setPersonal] = useState(() => {
    const prefs = readBoardPrefs()
    return {
      arrowWidth: prefs.arrowWidth, arrowColor: prefs.arrowColor, highlightStyle: prefs.highlightStyle,
      animationSpeed: prefs.animationSpeed, moveConfirmation: prefs.moveConfirmation, autoQueen: prefs.autoQueen, premoves: prefs.premoves,
      volume: getSavedAudioVolume(), transitions: readPageTransitions(),
    }
  })
  const updateBoardPersonal = (patch) => { setPersonal(previous => ({ ...previous, ...patch })); saveBoardPrefs(patch) }
  const updateVolume = (value) => { setPersonal(previous => ({ ...previous, volume: saveAudioVolume(value) })) }
  const playVolumeSample = () => { try { const sample = new Audio('/sounds/chesss.mp3'); sample.volume = getSavedAudioVolume(); sample.play().catch(() => {}) } catch {} }
  const [customBoardColors, setCustomBoardColors] = useState(() => getBoardColors())
  const [pieceSetState, setPieceSetState] = useState(() => getSavedPieceSet(user))
  const [piecePreviewSet, setPiecePreviewSet] = useState(() => getSavedPieceSet(user))
  const [pieceSearch, setPieceSearch] = useState('')
  const [pieceCatalogFilter, setPieceCatalogFilter] = useState('all')
  const [annotationColorId, setAnnotationColorId] = useState(getSavedAnnotationColor)
  const [soundEnabled, setSoundEnabled] = useState(getSavedAudioEnabled)
  const [audioPrefs, setAudioPrefs] = useState(getAudioPrefs)
  const [soundNotice, setSoundNotice] = useState('')
  const refreshAudioPrefs = () => setAudioPrefs(getAudioPrefs())
  const chooseAudioTheme = (themeId) => { saveAudioTheme(themeId); refreshAudioPrefs() }
  const toggleAudioOption = (key, value) => { saveAudioToggle(key, value); refreshAudioPrefs() }
  const handleCustomSoundUpload = (slot, file) => {
    if (!file) return
    if (!/\.(mp3|wav|ogg)$/i.test(file.name) && !/audio\/(mpeg|wav|ogg)/i.test(file.type)) {
      setSoundNotice(lang === 'ru' ? 'Поддерживаются только .mp3, .wav и .ogg' : 'Only .mp3, .wav and .ogg are supported')
      return
    }
    if (file.size > 1.5 * 1024 * 1024) {
      setSoundNotice(lang === 'ru' ? 'Файл слишком большой (максимум 1.5 МБ)' : 'File is too large (1.5 MB max)')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      try { saveCustomSound(slot, String(reader.result || '')); refreshAudioPrefs(); setSoundNotice(lang === 'ru' ? 'Звук загружен и сохранён.' : 'Sound uploaded and saved.') } catch { setSoundNotice(lang === 'ru' ? 'Не удалось сохранить файл.' : 'Could not save the file.') }
    }
    reader.readAsDataURL(file)
  }
  const resetCustomSound = (slot) => { saveCustomSound(slot, null); refreshAudioPrefs() }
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

  const [walletVersion, setWalletVersion] = useState(0)
  useEffect(() => {
    const refreshWallet = () => setWalletVersion(version => version + 1)
    window.addEventListener('komaru:wallet-change', refreshWallet)
    return () => window.removeEventListener('komaru:wallet-change', refreshWallet)
  }, [])
  const ownedShopItems = useMemo(() => new Set(getKomaruWallet(user?.id, user).ownedItems), [user, walletVersion])
  const pieceProgress = useMemo(() => getPieceSetProgress(user), [user])
  const filteredPieceSets = useMemo(() => {
    const source = pieceCatalogFilter === 'free'
      ? FREE_PIECE_SETS
      : pieceCatalogFilter === 'unlockable'
        ? EXCLUSIVE_PIECE_SETS
        : PIECE_SETS
    const query = pieceSearch.trim().toLowerCase()
    return query ? source.filter(set => `${set.id} ${set.label} ${set.labelEn || ''}`.toLowerCase().includes(query)) : source
  }, [pieceCatalogFilter, pieceSearch])
  const previewPieceStyle = getPieceSetDefinition(piecePreviewSet)
  const boardDirty = draftScheme !== boardScheme || piecePreviewSet !== pieceSetState || draftCoordsPosition !== savedBoardPrefs.coordsPosition || draftHighlight !== savedBoardPrefs.highlightLast
  const previewBoardColors = draftScheme === 'custom' ? customBoardColors : BOARD_SCHEMES.find(item => item.id === draftScheme) || BOARD_SCHEMES[0]
  const [pieceVisible, setPieceVisible] = useState(PIECE_PAGE_SIZE)
  useEffect(() => { setPieceVisible(PIECE_PAGE_SIZE) }, [pieceCatalogFilter, pieceSearch])
  const visiblePieceSets = useMemo(() => filteredPieceSets.slice(0, pieceVisible), [filteredPieceSets, pieceVisible])
  // Picking a set only changes the preview; "Сохранить" applies it everywhere.
  const handlePickPieceSet = useCallback((pieceSet, unlocked) => {
    if (!unlocked) {
      try { sessionStorage.setItem('komaru_shop_category', 'pieces') } catch {}
      onNavigate?.('shop')
      return
    }
    setPiecePreviewSet(pieceSet.id)
  }, [onNavigate])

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
      // Keep the main text colors strict regardless of the accent color.
      const isDarkModeNow = root.getAttribute('data-theme') === 'dark'
      root.style.setProperty('--komaru-text', isDarkModeNow ? '#FFFFFF' : '#0F172A')
      root.style.setProperty('--komaru-text-muted', isDarkModeNow ? '#94A3B8' : '#475569')
      root.style.setProperty('--text-primary', isDarkModeNow ? '#FFFFFF' : '#0F172A')
      root.style.setProperty('--text-secondary', isDarkModeNow ? '#94A3B8' : '#475569')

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

        // Keep the main text colors strict regardless of the accent color.
        const isDarkModeNow2 = root.getAttribute('data-theme') === 'dark'
        root.style.setProperty('--komaru-text', isDarkModeNow2 ? '#FFFFFF' : '#0F172A')
        root.style.setProperty('--komaru-text-muted', isDarkModeNow2 ? '#94A3B8' : '#475569')
        root.style.setProperty('--text-primary', isDarkModeNow2 ? '#FFFFFF' : '#0F172A')
        root.style.setProperty('--text-secondary', isDarkModeNow2 ? '#94A3B8' : '#475569')
    }
  }, [theme]) // Re-apply when theme changes

  // Apply board scheme to CSS variables
  const applyBoardScheme = (scheme, schemeId = boardScheme) => setBoardColorScheme(scheme, schemeId)

  useEffect(() => {
    const scheme = boardScheme === 'custom' ? customBoardColors : BOARD_SCHEMES.find((item) => item.id === boardScheme) || BOARD_SCHEMES[0]
    applyBoardScheme(scheme, boardScheme)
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

  // Toast for the board & pieces "Save" button
  const [saveToast, setSaveToast] = useState('')
  const saveToastTimer = useRef(null)
  const showSaveToast = useCallback((message) => {
    setSaveToast(message)
    if (saveToastTimer.current) clearTimeout(saveToastTimer.current)
    saveToastTimer.current = setTimeout(() => setSaveToast(''), 2500)
  }, [])

  const handleSaveBoard = () => {
    if (draftScheme !== boardScheme) {
      setBoardScheme(draftScheme)
      saveBoardScheme(draftScheme)
    }
    if (piecePreviewSet !== pieceSetState && savePieceSet(piecePreviewSet, user)) {
      setPieceSetState(piecePreviewSet)
      document.documentElement.style.setProperty('--komaru-piece-set', piecePreviewSet)
    }
    setSavedBoardPrefs(saveBoardPrefs({ coordsPosition: draftCoordsPosition, highlightLast: draftHighlight }))
    showSaveToast(lang === 'ru' ? 'Настройки доски и фигур сохранены!' : 'Board and pieces settings saved!')
  }
  const handleCancelBoard = () => {
    setDraftScheme(boardScheme)
    setPiecePreviewSet(pieceSetState)
    setDraftCoordsPosition(savedBoardPrefs.coordsPosition)
    setDraftHighlight(savedBoardPrefs.highlightLast)
  }

  const handleAnnotationColorChange = (colorId) => setAnnotationColorId(saveAnnotationColor(colorId, user))

  return (
    <div className="flex flex-col h-full w-full max-w-6xl mx-auto px-4 py-6 gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl md:text-3xl font-bold text-komaru-text">{t('settings', lang)}</h1>
        <button type="button" data-testid="settings-open-shop" onClick={() => onNavigate?.('shop')} className="inline-flex items-center gap-2 rounded-lg border border-komaru-border bg-komaru-card px-3 py-2 text-sm font-semibold text-komaru-text transition-colors hover:border-komaru-accent/60 hover:text-komaru-accent">
          <ShoppingBag className="h-4 w-4" aria-hidden="true" />{lang === 'ru' ? 'Магазин и коллекция' : lang === 'vi' ? 'Cửa hàng và bộ sưu tập' : 'Shop & collection'}
        </button>
      </div>

      {saveToast && (
        <div data-testid="settings-save-toast" role="status" className="rounded-xl border border-komaru-accent/40 bg-komaru-accent/10 px-4 py-3 text-sm font-medium text-komaru-accent shadow-xl">
          {saveToast}
        </div>
      )}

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
                data-testid={`language-option-${l.code}`}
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
                  <CountryFlag code={LANGUAGE_FLAG_CODES[l.code]} className="h-4 w-6" />
                  <span className="font-medium">{l.label}</span>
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
              <CountryFlag code={currentCountry.code} className="h-5 w-7" />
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
                      <CountryFlag code={c.code} className="h-4 w-6" />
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
          data-testid="theme-toggle"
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
          <div data-testid="settings-board-controls" className="flex-1 min-w-0">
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
                    ? 'Выберите палитру доски. Неон, мрамор, изумрудная и королевская темы открываются в магазине.'
                    : lang === 'vi'
                    ? 'Chọn bảng màu bàn cờ. Các chủ đề Neon, Marble, Emerald và Royal có trong cửa hàng.'
                    : 'Choose a board palette. Neon, Marble, Emerald and Royal themes are available in the shop.'}
                </p>
                {/* Board size selector */}
                <div className="mb-4">
                  <p className="mb-2 text-sm font-semibold text-komaru-text">{lang === 'ru' ? 'Размер доски' : 'Board size'}</p>
                  <div className="flex flex-wrap gap-2">
                    {BOARD_SIZES.map((size) => (
                      <button
                        key={size}
                        type="button"
                        data-testid={`board-size-${size}`}
                        aria-pressed={boardSize === size}
                        onClick={() => { setBoardSizeState(size); persistBoardSize(size) }}
                        className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${boardSize === size ? 'border-komaru-accent bg-komaru-accent/15 text-komaru-text' : 'border-komaru-border bg-komaru-bg text-komaru-textMuted hover:text-komaru-text'}`}
                      >
                        {lang === 'ru' ? (size === 'compact' ? 'Компактная' : size === 'standard' ? 'Стандартная' : size === 'large' ? 'Большая' : 'Максимальная') : (size === 'compact' ? 'Compact' : size === 'standard' ? 'Standard' : size === 'large' ? 'Large' : 'Maximal')}
                      </button>
                    ))}
                  </div>
                  <p className="mt-1 text-xs text-komaru-textMuted">{lang === 'ru' ? 'Большая (по умолчанию) — доска занимает всю доступную высоту окна.' : 'Large (default) — fills the available window height.'}</p>
                </div>
                <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                  {BOARD_SCHEMES.map((scheme) => {
                    const unlocked = !scheme.premium || ownedShopItems.has(`theme:${scheme.id}`)
                    const selected = draftScheme === scheme.id && unlocked
                    return (
                      <button
                        key={scheme.id}
                        type="button"
                        data-testid={`board-scheme-${scheme.id}`}
                        data-theme-locked={!unlocked}
                        aria-pressed={selected}
                        onClick={() => {
                          if (!unlocked) {
                            try { sessionStorage.setItem('komaru_shop_category', 'themes') } catch {}
                            onNavigate?.('shop')
                            return
                          }
                          setDraftScheme(scheme.id)
                        }}
                        className="group min-w-0 text-left"
                      >
                        <span className={`relative block aspect-square overflow-hidden rounded-xl border-2 transition-colors ${selected ? 'border-komaru-accent' : unlocked ? 'border-komaru-border group-hover:border-komaru-accent/50' : 'border-komaru-border/70 group-hover:border-komaru-accent/40'}`}>
                          <span className="grid h-full w-full grid-cols-4 grid-rows-4" aria-hidden="true">
                            {Array.from({ length: 16 }, (_, index) => <span key={index} style={{ backgroundColor: (Math.floor(index / 4) + index) % 2 === 0 ? scheme.light : scheme.dark }} />)}
                          </span>
                          {selected && <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-green-500 text-white"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>}
                          {!unlocked && <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white"><Lock className="h-3 w-3" aria-hidden="true" /></span>}
                        </span>
                        <span data-board-name className="mt-1.5 block break-words text-xs font-medium leading-tight text-komaru-text">{lang === 'ru' ? scheme.label : lang === 'vi' ? scheme.labelVi : scheme.labelEn}</span>
                        {scheme.premium && !unlocked && <span data-shop-badge className="mt-1 inline-block rounded-full bg-komaru-accent/10 px-2 py-0.5 text-[10px] font-semibold leading-tight text-komaru-accent">{lang === 'ru' ? 'Открыть в магазине' : lang === 'vi' ? 'Mở trong cửa hàng' : 'Unlock in shop'}</span>}
                      </button>
                    )
                  })}
                </div>
                <div className="mt-5 rounded-xl border border-komaru-border p-4">
                  <p className="mb-3 text-sm font-semibold text-komaru-text">{lang === 'ru' ? 'Свои цвета клеток' : lang === 'vi' ? 'Màu ô tùy chỉnh' : 'Custom square colors'}</p>
                  <div className="grid grid-cols-2 gap-4">
                    <label className="flex items-center gap-3 text-sm text-komaru-textMuted">{lang === 'ru' ? 'Светлая' : lang === 'vi' ? 'Ô sáng' : 'Light'}<input type="color" value={customBoardColors.light} onChange={(event) => { const colors = { ...customBoardColors, light: event.target.value }; setCustomBoardColors(colors); setDraftScheme('custom') }} className="h-10 w-full cursor-pointer rounded border border-komaru-border bg-komaru-bg p-1" /></label>
                    <label className="flex items-center gap-3 text-sm text-komaru-textMuted">{lang === 'ru' ? 'Тёмная' : lang === 'vi' ? 'Ô tối' : 'Dark'}<input type="color" value={customBoardColors.dark} onChange={(event) => { const colors = { ...customBoardColors, dark: event.target.value }; setCustomBoardColors(colors); setDraftScheme('custom') }} className="h-10 w-full cursor-pointer rounded border border-komaru-border bg-komaru-bg p-1" /></label>
                  </div>
                </div>
              </>
            )}

            {/* Pieces tab content */}
            {boardTab === 'pieces' && (
              <>
                <p className="mb-3 text-sm text-komaru-textMuted">
                  {lang === 'ru'
                    ? 'Десять базовых стилей открыты сразу. Эксклюзивные наборы можно получить за достижения или купить в магазине.'
                    : lang === 'vi'
                    ? 'Mười kiểu cơ bản được mở sẵn. Có thể nhận bộ độc quyền qua thành tích hoặc mua trong cửa hàng.'
                    : 'Ten base styles are free. Exclusive sets can be earned through achievements or purchased in the shop.'}
                </p>
                <div className="mb-3 flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-komaru-accent/10 px-3 py-1.5 font-semibold text-komaru-accent">{FREE_PIECE_SETS.length} {lang === 'ru' ? 'бесплатно' : lang === 'vi' ? 'miễn phí' : 'free'}</span>
                  <span className="rounded-full border border-komaru-border px-3 py-1.5 text-komaru-textMuted">{EXCLUSIVE_PIECE_SETS.length} {lang === 'ru' ? 'открываемых' : lang === 'vi' ? 'mở khóa' : 'unlockable'}</span>
                </div>
                <p className="mb-4 text-xs text-komaru-textMuted">
                  {lang === 'ru' ? `Задачи: ${pieceProgress.puzzles} · Победы над 1000+ Эло: ${pieceProgress.botWins1000Plus} · Уроки: ${pieceProgress.lessons}` : lang === 'vi' ? `Câu đố: ${pieceProgress.puzzles} · Thắng bot 1000+: ${pieceProgress.botWins1000Plus} · Bài học: ${pieceProgress.lessons}` : `Puzzles: ${pieceProgress.puzzles} · 1000+ bot wins: ${pieceProgress.botWins1000Plus} · Lessons: ${pieceProgress.lessons}`}
                </p>
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <input type="search" value={pieceSearch} onChange={event => setPieceSearch(event.target.value)} placeholder={lang === 'ru' ? 'Найти стиль фигур…' : lang === 'vi' ? 'Tìm kiểu quân cờ…' : 'Search piece styles…'} className="input-field min-w-0 flex-1" aria-label={lang === 'ru' ? 'Поиск наборов фигур' : lang === 'vi' ? 'Tìm bộ quân cờ' : 'Search piece sets'} />
                  <div className="inline-flex shrink-0 divide-x divide-komaru-border overflow-hidden rounded-lg border border-komaru-border" role="group" aria-label={lang === 'ru' ? 'Фильтр наборов' : lang === 'vi' ? 'Lọc bộ quân cờ' : 'Piece set filter'} data-testid="piece-set-filters">
                    {[['all', lang === 'ru' ? 'Все' : lang === 'vi' ? 'Tất cả' : 'All'], ['free', lang === 'ru' ? 'Бесплатные' : lang === 'vi' ? 'Miễn phí' : 'Free'], ['unlockable', lang === 'ru' ? 'Открываемые' : lang === 'vi' ? 'Mở khóa' : 'Unlockable']].map(([id, label]) => (
                      <button key={id} type="button" aria-pressed={pieceCatalogFilter === id} onClick={() => setPieceCatalogFilter(id)} className={`whitespace-nowrap px-3.5 py-2 text-sm font-medium transition-colors ${pieceCatalogFilter === id ? 'bg-komaru-accent/15 text-komaru-accent' : 'bg-komaru-bg text-komaru-textMuted hover:text-komaru-text'}`}>{label}</button>
                    ))}
                  </div>
                </div>
                <div className="grid max-h-[34rem] grid-cols-3 gap-3 overflow-y-auto pr-1 sm:grid-cols-4" data-testid="piece-set-catalog">
                  {visiblePieceSets.map(pieceSet => {
                    const unlocked = isPieceSetUnlocked(pieceSet.id, user, pieceProgress)
                    const condition = pieceSet.isFree
                      ? (lang === 'ru' ? 'Доступен бесплатно' : lang === 'vi' ? 'Miễn phí' : 'Free to use')
                      : unlocked
                        ? (lang === 'ru' ? 'Открыт' : lang === 'vi' ? 'Đã mở khóa' : 'Unlocked')
                        : getPieceSetUnlockLabel(pieceSet, pieceProgress, lang)
                    return (
                      <PieceSetCard
                        key={pieceSet.id}
                        pieceSet={pieceSet}
                        unlocked={unlocked}
                        selected={piecePreviewSet === pieceSet.id}
                        name={lang === 'ru' || lang === 'vi' ? pieceSet.label : pieceSet.labelEn || pieceSet.label}
                        condition={condition}
                        onPick={handlePickPieceSet}
                      />
                    )
                  })}
                  {filteredPieceSets.length === 0 && <p className="col-span-full py-8 text-center text-sm text-komaru-textMuted">{lang === 'ru' ? 'Наборы не найдены' : lang === 'vi' ? 'Không tìm thấy bộ nào' : 'No piece sets found'}</p>}
                  {filteredPieceSets.length > visiblePieceSets.length && (
                    <button type="button" data-testid="piece-set-show-more" onClick={() => setPieceVisible(count => count + PIECE_PAGE_SIZE)} className="btn-outline col-span-full text-sm">
                      {lang === 'ru' ? `Показать ещё (${filteredPieceSets.length - visiblePieceSets.length})` : lang === 'vi' ? `Xem thêm (${filteredPieceSets.length - visiblePieceSets.length})` : `Show more (${filteredPieceSets.length - visiblePieceSets.length})`}
                    </button>
                  )}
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
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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
                      className={`flex min-w-0 items-center justify-between gap-2 px-3 py-3 rounded-xl border transition-all ${
                        boardBg === bg.id
                          ? 'border-komaru-accent bg-komaru-accent/10 text-komaru-text'
                          : 'border-komaru-border bg-komaru-bg text-komaru-textMuted hover:border-komaru-accent/50 hover:text-komaru-text'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="h-8 w-8 shrink-0 rounded-lg border border-komaru-border" style={{ backgroundColor: bg.color }} />
                        <span className="min-w-0 break-words text-sm font-medium leading-tight">{lang === 'ru' ? bg.label : lang === 'vi' ? bg.labelVi : bg.labelEn}</span>
                      </span>
                      {boardBg === bg.id && <Check className="h-5 w-5 shrink-0 text-komaru-accent" />}
                    </button>
                  ))}
                </div>
                <label className="mt-4 block space-y-2 text-sm text-komaru-text">
                  <span>{lang === 'ru' ? 'Загрузить фон игрового экрана (до 2 МБ)' : lang === 'vi' ? 'Tải ảnh nền (tối đa 2 MB)' : 'Upload a background image (up to 2 MB)'}</span>
                  <input type="file" accept="image/*" className="block w-full text-sm text-komaru-textMuted" onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (!file) return
                    if (!file.type.startsWith('image/') || file.size > 2 * 1024 * 1024) {
                      window.alert(lang === 'ru' ? 'Выберите изображение размером не более 2 МБ.' : lang === 'vi' ? 'Chọn ảnh có kích thước không quá 2 MB.' : 'Choose an image no larger than 2 MB.')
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
                  {customBackgroundImage && <button type="button" onClick={() => { localStorage.removeItem('komaru_board_bg_image'); setCustomBackgroundImage(''); setBoardBg('default'); saveBoardBg('default') }} className="btn-ghost text-xs">{lang === 'ru' ? 'Убрать изображение' : lang === 'vi' ? 'Xóa ảnh' : 'Remove image'}</button>}
                </label>
              </>
            )}
          </div>

          {/* Right: live preview, coordinates, last-move highlight, save / cancel */}
          <div className="w-full shrink-0 space-y-4 lg:w-[22rem]">
            <BoardFragmentPreview colors={previewBoardColors} pieceSetId={piecePreviewSet} pieceFilter={previewPieceStyle.filter} coordsOutside={draftCoordsPosition === 'outside'} coordsHidden={draftCoordsPosition === 'hide'} highlightLast={draftHighlight} pageBg={(BACKGROUND_OPTIONS.find(option => option.id === boardBg) || BACKGROUND_OPTIONS[0]).color} lang={lang} />
            <div className="space-y-3 rounded-xl border border-komaru-border p-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-komaru-text">{lang === 'ru' ? 'Координаты' : lang === 'vi' ? 'Tọa độ' : 'Coordinates'}</span>
                <div className="inline-flex divide-x divide-komaru-border overflow-hidden rounded-lg border border-komaru-border" role="group" data-testid="coords-position">
                  {[['inside', lang === 'ru' ? 'Внутри' : lang === 'vi' ? 'Bên trong' : 'Inside'], ['outside', lang === 'ru' ? 'Снаружи' : lang === 'vi' ? 'Bên ngoài' : 'Outside'], ['hide', lang === 'ru' ? 'Скрыть' : lang === 'vi' ? 'Ẩn' : 'Hide']].map(([position, label]) => (
                    <button key={position} type="button" data-testid={`coords-position-${position}`} aria-pressed={draftCoordsPosition === position} onClick={() => setDraftCoordsPosition(position)} className={`whitespace-nowrap px-3 py-1.5 text-sm font-medium transition-colors ${draftCoordsPosition === position ? 'bg-komaru-accent/15 text-komaru-accent' : 'bg-komaru-bg text-komaru-textMuted hover:text-komaru-text'}`}>{label}</button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-komaru-text">{lang === 'ru' ? 'Подсвечивать последний ход' : lang === 'vi' ? 'Làm nổi bật nước đi cuối' : 'Highlight last move'}</span>
                <Switch checked={draftHighlight} onChange={setDraftHighlight} label={lang === 'ru' ? 'Подсвечивать последний ход' : 'Highlight last move'} testId="highlight-last-toggle" />
              </div>
            </div>
            <div className="flex gap-2">
              <button type="button" data-testid="board-cancel" disabled={!boardDirty} onClick={handleCancelBoard} className="btn-outline flex-1">{lang === 'ru' ? 'Отмена' : lang === 'vi' ? 'Hủy' : 'Cancel'}</button>
              <button type="button" data-testid="board-save" disabled={!boardDirty} onClick={handleSaveBoard} className="btn-primary flex-1">{lang === 'ru' ? 'Сохранить' : lang === 'vi' ? 'Lưu' : 'Save'}</button>
            </div>
          </div>
        </div>
      </div>

      <section className="card space-y-5 p-6" data-testid="personalization">
        <div>
          <h2 className="mb-1 text-lg font-semibold text-komaru-text">{lang === 'ru' ? 'Персонализация и игра' : lang === 'vi' ? 'Cá nhân hóa và ván cờ' : 'Personalization & play'}</h2>
          <p className="text-sm text-komaru-textMuted">{lang === 'ru' ? 'Эти настройки применяются сразу.' : lang === 'vi' ? 'Các cài đặt này áp dụng ngay.' : 'These options apply instantly.'}</p>
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-komaru-text">{lang === 'ru' ? 'Толщина стрелок' : 'Arrow thickness'}</span>
            <SegmentedChoice testId="arrow-width" value={personal.arrowWidth} onChange={(value) => updateBoardPersonal({ arrowWidth: value })} options={[['thin', lang === 'ru' ? 'Тонкие' : 'Thin'], ['normal', lang === 'ru' ? 'Обычные' : 'Normal'], ['thick', lang === 'ru' ? 'Толстые' : 'Thick']]} />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-komaru-text">{lang === 'ru' ? 'Цвет стрелок' : 'Arrow color'}</span>
            <div className="flex flex-wrap items-center gap-2" data-testid="arrow-color">
              {BOARD_ARROW_COLORS.map(option => (
                <button key={option.id} type="button" title={option.label} aria-label={option.label} aria-pressed={personal.arrowColor === option.color} onClick={() => updateBoardPersonal({ arrowColor: option.color })} className={`h-8 w-8 rounded-full border-2 transition-transform hover:scale-110 ${personal.arrowColor === option.color ? 'border-komaru-text scale-110' : 'border-transparent'}`} style={{ backgroundColor: option.color }} />
              ))}
              <input type="color" aria-label={lang === 'ru' ? 'Свой цвет стрелок' : 'Custom arrow color'} value={personal.arrowColor} onChange={(event) => updateBoardPersonal({ arrowColor: event.target.value })} className="h-8 w-10 cursor-pointer rounded border border-komaru-border bg-komaru-bg p-0.5" />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-komaru-text">{lang === 'ru' ? 'Подсветка последнего хода' : 'Last-move highlight style'}</span>
            <SegmentedChoice testId="highlight-style" value={personal.highlightStyle} onChange={(value) => updateBoardPersonal({ highlightStyle: value })} options={[['fill', lang === 'ru' ? 'Заливка' : 'Fill'], ['outline', lang === 'ru' ? 'Рамка' : 'Outline']]} />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-komaru-text">{lang === 'ru' ? 'Скорость анимации фигур' : 'Piece animation speed'}</span>
            <SegmentedChoice testId="animation-speed" value={personal.animationSpeed} onChange={(value) => updateBoardPersonal({ animationSpeed: value })} options={[['off', lang === 'ru' ? 'Выкл' : 'Off'], ['fast', lang === 'ru' ? 'Быстро' : 'Fast'], ['normal', lang === 'ru' ? 'Обычно' : 'Normal'], ['slow', lang === 'ru' ? 'Медленно' : 'Slow']]} />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-komaru-text">{lang === 'ru' ? 'Подтверждение хода' : 'Move confirmation'}</span>
            <Switch checked={personal.moveConfirmation} onChange={(value) => updateBoardPersonal({ moveConfirmation: value })} label="Move confirmation" testId="move-confirmation-toggle" />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-komaru-text">{lang === 'ru' ? 'Автоматически превращать в ферзя' : 'Auto-queen promotion'}</span>
            <Switch checked={personal.autoQueen} onChange={(value) => updateBoardPersonal({ autoQueen: value })} label="Auto-queen" testId="auto-queen-toggle" />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-komaru-text">{lang === 'ru' ? 'Разрешить премувы' : 'Allow premoves'}</span>
            <Switch checked={personal.premoves} onChange={(value) => updateBoardPersonal({ premoves: value })} label="Premoves" testId="premoves-toggle" />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-komaru-text">{lang === 'ru' ? 'Плавные переходы между страницами' : 'Smooth page transitions'}</span>
            <Switch checked={personal.transitions} onChange={(value) => setPersonal(previous => ({ ...previous, transitions: savePageTransitions(value) }))} label="Page transitions" testId="transitions-toggle" />
          </div>
        </div>
      </section>

      <section className="card p-6">
        <h2 className="text-lg font-semibold text-komaru-text mb-1">{lang === 'ru' ? 'Цвет стрелок, выделений и свечения' : lang === 'vi' ? 'Màu mũi tên và hiệu ứng sáng' : 'Arrow, highlight and glow colors'}</h2>
        <p className="mb-4 text-sm text-komaru-textMuted">{lang === 'ru' ? 'Премиальные эффекты свечения открываются в магазине.' : lang === 'vi' ? 'Hiệu ứng phát sáng cao cấp có trong cửa hàng.' : 'Premium glow effects are available in the shop.'}</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {ANNOTATION_COLORS.map(option => {
            const unlocked = !option.premium || ownedShopItems.has(`highlight:${option.id}`)
            return (
              <button key={option.id} type="button" data-testid={`annotation-color-${option.id}`} data-annotation-color-option={option.id} data-highlight-locked={!unlocked} aria-pressed={annotationColorId === option.id} onClick={() => {
                if (!unlocked) {
                  try { sessionStorage.setItem('komaru_shop_category', 'highlights') } catch {}
                  onNavigate?.('shop')
                  return
                }
                handleAnnotationColorChange(option.id)
              }} className={`flex min-w-0 items-center gap-3 rounded-xl border px-3 py-3 text-left transition-colors ${annotationColorId === option.id ? 'border-komaru-accent bg-komaru-accent/10' : unlocked ? 'border-komaru-border bg-komaru-bg hover:border-komaru-accent/50' : 'border-komaru-border/70 bg-komaru-bg/60'}`}>
                <svg viewBox="0 0 48 28" className="h-7 w-12 shrink-0" aria-hidden="true">
                  <path d="M4 21L37 7" stroke={option.color} strokeWidth="4" strokeLinecap="round" />
                  <path d="M31 5L40 6L36 14Z" fill={option.color} />
                  <circle cx="14" cy="20" r="6" fill="none" stroke={option.color} strokeWidth="3" />
                </svg>
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-komaru-text">{lang === 'ru' ? option.label : lang === 'vi' ? option.labelEn : option.labelEn}</span>
                {option.premium && !unlocked && <Lock className="h-4 w-4 shrink-0 text-komaru-textMuted" aria-hidden="true" />}
              </button>
            )
          })}
        </div>
      </section>

      <section className="card space-y-5 p-6" data-testid="sound-settings">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold text-komaru-text">
              <Volume2 className="h-5 w-5 text-komaru-accent" />
              {lang === 'ru' ? 'Звуки' : lang === 'vi' ? 'Âm thanh' : 'Sounds'}
            </h2>
            <p className="text-sm text-komaru-textMuted">{lang === 'ru' ? 'Темы звуков, свои файлы и громкость. Изменения применяются сразу.' : 'Sound themes, custom files and volume. Changes apply instantly.'}</p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <span className="text-sm font-medium text-komaru-textMuted">{soundEnabled ? (lang === 'ru' ? 'Включены' : 'On') : (lang === 'ru' ? 'Выключены' : 'Off')}</span>
            <Switch checked={soundEnabled} onChange={(value) => setSoundEnabled(saveAudioEnabled(value))} label={lang === 'ru' ? 'Звуки доски' : 'Board sounds'} testId="sound-toggle" />
          </div>
        </div>

        <div>
          <p className="mb-3 text-sm font-semibold text-komaru-text">{lang === 'ru' ? 'Тема звуков' : 'Sound theme'}</p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6" data-testid="sound-themes">
            {AUDIO_THEMES.map(theme => {
              const active = audioPrefs.theme === theme.id
              return (
                <button key={theme.id} type="button" data-testid={`sound-theme-${theme.id}`} aria-pressed={active} onClick={() => { chooseAudioTheme(theme.id); previewSoundSlot('move') }} className={`rounded-xl border p-3 text-left transition-colors ${active ? 'border-komaru-accent bg-komaru-accent/10' : 'border-komaru-border bg-komaru-bg hover:border-komaru-accent/50'}`}>
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-komaru-text">{lang === 'ru' ? theme.label : theme.labelEn}</span>
                    {active && <Check className="h-4 w-4 shrink-0 text-komaru-accent" />}
                  </span>
                  <span className="mt-1 block text-[11px] leading-snug text-komaru-textMuted">{theme.hint}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-komaru-border p-4">
          <p className="text-sm font-semibold text-komaru-text">{lang === 'ru' ? 'Свои звуки' : 'Custom sounds'}</p>
          <p className="text-xs text-komaru-textMuted">{lang === 'ru' ? 'Загрузите .mp3, .wav или .ogg для любого события. Файлы сохраняются на устройстве.' : 'Upload .mp3, .wav or .ogg for any event. Files are stored on this device.'}</p>
          <div className="space-y-2">
            {SOUND_SLOTS.map(slot => {
              const hasCustom = Boolean(audioPrefs.custom?.[slot.id])
              return (
                <div key={slot.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-komaru-bg px-3 py-2">
                  <span className="min-w-[7rem] flex-1 text-sm font-medium text-komaru-text">{lang === 'ru' ? slot.label : slot.labelEn}{hasCustom && <span className="ml-2 rounded-full bg-green-500/15 px-2 py-0.5 text-[10px] font-semibold text-green-400">{lang === 'ru' ? 'свой файл' : 'custom'}</span>}</span>
                  <button type="button" data-testid={`sound-preview-${slot.id}`} onClick={() => previewSoundSlot(slot.id)} className="rounded-lg border border-komaru-border px-2.5 py-1 text-xs font-semibold text-komaru-text transition-colors hover:border-komaru-accent hover:text-komaru-accent">{lang === 'ru' ? 'Прослушать' : 'Play'}</button>
                  <label className="cursor-pointer rounded-lg border border-komaru-border px-2.5 py-1 text-xs font-semibold text-komaru-text transition-colors hover:border-komaru-accent hover:text-komaru-accent">
                    {lang === 'ru' ? 'Загрузить' : 'Upload'}
                    <input type="file" accept=".mp3,.wav,.ogg,audio/mpeg,audio/wav,audio/ogg" className="sr-only" data-testid={`sound-upload-${slot.id}`} onChange={(event) => { const file = event.target.files?.[0]; handleCustomSoundUpload(slot.id, file); event.target.value = '' }} />
                  </label>
                  {hasCustom && <button type="button" onClick={() => resetCustomSound(slot.id)} className="rounded-lg px-2 py-1 text-xs font-semibold text-red-400 hover:bg-red-500/10">{lang === 'ru' ? 'Сбросить' : 'Reset'}</button>}
                </div>
              )
            })}
          </div>
          {soundNotice && <p role="status" className="text-xs font-medium text-komaru-accent">{soundNotice}</p>}
        </div>

        <div className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <label htmlFor="sound-volume" className="text-sm font-medium text-komaru-text">{lang === 'ru' ? 'Общая громкость' : 'Master volume'} · {Math.round(personal.volume * 100)}%</label>
            <input id="sound-volume" data-testid="sound-volume" type="range" min="0" max="100" step="5" value={Math.round(personal.volume * 100)} onChange={(event) => updateVolume(Number(event.target.value) / 100)} onMouseUp={playVolumeSample} onTouchEnd={playVolumeSample} onKeyUp={playVolumeSample} className="w-full accent-[var(--komaru-accent)] sm:w-56" />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[['moveSounds', lang === 'ru' ? 'Звуки ходов' : 'Move sounds'], ['premoves', lang === 'ru' ? 'Звуки премувов' : 'Premove sounds'], ['lowTime', lang === 'ru' ? 'Предупреждение о времени' : 'Low time warning'], ['notifications', lang === 'ru' ? 'Уведомления' : 'Notifications']].map(([key, label]) => (
              <div key={key} className="flex items-center justify-between gap-3 rounded-lg bg-komaru-bg px-3 py-2">
                <span className="text-sm text-komaru-text">{label}</span>
                <Switch checked={audioPrefs.toggles[key] !== false} onChange={(value) => toggleAudioOption(key, value)} label={label} testId={`sound-toggle-${key}`} />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="card p-6" data-testid="font-settings">
        <h2 className="mb-1 text-lg font-semibold text-komaru-text">{lang === 'ru' ? 'Шрифт интерфейса' : 'Interface font'}</h2>
        <p className="mb-4 text-sm text-komaru-textMuted">{lang === 'ru' ? 'Шрифт применяется мгновенно и сохраняется.' : 'The font applies instantly and is saved.'}</p>
        <FontSelector lang={lang} />
      </section>

      {/* Anonymity Settings */}
      <section className="card flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold text-komaru-text">
            {user?.anonymityEnabled ? <EyeOff className="h-5 w-5 text-komaru-accent" /> : <Eye className="h-5 w-5 text-komaru-accent" />}
            {lang === 'ru' ? 'Анонимность' : lang === 'vi' ? 'Ẩn danh' : 'Anonymity'}
          </h2>
          <p className="text-sm text-komaru-textMuted">
            {lang === 'ru' ? 'Скрыть ваш никнейм и флаг страны в партиях от оппонентов.' : lang === 'vi' ? 'Ẩn biệt danh và cờ quốc gia của bạn trong các ván cờ với đối thủ.' : 'Hide your nickname and country flag from opponents in games.'}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <span className="text-sm font-medium text-komaru-textMuted">{user?.anonymityEnabled ? (lang === 'ru' ? 'Включена' : lang === 'vi' ? 'Đã bật' : 'On') : (lang === 'ru' ? 'Выключена' : lang === 'vi' ? 'Đã tắt' : 'Off')}</span>
          <Switch checked={!!user?.anonymityEnabled} onChange={(value) => updateUser({ anonymityEnabled: value })} label={lang === 'ru' ? 'Анонимность' : 'Anonymity'} testId="anonymity-toggle" />
        </div>
      </section>

      {/* Danger zone */}
      <div className="card p-6 border-red-500/30">
        <h2 className="text-lg font-semibold text-red-400 mb-1 flex items-center gap-2">
          <Trash2 className="w-5 h-5" />
          {lang === 'ru' ? 'Управление данными и сброс' : lang === 'vi' ? 'Quản lý dữ liệu và đặt lại' : 'Data management & reset'}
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

