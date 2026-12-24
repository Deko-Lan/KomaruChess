import { useCallback, useEffect, useRef, useState } from 'react'
import { getSavedAudioEnabled, getSavedAudioVolume, saveAudioEnabled as saveAudioPreference } from '../utils/audioSettings.js'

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

function playTone(frequency, duration, type = 'sine', volume = 0.1, delay = 0) {
  volume *= getSavedAudioVolume()
  if (volume <= 0.0005) return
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

function playWoodKnock(frequency = 185, volume = 0.12, delay = 0) {
  volume *= getSavedAudioVolume()
  if (volume <= 0.0005) return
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

// Game sounds are real recordings from /sounds/. If a file is missing or the browser refuses to play it,
// the synthesised tone below is used instead, so the board is never silent.
export const GAME_SOUND_FILES = {
  move: '/sounds/chesss.mp3',
  capture: '/sounds/chess-com-capture.mp3',
  check: '/sounds/chess-com-check.mp3',
  start: '/sounds/lichess-beep.mp3',
  lowTime: '/sounds/1650.mp3',
}
const brokenSoundFiles = new Set()
const soundTemplates = new Map()

function playSoundFile(name, fallback, volume = 0.85) {
  const source = GAME_SOUND_FILES[name]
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
    instance.volume = Math.min(1, volume * getSavedAudioVolume())
    const attempt = instance.play()
    if (attempt && typeof attempt.catch === 'function') attempt.catch(() => { if (brokenSoundFiles.has(source)) fallback() })
  } catch {
    fallback()
  }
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

  const playMove = useCallback(() => {
    if (enabledRef.current) playSoundFile('move', () => playWoodKnock(190, 0.11))
  }, [])

  const playCapture = useCallback(() => {
    if (!enabledRef.current) return
    playSoundFile('capture', () => { playWoodKnock(142, 0.17); playWoodKnock(238, 0.075, 0.035) })
  }, [])

  const playCastle = useCallback(() => {
    if (!enabledRef.current) return
    playSoundFile('move', () => { playWoodKnock(205, 0.11); playWoodKnock(178, 0.105, 0.09) })
  }, [])

  const playPremove = useCallback(() => {
    if (enabledRef.current) playTone(740, 0.045, 'sine', 0.025)
  }, [])

  const playGameStart = useCallback(() => {
    if (!enabledRef.current) return
    playSoundFile('start', () => { playTone(659.25, 0.1, 'sine', 0.05); playTone(783.99, 0.12, 'sine', 0.05, 0.09) })
  }, [])

  const playCheck = useCallback(() => {
    if (!enabledRef.current) return
    playSoundFile('check', () => { playTone(783.99, 0.15, 'triangle', 0.095); playTone(987.77, 0.15, 'triangle', 0.075, 0.08) })
  }, [])

  const playPromotion = useCallback(() => {
    if (!enabledRef.current) return
    playSoundFile('move', () => { playWoodKnock(280, 0.12); playTone(659.25, 0.12, 'sine', 0.055, 0.045); playTone(880, 0.16, 'sine', 0.055, 0.11) })
  }, [])

  // Ticking warning when the player has fewer than 10 seconds left.
  const playLowTime = useCallback(() => {
    if (!enabledRef.current) return
    playSoundFile('lowTime', () => playTone(1650, 0.06, 'square', 0.04), 0.7)
  }, [])

  const playGameEnd = useCallback((won) => {
    if (!enabledRef.current) return
    if (won) {
      [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => playTone(frequency, 0.2, 'sine', 0.075, index * 0.1))
      playWoodKnock(210, 0.09, 0.32)
    } else {
      playTone(392, 0.3, 'sawtooth', 0.075)
      playTone(261.63, 0.4, 'sawtooth', 0.055, 0.15)
    }
  }, [])

  const playDraw = useCallback(() => {
    if (!enabledRef.current) return
    playTone(440, 0.2, 'sine', 0.07)
    playTone(440, 0.2, 'sine', 0.055, 0.15)
  }, [])

  const playNotification = useCallback(() => {
    if (!enabledRef.current) return
    playTone(880, 0.1, 'sine', 0.055)
    playTone(1108.73, 0.1, 'sine', 0.045, 0.06)
  }, [])

  const playError = useCallback(() => {
    if (enabledRef.current) playTone(220, 0.2, 'square', 0.09)
  }, [])

  return {
    playMove,
    playCapture,
    playCastle,
    playPremove,
    playGameStart,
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
