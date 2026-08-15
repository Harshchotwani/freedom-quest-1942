import * as THREE from 'three'

const SIZE = 512

function hash(x: number, y: number, seed: number) {
  let h = x * 374761393 + y * 668265263 + seed * 1442695040888963407
  h = (h ^ (h >> 13)) * 1274126177
  return ((h ^ (h >> 16)) >>> 0) / 4294967295
}

function smooth(t: number) {
  return t * t * (3 - 2 * t)
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function valueNoise(x: number, y: number, seed: number) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = x - xi
  const yf = y - yi
  const a = hash(xi, yi, seed)
  const b = hash(xi + 1, yi, seed)
  const c = hash(xi, yi + 1, seed)
  const d = hash(xi + 1, yi + 1, seed)
  const u = smooth(xf)
  const v = smooth(yf)
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v
}

function fbm(x: number, y: number, seed: number, octaves = 5, lacunarity = 2.03, gain = 0.5) {
  let amp = 0.5
  let freq = 1
  let sum = 0
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, y * freq, seed + i * 37)
    norm += amp
    freq *= lacunarity
    amp *= gain
  }
  return sum / norm
}

/** Jittered-grid cellular noise. Returns distance to nearest point and that cell's id. */
function worley(x: number, y: number, seed: number) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  let best = 10
  let bestId = 0
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const cx = xi + ox
      const cy = yi + oy
      const px = cx + hash(cx, cy, seed)
      const py = cy + hash(cx, cy, seed + 91)
      const d = Math.hypot(px - x, py - y)
      if (d < best) {
        best = d
        bestId = hash(cx, cy, seed + 7)
      }
    }
  }
  return { d: best, id: bestId }
}

function makeCtx(size = SIZE) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2d context unavailable')
  return { canvas, ctx }
}

function toTexture(canvas: HTMLCanvasElement, srgb: boolean, repeat: number) {
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeat, repeat)
  tex.anisotropy = 8
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

/** Sobel-derives a tangent-space normal map from a height field. */
function heightToNormal(height: Float32Array, size: number, strength: number) {
  const { canvas, ctx } = makeCtx(size)
  const img = ctx.createImageData(size, size)
  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)]
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx =
        at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1) - (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1))
      const dy =
        at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1) - (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1))
      let nx = dx * strength
      let ny = dy * strength
      const nz = 1
      const len = Math.hypot(nx, ny, nz)
      nx /= len
      ny /= len
      const i = (y * size + x) * 4
      img.data[i] = (nx * 0.5 + 0.5) * 255
      img.data[i + 1] = (ny * 0.5 + 0.5) * 255
      img.data[i + 2] = (nz / len) * 255
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

function grayCanvas(values: Float32Array, size: number) {
  const { canvas, ctx } = makeCtx(size)
  const img = ctx.createImageData(size, size)
  for (let i = 0; i < values.length; i++) {
    const v = Math.max(0, Math.min(1, values[i])) * 255
    img.data[i * 4] = v
    img.data[i * 4 + 1] = v
    img.data[i * 4 + 2] = v
    img.data[i * 4 + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  return canvas
}

export type SurfaceId = 'plaster' | 'brick' | 'cobble' | 'wood' | 'metal' | 'paper' | 'newsprint' | 'cloth'

type Built = {
  map: THREE.Texture
  normalMap: THREE.Texture
  roughnessMap: THREE.Texture
}

const cache = new Map<string, Built>()

type Sample = {
  /** linear-ish rgb 0..1 */
  r: number
  g: number
  b: number
  /** surface height 0..1 */
  h: number
  /** roughness 0..1 */
  rough: number
}

function build(id: SurfaceId, size: number): { canvas: HTMLCanvasElement; height: Float32Array; rough: Float32Array } {
  const { canvas, ctx } = makeCtx(size)
  const img = ctx.createImageData(size, size)
  const height = new Float32Array(size * size)
  const rough = new Float32Array(size * size)
  const sampler = SAMPLERS[id]
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size
      const s = sampler(u, v)
      const i = (y * size + x) * 4
      img.data[i] = s.r * 255
      img.data[i + 1] = s.g * 255
      img.data[i + 2] = s.b * 255
      img.data[i + 3] = 255
      height[y * size + x] = s.h
      rough[y * size + x] = s.rough
    }
  }
  ctx.putImageData(img, 0, 0)
  return { canvas, height, rough }
}

function mix(a: number, b: number, t: number) {
  return a + (b - a) * t
}

const SAMPLERS: Record<SurfaceId, (u: number, v: number) => Sample> = {
  // Weathered lime plaster over an old city wall: warm ochre, damp streaks, flaking patches.
  plaster: (u, v) => {
    const grain = fbm(u * 26, v * 26, 11, 5)
    const blotch = fbm(u * 5 + 3, v * 5, 23, 4)
    const damp = Math.pow(Math.max(0, fbm(u * 3, v * 1.4 + 2, 41, 3) - 0.42), 0.7) * (1 - v * 0.4)
    const flake = worley(u * 9, v * 9, 5).d
    const flaking = flake < 0.24 ? 1 : 0
    const base = 0.52 + blotch * 0.16 + grain * 0.08
    const r = mix(base * 0.92, 0.36, damp) * mix(1, 0.82, flaking)
    const g = mix(base * 0.82, 0.31, damp) * mix(1, 0.8, flaking)
    const b = mix(base * 0.63, 0.26, damp) * mix(1, 0.78, flaking)
    return { r, g, b, h: grain * 0.5 + blotch * 0.3 + flaking * 0.25, rough: 0.94 - damp * 0.35 }
  },
  // Colonial-era fired brick with soft mortar joints.
  brick: (u, v) => {
    const rows = 16
    const ry = v * rows
    const row = Math.floor(ry)
    const offset = row % 2 === 0 ? 0 : 0.5
    const cols = 8
    const rx = u * cols + offset
    const col = Math.floor(rx)
    const fx = rx - col
    const fy = ry - row
    const mortar = fx < 0.045 || fx > 0.955 || fy < 0.09 || fy > 0.91
    const tint = hash(col, row, 3)
    const grain = fbm(u * 40, v * 40, 17, 4)
    if (mortar) {
      const m = 0.52 + grain * 0.18
      return { r: m, g: m * 0.96, b: m * 0.88, h: 0.25 + grain * 0.1, rough: 0.98 }
    }
    const wear = fbm(u * 14, v * 14, 29, 4)
    const r = mix(0.42, 0.58, tint) * (0.8 + wear * 0.4)
    const g = mix(0.2, 0.28, tint) * (0.8 + wear * 0.4)
    const b = mix(0.15, 0.2, tint) * (0.8 + wear * 0.4)
    return { r, g, b, h: 0.62 + grain * 0.14, rough: 0.9 - wear * 0.12 }
  },
  // Wet basalt setts, worn smooth in the middle, grimy in the joints.
  cobble: (u, v) => {
    // Setts laid in irregular courses: thin mortar joints, stone-to-stone
    // tonal variation, and worn crowns that catch the light.
    const wx = u + fbm(u * 5, v * 5, 23, 3) * 0.05
    const wy = v + fbm(u * 5 + 3, v * 5, 29, 3) * 0.05
    const w = worley(wx * 9, wy * 9, 13)
    const joint = smoothstep(0.015, 0.075, w.d)
    const crown = smoothstep(0.05, 0.28, w.d)
    const grain = fbm(u * 90, v * 90, 19, 4)
    const wet = fbm(u * 3.5, v * 3.5, 31, 3)
    const stone = 0.3 + w.id * 0.2 + grain * 0.1 + crown * 0.07
    const r = mix(0.075, stone, joint)
    const g = mix(0.07, stone * 0.975, joint)
    const b = mix(0.075, stone * 0.95, joint)
    const rough = mix(0.95, 0.42 + wet * 0.24 - crown * 0.12, Math.pow(joint, 1.4))
    return { r, g, b, h: joint * 0.8 + grain * 0.2, rough }
  },
  // Old teak: dense grain rings, darkened by oil and handling.
  wood: (u, v) => {
    const warp = fbm(u * 3, v * 3, 7, 3) * 0.35
    const rings = Math.sin((v * 9 + warp * 4) * Math.PI * 2)
    const ring = (rings * 0.5 + 0.5) ** 2
    const fibre = fbm(u * 120, v * 8, 43, 3)
    const knot = worley(u * 2.2, v * 2.2, 61).d < 0.11 ? 1 : 0
    const base = 0.3 + ring * 0.16 + fibre * 0.08
    const r = mix(base, 0.12, knot)
    const g = mix(base * 0.66, 0.08, knot)
    const b = mix(base * 0.4, 0.05, knot)
    return { r, g, b, h: ring * 0.6 + fibre * 0.4, rough: 0.72 - ring * 0.14 }
  },
  // Cast iron / brass press parts: brushed, pitted, faintly oxidised.
  metal: (u, v) => {
    const brush = fbm(u * 200, v * 6, 53, 3)
    const pit = worley(u * 26, v * 26, 71).d < 0.12 ? 1 : 0
    const ox = fbm(u * 7, v * 7, 83, 4)
    const base = 0.3 + brush * 0.16
    const r = mix(base * 1.06, 0.26, ox * 0.5) + pit * -0.08
    const g = mix(base * 0.94, 0.19, ox * 0.5) + pit * -0.08
    const b = mix(base * 0.78, 0.13, ox * 0.5) + pit * -0.08
    return { r, g, b, h: brush * 0.4 + (1 - pit) * 0.3, rough: 0.36 + ox * 0.3 + pit * 0.2 }
  },
  // Off-white rag paper. Tonal washes are domain-warped so nothing repeats on a
  // grid, and the age spots fade out smoothly instead of reading as dots.
  paper: (u, v) => {
    const wx = u + fbm(u * 2.1, v * 2.1, 211, 4) * 0.42 - 0.21
    const wy = v + fbm(u * 2.3 + 5, v * 2.3, 217, 4) * 0.42 - 0.21

    const wash = fbm(wx * 1.7, wy * 1.7, 103, 6)
    const wash2 = fbm(wx * 5.5, wy * 5.5, 151, 5)
    const fibreA = fbm(u * 420, v * 130, 97, 2)
    const fibreB = fbm(u * 130, v * 420, 101, 2)
    const fibre = (fibreA + fibreB) * 0.5
    const laid = (Math.sin(v * Math.PI * 2 * 150) * 0.5 + 0.5) * 0.012

    // Tea-coloured staining, soft-edged
    const stainField = fbm(wx * 2.9 + 11, wy * 2.9, 173, 5)
    const stain = smoothstep(0.5, 0.82, stainField) * (0.55 + wash2 * 0.45)

    // Sparse foxing: only a minority of cells spot at all, and they fade out
    const f = worley(wx * 6.5, wy * 6.5, 107)
    const foxing = f.id > 0.8 ? Math.pow(Math.max(0, 1 - f.d / 0.3), 2.2) * 0.55 : 0

    // Uneven, noise-broken edge darkening rather than a clean frame
    const edgeDist = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2
    const edge = Math.pow(Math.max(0, edgeDist - 0.62) / 0.38, 2) * (0.55 + fbm(u * 8, v * 8, 181, 3) * 0.6)

    const base = 0.975 - wash * 0.045 - wash2 * 0.022 + fibre * 0.02 + laid
    const r = base - stain * 0.055 - foxing * 0.075 - edge * 0.1
    const g = base * 0.974 - stain * 0.075 - foxing * 0.1 - edge * 0.12
    const b = base * 0.918 - stain * 0.105 - foxing * 0.135 - edge * 0.15
    return { r, g, b, h: fibre * 0.6 + wash2 * 0.4, rough: 0.95 + fibre * 0.04 }
  },
  // Cheap wartime newsprint: greyer, coarser, uneven ink coverage.
  newsprint: (u, v) => {
    const wx = u + fbm(u * 3, v * 3, 191, 3) * 0.25 - 0.125
    const wy = v + fbm(u * 3 + 9, v * 3, 193, 3) * 0.25 - 0.125
    const fibre = (fbm(u * 460, v * 160, 109, 2) + fbm(u * 160, v * 460, 111, 2)) * 0.5
    const wash = fbm(wx * 2.6, wy * 2.6, 113, 5)
    const ink = fbm(wx * 16, wy * 16, 127, 4)
    const yellowing = smoothstep(0.42, 0.9, fbm(wx * 1.9 + 4, wy * 1.9, 197, 4))
    const base = 0.9 - wash * 0.1 + fibre * 0.03 - ink * 0.05
    const r = base - yellowing * 0.06
    const g = base * 0.965 - yellowing * 0.1
    const b = base * 0.885 - yellowing * 0.17
    return { r, g, b, h: fibre * 0.7 + ink * 0.3, rough: 0.97 }
  },
  // Coarse handspun khadi weave, for the flag cloth.
  cloth: (u, v) => {
    const warp = Math.sin(u * Math.PI * 2 * 150) * 0.5 + 0.5
    const weft = Math.sin(v * Math.PI * 2 * 150) * 0.5 + 0.5
    const weave = Math.max(warp, weft)
    const slub = fbm(u * 40, v * 40, 131, 3)
    const base = 0.72 + weave * 0.12 + slub * 0.1
    return { r: base, g: base * 0.97, b: base * 0.9, h: weave * 0.7 + slub * 0.3, rough: 0.97 }
  },
}

const NORMAL_STRENGTH: Record<SurfaceId, number> = {
  plaster: 1.6,
  brick: 2.6,
  cobble: 3.4,
  wood: 1.2,
  metal: 1.1,
  paper: 0.7,
  newsprint: 0.6,
  cloth: 1.4,
}

export function surface(id: SurfaceId, repeat = 1, size = SIZE): Built {
  const key = `${id}:${repeat}:${size}`
  const hit = cache.get(key)
  if (hit) return hit
  const { canvas, height, rough } = build(id, size)
  const built: Built = {
    map: toTexture(canvas, true, repeat),
    normalMap: toTexture(heightToNormal(height, size, NORMAL_STRENGTH[id]), false, repeat),
    roughnessMap: toTexture(grayCanvas(rough, size), false, repeat),
  }
  cache.set(key, built)
  return built
}

/** Aged paper as a CSS-ready data URL so the 2D interface matches the 3D world. */
const paperUrls = new Map<number, string>()
export function paperDataUrl(size = 1024) {
  const hit = paperUrls.get(size)
  if (hit) return hit
  const { canvas } = build('paper', size)
  const url = canvas.toDataURL('image/jpeg', 0.9)
  paperUrls.set(size, url)
  return url
}

/**
 * Prefers a real scanned paper photograph when one has been placed in
 * public/assets/textures, and falls back to the procedural sheet.
 */
export function resolvePaperUrl(candidates: string[]): Promise<string> {
  return new Promise((resolve) => {
    let i = 0
    const tryNext = () => {
      if (i >= candidates.length) {
        resolve(paperDataUrl())
        return
      }
      const src = candidates[i++]
      const img = new Image()
      img.onload = () => (img.naturalWidth > 64 ? resolve(src) : tryNext())
      img.onerror = tryNext
      img.src = src
    }
    tryNext()
  })
}

export function disposeSurfaces() {
  cache.forEach((b) => {
    b.map.dispose()
    b.normalMap.dispose()
    b.roughnessMap.dispose()
  })
  cache.clear()
}
