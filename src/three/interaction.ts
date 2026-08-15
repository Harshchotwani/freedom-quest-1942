import type * as THREE from 'three'

export type Interactable = {
  id: string
  label: string
  hint: string
  getPosition: () => THREE.Vector3
  select: () => void
  done: boolean
}

const entries = new Map<string, Interactable>()
let current: Interactable | null = null
let listener: ((value: { label: string; hint: string; done: boolean } | null) => void) | null = null
let lastId: string | null = null

export const REACH = 4.2

export function register(entry: Interactable) {
  entries.set(entry.id, entry)
  return () => {
    entries.delete(entry.id)
    if (current?.id === entry.id) {
      current = null
      lastId = null
      listener?.(null)
    }
  }
}

export function subscribe(fn: typeof listener) {
  listener = fn
  return () => {
    listener = null
  }
}

/** Called once per frame from inside the Canvas with the camera position. */
export function updateNearest(cameraPos: THREE.Vector3) {
  let best: Interactable | null = null
  let bestDist = REACH
  entries.forEach((e) => {
    const d = e.getPosition().distanceTo(cameraPos)
    if (d < bestDist) {
      bestDist = d
      best = e
    }
  })
  current = best
  const id = best ? (best as Interactable).id : null
  if (id !== lastId) {
    lastId = id
    listener?.(best ? { label: (best as Interactable).label, hint: (best as Interactable).hint, done: (best as Interactable).done } : null)
  }
}

export function triggerCurrent() {
  current?.select()
}

export function clearAll() {
  entries.clear()
  current = null
  lastId = null
  listener?.(null)
}
