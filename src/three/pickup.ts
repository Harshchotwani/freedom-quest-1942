import * as THREE from 'three'

/**
 * When the player takes a document, the object itself lifts off the ground and
 * settles in front of the camera before the reading view opens. This keeps the
 * moment physical instead of cutting straight to a panel.
 */
type Pickup = {
  from: THREE.Vector3
  t: number
  done: () => void
  fired: boolean
}

const DURATION = 0.85

let current: Pickup | null = null

export function startPickup(from: THREE.Vector3, done: () => void) {
  current = { from: from.clone(), t: 0, done, fired: false }
}

export function getPickup() {
  return current
}

/** Progress 0..1 with an ease-out so it lands softly. */
export function pickupProgress() {
  if (!current) return 0
  const x = Math.min(1, current.t / DURATION)
  return 1 - Math.pow(1 - x, 3)
}

export function advancePickup(dt: number) {
  if (!current) return
  current.t += dt
  // The reading view opens as the page arrives, not after it has stopped.
  if (!current.fired && current.t >= DURATION * 0.72) {
    current.fired = true
    current.done()
  }
  if (current.t >= DURATION + 0.5) current = null
}

export function cancelPickup() {
  current = null
}
