import { useCallback, useRef } from 'react'

// Web Audio API context for generating sounds
let audioContext = null

function getAudioContext() {
  if (!audioContext) {
    audioContext = new (window.AudioContext || window.webkitAudioContext)()
  }
  return audioContext
}

function playTone(frequency, duration, type = 'sine', volume = 0.1) {
  try {
    const ctx = getAudioContext()
    if (ctx.state === 'suspended') {
      ctx.resume()
    }

    const oscillator = ctx.createOscillator()
    const gainNode = ctx.createGain()

    oscillator.type = type
    oscillator.frequency.value = frequency

    gainNode.gain.setValueAtTime(volume, ctx.currentTime)
    gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration)

    oscillator.connect(gainNode)
    gainNode.connect(ctx.destination)

    oscillator.start(ctx.currentTime)
    oscillator.stop(ctx.currentTime + duration)
  } catch (e) {
    // Silently fail if audio not available
  }
}

export function useAudio() {
  const enabledRef = useRef(true)

  const setEnabled = useCallback((enabled) => {
    enabledRef.current = enabled
  }, [])

  const playMove = useCallback(() => {
    if (!enabledRef.current) return
    // Pleasant move sound - two quick notes
    playTone(523.25, 0.08, 'sine', 0.08) // C5
    setTimeout(() => playTone(659.25, 0.1, 'sine', 0.06), 50) // E5
  }, [])

  const playCapture = useCallback(() => {
    if (!enabledRef.current) return
    playTone(392.00, 0.12, 'square', 0.1)
    setTimeout(() => playTone(261.63, 0.15, 'square', 0.08), 40)
  }, [])

  const playCastle = useCallback(() => {
    if (!enabledRef.current) return
    playTone(440, 0.08, 'triangle', 0.07)
    setTimeout(() => playTone(554.37, 0.1, 'triangle', 0.06), 70)
  }, [])

  const playPremove = useCallback(() => {
    if (!enabledRef.current) return
    playTone(740, 0.045, 'sine', 0.025)
  }, [])

  const playGameStart = useCallback(() => {
    if (!enabledRef.current) return
    playTone(659.25, 0.1, 'sine', 0.05)
    setTimeout(() => playTone(783.99, 0.12, 'sine', 0.05), 90)
  }, [])

  const playCheck = useCallback(() => {
    if (!enabledRef.current) return
    // Alert sound for check
    playTone(783.99, 0.15, 'triangle', 0.1) // G5
    setTimeout(() => playTone(987.77, 0.15, 'triangle', 0.08), 80) // B5
  }, [])

  const playGameEnd = useCallback((won) => {
    if (!enabledRef.current) return
    if (won) {
      // Victory fanfare
      const notes = [523.25, 659.25, 783.99, 1046.50] // C5, E5, G5, C6
      notes.forEach((freq, i) => {
        setTimeout(() => playTone(freq, 0.2, 'sine', 0.08), i * 100)
      })
    } else {
      // Defeat sound - descending
      playTone(392.00, 0.3, 'sawtooth', 0.08)
      setTimeout(() => playTone(261.63, 0.4, 'sawtooth', 0.06), 150)
    }
  }, [])

  const playDraw = useCallback(() => {
    if (!enabledRef.current) return
    // Neutral draw sound
    playTone(440.00, 0.2, 'sine', 0.08) // A4
    setTimeout(() => playTone(440.00, 0.2, 'sine', 0.06), 150)
  }, [])

  const playNotification = useCallback(() => {
    if (!enabledRef.current) return
    playTone(880.00, 0.1, 'sine', 0.06) // A5
    setTimeout(() => playTone(1108.73, 0.1, 'sine', 0.05), 60) // C#6
  }, [])

  const playError = useCallback(() => {
    if (!enabledRef.current) return
    playTone(220.00, 0.2, 'square', 0.1) // A3
  }, [])

  return {
    playMove,
    playCapture,
    playCastle,
    playPremove,
    playGameStart,
    playCheck,
    playGameEnd,
    playDraw,
    playNotification,
    playError,
    setEnabled,
    enabled: enabledRef.current,
  }
}