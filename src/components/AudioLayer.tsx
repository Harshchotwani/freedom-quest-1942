import { useEffect, useRef } from 'react'
import { useGame } from '../game/GameContext'

const TRACK = '/assets/audio/bgm.mp3'
const BASE_VOLUME = 0.19
const DUCKED_VOLUME = 0.09

/**
 * Background score. Held at a low, non-intrusive level and ducked while a
 * document overlay is open so the writing stays the loudest thing on screen.
 */
export function AudioLayer() {
  const { state } = useGame()
  const el = useRef<HTMLAudioElement | null>(null)
  const fade = useRef<number | null>(null)
  const armed = useRef(false)

  useEffect(() => {
    const audio = new Audio(TRACK)
    audio.loop = true
    audio.volume = 0
    audio.preload = 'auto'
    el.current = audio
    return () => {
      audio.pause()
      audio.src = ''
      el.current = null
      if (fade.current) window.clearInterval(fade.current)
    }
  }, [])

  // Browsers block audio until the player interacts, so arm on the first input.
  useEffect(() => {
    function arm() {
      armed.current = true
      window.removeEventListener('pointerdown', arm)
      window.removeEventListener('keydown', arm)
      if (el.current && state.sound) void el.current.play().catch(() => undefined)
    }
    window.addEventListener('pointerdown', arm)
    window.addEventListener('keydown', arm)
    return () => {
      window.removeEventListener('pointerdown', arm)
      window.removeEventListener('keydown', arm)
    }
  }, [state.sound])

  const target = !state.sound ? 0 : state.overlay !== 'none' ? DUCKED_VOLUME : BASE_VOLUME

  useEffect(() => {
    const audio = el.current
    if (!audio) return

    if (target > 0 && armed.current) void audio.play().catch(() => undefined)

    if (fade.current) window.clearInterval(fade.current)
    fade.current = window.setInterval(() => {
      if (!el.current) return
      const diff = target - el.current.volume
      if (Math.abs(diff) < 0.006) {
        el.current.volume = target
        if (target === 0) el.current.pause()
        if (fade.current) window.clearInterval(fade.current)
        fade.current = null
        return
      }
      el.current.volume = Math.max(0, Math.min(1, el.current.volume + diff * 0.12))
    }, 40)

    return () => {
      if (fade.current) window.clearInterval(fade.current)
    }
  }, [target])

  return null
}
