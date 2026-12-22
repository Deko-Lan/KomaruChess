// GeoIP detection service with cascade fallback
// Tries ipwho.is first, then ipapi.co

const COUNTRY_TO_LANGUAGE = {
  VN: 'vi',
  RU: 'ru',
  BY: 'ru',
  KZ: 'ru',
  KG: 'ru',
  // All others default to 'en'
}

const STORAGE_KEYS = {
  country: 'komaru_country',
  language: 'komaru_lang',
  detected: 'komaru_geo_detected',
  manualOverride: 'komaru_country_manual',
}

// SVG silhouette for Anonymous (ANON) - black and white person icon
const ANON_SILHOUETTE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24"><path fill="currentColor" d="M12 5.5c-2.48 0-4.5 2.02-4.5 4.5S9.52 14.5 12 14.5s4.5-2.02 4.5-4.5-2.02-4.5-4.5-4.5zm0 7c-1.38 0-2.5-1.12-2.5-2.5S10.62 5.5 12 5.5s2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5zm0 4.5c-3.04 0-7 1.84-7 4.5V21h14v-2c0-2.66-3.96-4.5-7-4.5z"/></svg>`

function getAnonSvg() {
  return ANON_SILHOUETTE
}

export function getLanguageForCountry(countryCode) {
  return COUNTRY_TO_LANGUAGE[countryCode] || 'en'
}

export function getStoredCountry() {
  try {
    return localStorage.getItem(STORAGE_KEYS.country)
  } catch {
    return null
  }
}

export function getStoredLanguage() {
  try {
    return localStorage.getItem(STORAGE_KEYS.language)
  } catch {
    return null
  }
}

export function hasGeoDetected() {
  try {
    return !!localStorage.getItem(STORAGE_KEYS.detected)
  } catch {
    return false
  }
}

export function saveCountryAndLanguage(countryCode, language) {
  try {
    if (countryCode) {
      localStorage.setItem(STORAGE_KEYS.country, countryCode)
    }
    if (language) {
      localStorage.setItem(STORAGE_KEYS.language, language)
    }
    localStorage.setItem(STORAGE_KEYS.detected, '1')
  } catch (e) {
    console.warn('Failed to save geo settings:', e)
  }
}

async function fetchFromIpwho() {
  const response = await fetch('https://ipwho.is/', {
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) throw new Error(`ipwho.is HTTP ${response.status}`)
  const data = await response.json()
  if (!data.success || !data.country_code) {
    throw new Error('ipwho.is: no country_code')
  }
  return {
    country_code: data.country_code,
    country: data.country,
    lang: getLanguageForCountry(data.country_code),
  }
}

async function fetchFromIpapi() {
  const response = await fetch('https://ipapi.co/json/', {
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) throw new Error(`ipapi.co HTTP ${response.status}`)
  const data = await response.json()
  if (!data.country_code) {
    throw new Error('ipapi.co: no country_code')
  }
  return {
    country_code: data.country_code,
    country: data.country_name,
    lang: getLanguageForCountry(data.country_code),
  }
}

export function getFlagEmoji(countryCode) {
  if (!countryCode || countryCode === 'OTHER') return '🌐'
  if (countryCode === 'ANON') return getAnonSvg()
  const codePoints = countryCode
    .toUpperCase()
    .split('')
    .map(char => 127397 + char.charCodeAt(0))
  return String.fromCodePoint(...codePoints)
}

export function getFlagUrl(countryCode) {
  if (!countryCode || countryCode === 'OTHER' || countryCode === 'UN') return null
  if (countryCode === 'ANON') return getAnonSvg()
  return `https://flagcdn.com/w40/${countryCode.toLowerCase()}.png`
}

export function isManualOverride() {
  try {
    return localStorage.getItem(STORAGE_KEYS.manualOverride) === '1'
  } catch {
    return false
  }
}

export function setManualOverride(value) {
  try {
    localStorage.setItem(STORAGE_KEYS.manualOverride, value ? '1' : '0')
  } catch (e) {
    console.warn('Failed to save manual override:', e)
  }
}

export async function detectGeo() {
  // Return cached if already detected
  const cachedCountry = getStoredCountry()
  const cachedLang = getStoredLanguage()
  if (cachedCountry && cachedLang && hasGeoDetected()) {
    return { country_code: cachedCountry, lang: cachedLang, cached: true }
  }

  // If user manually selected ANON, don't auto-detect
  if (isManualOverride() && cachedCountry === 'ANON') {
    return { country_code: 'ANON', lang: 'en', cached: true, manual: true }
  }

  // Try ipwho.is first
  try {
    const result = await fetchFromIpwho()
    // Don't overwrite manual override
    if (!isManualOverride()) {
      saveCountryAndLanguage(result.country_code, result.lang)
    }
    return result
  } catch (e) {
    console.warn('ipwho.is failed, trying ipapi.co:', e.message)
  }

  // Fallback to ipapi.co
  try {
    const result = await fetchFromIpapi()
    // Don't overwrite manual override
    if (!isManualOverride()) {
      saveCountryAndLanguage(result.country_code, result.lang)
    }
    return result
  } catch (e) {
    console.warn('ipapi.co failed:', e.message)
  }

  // Final fallback: RU / ru (original default)
  const fallback = { country_code: 'RU', country: 'Russia', lang: 'ru' }
  if (!isManualOverride()) {
    saveCountryAndLanguage(fallback.country_code, fallback.lang)
  }
  return fallback
}
