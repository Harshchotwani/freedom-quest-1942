import { useEffect, useRef } from 'react'
import { useGame } from '../game/GameContext'

const TRACK = '/assets/audio/bgm.mp3'
const BASE_VOLUME = 0.22
const DUCKED_VOLUME = 0.08

let node: HTMLAudioElement | null = null
let armed = false

/** Call from Enter / Demo — the click itself unlocks the browser audio policy. */
export function beginScore() {
  armed = true
  const audio = node ?? new Audio(TRACK)
  node = audio
  audio.loop = true
  audio.preload = 'auto'
  void audio.play().catch(() => undefined)
}

export function AudioLayer() {
  const { state } = useGame()
  const fade = useRef<number | null>(null)

  useEffect(() => {
    const audio = node ?? new Audio(TRACK)
    audio.loop = true
    audio.preload = 'auto'
    if (!node) audio.volume = 0
    node = audio
    return () => {
      if (fade.current) window.clearInterval(fade.current)
    }
  }, [])

  const inPlay = state.screen !== 'landing'
  const target = !state.sound || !inPlay ? 0 : state.overlay !== 'none' ? DUCKED_VOLUME : BASE_VOLUME

  useEffect(() => {
    const audio = node
    if (!audio) return

    if (target > 0 && armed) void audio.play().catch(() => undefined)

    if (fade.current) window.clearInterval(fade.current)
    fade.current = window.setInterval(() => {
      if (!node) return
      const diff = target - node.volume
      if (Math.abs(diff) < 0.006) {
        node.volume = target
        if (target === 0) node.pause()
        if (fade.current) window.clearInterval(fade.current)
        fade.current = null
        return
      }
      node.volume = Math.max(0, Math.min(1, node.volume + diff * 0.14))
    }, 40)

    return () => {
      if (fade.current) window.clearInterval(fade.current)
    }
  }, [target])

  return null
}
