/**
 * Play notification sounds using Web Audio API
 */

let audioContext: AudioContext | null = null
let userEnabledSound = true

// Initialize audio context (must be after user interaction)
export function initAudioContext() {
  if (!audioContext && typeof window !== 'undefined') {
    try {
      audioContext = new (window.AudioContext || (window as any).webkitAudioContext)()
    } catch (e) {
      console.warn('Web Audio API not supported:', e)
    }
  }
}

// Play success notification sound (pleasant ding)
export function playSuccessSound(volume: number = 0.3) {
  if (!userEnabledSound || !audioContext) {
    initAudioContext()
    if (!audioContext) return
  }

  try {
    const oscillator = audioContext.createOscillator()
    const gainNode = audioContext.createGain()

    oscillator.connect(gainNode)
    gainNode.connect(audioContext.destination)

    // Create a pleasant two-tone notification sound
    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(800, audioContext.currentTime) // First tone (higher)
    oscillator.frequency.setValueAtTime(600, audioContext.currentTime + 0.1) // Second tone (lower)

    // Envelope for smooth sound
    gainNode.gain.setValueAtTime(0, audioContext.currentTime)
    gainNode.gain.linearRampToValueAtTime(volume, audioContext.currentTime + 0.05)
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.3)

    oscillator.start(audioContext.currentTime)
    oscillator.stop(audioContext.currentTime + 0.3)
  } catch (e) {
    console.warn('Failed to play notification sound:', e)
  }
}

// Play error notification sound (lower tone)
export function playErrorSound(volume: number = 0.3) {
  if (!userEnabledSound || !audioContext) {
    initAudioContext()
    if (!audioContext) return
  }

  try {
    const oscillator = audioContext.createOscillator()
    const gainNode = audioContext.createGain()

    oscillator.connect(gainNode)
    gainNode.connect(audioContext.destination)

    // Lower, more subdued error tone
    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(400, audioContext.currentTime)
    oscillator.frequency.setValueAtTime(300, audioContext.currentTime + 0.1)

    gainNode.gain.setValueAtTime(0, audioContext.currentTime)
    gainNode.gain.linearRampToValueAtTime(volume, audioContext.currentTime + 0.05)
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.4)

    oscillator.start(audioContext.currentTime)
    oscillator.stop(audioContext.currentTime + 0.4)
  } catch (e) {
    console.warn('Failed to play error sound:', e)
  }
}

// Toggle sound on/off
export function setSoundEnabled(enabled: boolean) {
  userEnabledSound = enabled
  if (typeof window !== 'undefined') {
    localStorage.setItem('finsight_sound_enabled', enabled ? 'true' : 'false')
  }
}

// Get sound enabled status
export function getSoundEnabled(): boolean {
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem('finsight_sound_enabled')
    if (stored !== null) {
      userEnabledSound = stored === 'true'
    }
  }
  return userEnabledSound
}
