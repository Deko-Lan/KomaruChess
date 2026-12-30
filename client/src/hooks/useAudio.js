import { useCallback, useEffect, useRef, useState } from 'react'
import {
  getAudioPrefs, getAudioTheme, getSavedAudioEnabled, getSavedAudioVolume,
  saveAudioEnabled as saveAudioPreference,
} from '../utils/audioSettings.js'

let audioContext = null
let impactNoiseBuffer = null

function getAudioContext() {
  if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)()
  return audioContext
}

function getImpactNoiseBuffer(ctx) {
  if (impactNoiseBuffer && impactNoiseBuffer.sampleRate === ctx.sampleRate) return impactNoiseBuffer
  const frameCount = Math.ceil(ctx.sampleRate * 0.07)
  const buffer = ctx.createBuffer(1, frameCount, ctx.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let index = 0; index < frameCount; index += 1) {
    const decay = 1 - index / frameCount
    samples[index] = (Math.random() * 2 - 1) * decay * decay
  }
  impactNoiseBuffer = buffer
  return buffer
}

function playTone(frequency, duration, type = 'sine', volume = 0.1, delay = 0, forced = false) {
  volume *= getSavedAudioVolume()
  if (volume <= 0.0005) return
  if (!forced && !getSavedAudioEnabled()) return
  try {
    const ctx = getAudioContext()
    if (ctx.state === 'suspended') ctx.resume()
    const startAt = ctx.currentTime + delay
    const oscillator = ctx.createOscillator()
    const gain = ctx.createGain()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(frequency, startAt)
    gain.gain.setValueAtTime(volume, startAt)
    gain.gain.exponentialRampToValueAtTime(0.001, startAt + duration)
    oscillator.connect(gain)
    gain.connect(ctx.destination)
    oscillator.start(startAt)
    oscillator.stop(startAt + duration)
  } catch {}
}

function playWoodKnock(frequency = 185, volume = 0.12, delay = 0, forced = false) {
  volume *= getSavedAudioVolume()
  if (volume <= 0.0005) return
  if (!forced && !getSavedAudioEnabled()) return
  try {
    const ctx = getAudioContext()
    if (ctx.state === 'suspended') ctx.resume()
    const startAt = ctx.currentTime + delay
    const noise = ctx.createBufferSource()
    const lowPass = ctx.createBiquadFilter()
    const noiseGain = ctx.createGain()
    noise.buffer = getImpactNoiseBuffer(ctx)
    lowPass.type = 'lowpass'
    lowPass.frequency.setValueAtTime(2400, startAt)
    lowPass.frequency.exponentialRampToValueAtTime(520, startAt + 0.055)
    noiseGain.gain.setValueAtTime(volume * 0.62, startAt)
    noiseGain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.07)
    noise.connect(lowPass)
    lowPass.connect(noiseGain)
    noiseGain.connect(ctx.destination)
    noise.start(startAt)
    noise.stop(startAt + 0.07)

    const body = ctx.createOscillator()
    const bodyGain = ctx.createGain()
    body.type = 'triangle'
    body.frequency.setValueAtTime(frequency, startAt)
    body.frequency.exponentialRampToValueAtTime(frequency * 0.68, startAt + 0.09)
    bodyGain.gain.setValueAtTime(volume * 0.38, startAt)
    bodyGain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.095)
    body.connect(bodyGain)
    bodyGain.connect(ctx.destination)
    body.start(startAt)
    body.stop(startAt + 0.1)
  } catch {}
}

// Bundled recordings from /sounds/ are used by the Komaru and Chess.com themes.
// Every other theme gets its own synthesized character below.
export const GAME_SOUND_FILES = {
  move: '/sounds/chesss.mp3',
  capture: '/sounds/chess-com-capture.mp3',
  check: '/sounds/chess-com-check.mp3',
  start: '/sounds/lichess-beep.mp3',
  search: '/sounds/lichess-beep.mp3',
  lowTime: '/sounds/1650.mp3',
}

const brokenSoundFiles = new Set()
const soundTemplates = new Map()

function playAudioSource(source, fallback, volume = 0.85, forced = false) {
  if (!source || brokenSoundFiles.has(source) || typeof Audio === 'undefined') { fallback(); return }
  try {
    let template = soundTemplates.get(source)
    if (!template) {
      template = new Audio(source)
      template.preload = 'auto'
      template.addEventListener('error', () => brokenSoundFiles.add(source), { once: true })
      soundTemplates.set(source, template)
    }
    // A fresh element per play lets fast consecutive moves overlap instead of cutting each other off.
    const instance = template.cloneNode(true)
    instance.volume = Math.min(1, volume * getSavedAudioVolume() * (forced ? 1 : 1))
    const attempt = instance.play()
    if (attempt && typeof attempt.catch === 'function') {
      attempt.catch(() => { if (brokenSoundFiles.has(source)) fallback() })
    }
  } catch {
    fallback()
  }
}

function synthFallback(slot, style, forced = false) {
  if (style === 'wood') {
    if (slot === 'capture') { playWoodKnock(128, 0.18, 0, forced); playWoodKnock(232, 0.08, 0.035, forced); return }
    if (slot === 'check') { playWoodKnock(205, 0.13, 0, forced); playTone(880, 0.14, 'triangle', 0.075, 0.03, forced); return }
    if (slot === 'lowTime') { playTone(1650, 0.06, 'square', 0.04, 0, forced); return }
    if (slot === 'start' || slot === 'search') { playTone(659.25, 0.1, 'sine', 0.05, 0, forced); playTone(783.99, 0.12, 'sine', 0.05, 0.09, forced); return }
    playWoodKnock(172, 0.14, 0, forced)
    return
  }
  if (style === 'soft') {
    if (slot === 'capture') { playWoodKnock(150, 0.1, 0, forced); playWoodKnock(210, 0.05, 0.03, forced); return }
    if (slot === 'check') { playTone(740, 0.12, 'sine', 0.055, 0, forced); return }
    if (slot === 'lowTime') { playTone(1320, 0.05, 'sine', 0.035, 0, forced); return }
    if (slot === 'start' || slot === 'search') { playTone(523.25, 0.09, 'sine', 0.045, 0, forced); playTone(659.25, 0.1, 'sine', 0.045, 0.08, forced); return }
    playWoodKnock(210, 0.075, 0, forced)
    return
  }
  if (style === 'tournament') {
    if (slot === 'capture') { playWoodKnock(140, 0.16, 0, forced); playWoodKnock(225, 0.075, 0.03, forced); return }
    if (slot === 'check') { playTone(880, 0.12, 'square', 0.045, 0, forced); playTone(1108.73, 0.12, 'square', 0.045, 0.1, forced); return }
    if (slot === 'lowTime') { playTone(1650, 0.07, 'square', 0.05, 0, forced); return }
    if (slot === 'start' || slot === 'search') { playTone(880, 0.12, 'square', 0.05, 0, forced); playTone(660, 0.12, 'square', 0.05, 0.13, forced); return }
    playWoodKnock(190, 0.12, 0, forced)
    return
  }
  // komaru / chesscom
  if (slot === 'capture') { playWoodKnock(142, 0.17, 0, forced); playWoodKnock(238, 0.075, 0.035, forced); return }
  if (slot === 'check') { playTone(783.99, 0.15, 'triangle', 0.095, 0, forced); playTone(987.77, 0.15, 'triangle', 0.075, 0.08, forced); return }
  if (slot === 'lowTime') { playTone(1650, 0.06, 'square', 0.04, 0, forced); return }
  if (slot === 'start' || slot === 'search') { playTone(659.25, 0.1, 'sine', 0.05, 0, forced); playTone(783.99, 0.12, 'sine', 0.05, 0.09, forced); return }
  playWoodKnock(190, 0.11, 0, forced)
}

function playSlot(slot, forced = false) {
  if (!forced && !getSavedAudioEnabled()) return
  const prefs = getAudioPrefs()
  const theme = getAudioTheme(prefs.theme)
  if (!forced && theme.mute) return
  const source = prefs.custom[slot] || theme.files?.[slot] || null
  const style = theme.synth || 'komaru'
  const volume = slot === 'lowTime' ? 0.7 : slot === 'start' || slot === 'search' ? 0.8 : 0.9
  playAudioSource(source, () => synthFallback(slot, style, forced), volume, forced)
}

// Used by Settings to preview a slot immediately, even while board sounds are muted.
export function previewSoundSlot(slot) {
  if (slot === 'move' && !getSavedAudioEnabled()) {
    // still preview when the user explicitly clicks "Прослушать"
  }
  playSlot(slot, true)
}

export function useAudio() {
  const [enabled, setEnabledState] = useState(getSavedAudioEnabled)
  const enabledRef = useRef(enabled)

  useEffect(() => { enabledRef.current = enabled }, [enabled])

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const syncEnabled = (event) => {
      const nextValue = typeof event.detail === 'boolean' ? event.detail : getSavedAudioEnabled()
      enabledRef.current = nextValue
      setEnabledState(nextValue)
    }
    window.addEventListener('komaru:sound-change', syncEnabled)
    return () => window.removeEventListener('komaru:sound-change', syncEnabled)
  }, [])

  const setEnabled = useCallback((value) => {
    const nextValue = saveAudioPreference(value)
    enabledRef.current = nextValue
    setEnabledState(nextValue)
  }, [])

  const canPlay = useCallback(() => {
    if (!getSavedAudioEnabled()) return false
    const prefs = getAudioPrefs()
    return !getAudioTheme(prefs.theme).mute
  }, [])

  const playMove = useCallback(() => {
    if (!canPlay() || !getAudioPrefs().toggles.moveSounds) return
    playSlot('move')
  }, [canPlay])

  const playCapture = useCallback(() => {
    if (!canPlay() || !getAudioPrefs().toggles.moveSounds) return
    playSlot('capture')
  }, [canPlay])

  const playCastle = useCallback(() => {
    if (!canPlay() || !getAudioPrefs().toggles.moveSounds) return
    playSlot('move')
  }, [canPlay])

  const playPremove = useCallback(() => {
    if (!canPlay() || !getAudioPrefs().toggles.premoves) return
    playTone(740, 0.045, 'sine', 0.025)
  }, [canPlay])

  const playGameStart = useCallback(() => {
    if (!canPlay()) return
    playSlot('start')
  }, [canPlay])

  const playSearch = useCallback(() => {
    if (!canPlay()) return
    playSlot('search')
  }, [canPlay])

  const playCheck = useCallback(() => {
    if (!canPlay() || !getAudioPrefs().toggles.moveSounds) return
    playSlot('check')
  }, [canPlay])

  const playPromotion = useCallback(() => {
    if (!canPlay() || !getAudioPrefs().toggles.moveSounds) return
    playSlot('move')
    playTone(659.25, 0.12, 'sine', 0.055, 0.045)
    playTone(880, 0.16, 'sine', 0.055, 0.11)
  }, [canPlay])

  // Ticking warning when the player has fewer than 10 seconds left.
  const playLowTime = useCallback(() => {
    if (!canPlay() || !getAudioPrefs().toggles.lowTime) return
    playSlot('lowTime')
  }, [canPlay])

  const playGameEnd = useCallback((won) => {
    if (!canPlay()) return
    if (won) {
      [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => playTone(frequency, 0.2, 'sine', 0.075, index * 0.1))
      playWoodKnock(210, 0.09, 0.32)
    } else {
      playTone(392, 0.3, 'sawtooth', 0.075)
      playTone(261.63, 0.4, 'sawtooth', 0.055, 0.15)
    }
  }, [canPlay])

  const playDraw = useCallback(() => {
    if (!canPlay()) return
    playTone(440, 0.2, 'sine', 0.07)
    playTone(440, 0.2, 'sine', 0.055, 0.15)
  }, [canPlay])

  const playNotification = useCallback(() => {
    if (!canPlay() || !getAudioPrefs().toggles.notifications) return
    playTone(880, 0.1, 'sine', 0.055)
    playTone(1108.73, 0.1, 'sine', 0.045, 0.06)
  }, [canPlay])

  const playError = useCallback(() => {
    if (canPlay()) playTone(220, 0.2, 'square', 0.09)
  }, [])

  return {
    playMove,
    playCapture,
    playCastle,
    playPremove,
    playGameStart,
    playSearch,
    playCheck,
    playPromotion,
    playGameEnd,
    playLowTime,
    playDraw,
    playNotification,
    playError,
    setEnabled,
    enabled,
  }
}
