import { assetUrl } from '../assetUrl'

/**
 * One-shot sound effects. Files live in public/assets/audio. Every call is
 * cheap: a pooled element is cloned so overlapping hits do not cut each other.
 */
type SfxId = 'impact' | 'counter'

const SOURCES: Record<SfxId, { src: string; volume: number }> = {
  impact: { src: assetUrl('assets/audio/impact.mp3'), volume: 0.42 },
  counter: { src: assetUrl('assets/audio/counter.mp3'), volume: 0.34 },
}

const pool = new Map<SfxId, HTMLAudioElement>()
let enabled = true

export function setSfxEnabled(on: boolean) {
  enabled = on
  if (!on) stopSfx('counter')
}

function element(id: SfxId) {
  let el = pool.get(id)
  if (!el) {
    el = new Audio(SOURCES[id].src)
    el.preload = 'auto'
    pool.set(id, el)
  }
  return el
}

export function playSfx(id: SfxId, volumeScale = 1) {
  if (!enabled) return
  const base = element(id)
  const shot = base.cloneNode() as HTMLAudioElement
  shot.volume = Math.min(1, SOURCES[id].volume * volumeScale)
  void shot.play().catch(() => undefined)
}

/** Looping variant for the year counter, which runs across several beats. */
export function startSfx(id: SfxId, volumeScale = 1) {
  if (!enabled) return
  const el = element(id)
  el.loop = true
  el.volume = Math.min(1, SOURCES[id].volume * volumeScale)
  el.currentTime = 0
  void el.play().catch(() => undefined)
}

export function stopSfx(id: SfxId) {
  const el = pool.get(id)
  if (!el) return
  el.pause()
  el.currentTime = 0
}

export function primeSfx() {
  ;(Object.keys(SOURCES) as SfxId[]).forEach((id) => element(id).load())
}
