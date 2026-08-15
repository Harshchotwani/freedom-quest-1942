/**
 * Axis-aligned collision for the walking player. Scenes publish a list of
 * boxes in world XZ; the player sweeps each axis separately so it slides along
 * a wall instead of sticking to it.
 */
export type AABB = { minX: number; maxX: number; minZ: number; maxZ: number }

let boxes: AABB[] = []

/** Helper so scenes can describe a collider the same way they place a mesh. */
export function box(centerX: number, centerZ: number, width: number, depth: number): AABB {
  return {
    minX: centerX - width / 2,
    maxX: centerX + width / 2,
    minZ: centerZ - depth / 2,
    maxZ: centerZ + depth / 2,
  }
}

export function setColliders(list: AABB[]) {
  boxes = list
}

export function clearColliders() {
  boxes = []
}

function hits(x: number, z: number, r: number) {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i]
    if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) return true
  }
  return false
}

/**
 * Moves from (fromX, fromZ) towards (toX, toZ), cancelling whichever axis is
 * blocked. Returns the resolved position.
 */
export function resolve(fromX: number, fromZ: number, toX: number, toZ: number, radius = 0.36) {
  let x = fromX
  let z = fromZ
  if (!hits(toX, z, radius)) x = toX
  if (!hits(x, toZ, radius)) z = toZ
  return [x, z] as const
}
