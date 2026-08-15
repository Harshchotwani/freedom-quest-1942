import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type { ReactNode } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Hotspot } from './Hotspot'
import { DustMotes, LightShaft, Sway, TRICOLOR, useSurface } from './props'
import type { SurfaceId } from './textures'
import { box, setColliders, type AABB } from './collision'

type Props = {
  onSelect: (id: 'press' | 'stack') => void
  solved: boolean
  focus?: string | null
}

/** One instanced placement inside a Cluster. */
type Place = {
  p: [number, number, number]
  r?: [number, number, number]
  s?: [number, number, number] | number
  c?: string
}

/** A brick cellar 16.4m across and 12.3m deep, under a low joisted ceiling. */
const W = 8.2
const D = 6.15
const CEIL = 3.5
const JOIST_Y = CEIL - 0.1
const BEAM_Y = 3.13

/** The stair climbs out through this hole in the ceiling. */
const HOLE = { x0: 5.3, x1: 7.7, z0: 2.6, z1: 5.8 }
const SHAFT_TOP = 4.06

/** Stair run, measured from the bottom nosing. */
const STAIR_X = 6.5
const STAIR_Z0 = 1.4
const STAIR_GOING = 0.307
const STAIR_RISE = 0.271
const STAIR_COUNT = 14
const STAIR_PITCH = Math.atan2(STAIR_RISE, STAIR_GOING)
const STAIR_SLOPE = Math.hypot(STAIR_GOING, STAIR_RISE)

const COLUMN_X = [-5.4, 5]
const COLUMN_Z = [-4.4, -1.2, 1.6, 5.2]

function rnd(i: number, k = 0) {
  const x = Math.sin(i * 127.1 + k * 311.7 + 1.3) * 43758.5453
  return x - Math.floor(x)
}

/* ------------------------------------------------------------------ shell */

/**
 * One plane per wall. The u repeat is set from the wall's own length so the
 * brick courses stay square, and the two ends take an offset copy of the map
 * so the pattern does not read as the same wall four times.
 */
const WALLS: { p: [number, number, number]; r: [number, number, number]; s: [number, number]; v: number }[] = [
  { p: [0, CEIL / 2, -D], r: [0, 0, 0], s: [W * 2, CEIL], v: 0 },
  { p: [0, CEIL / 2, D], r: [0, Math.PI, 0], s: [W * 2, CEIL], v: 0 },
  { p: [-W, CEIL / 2, 0], r: [0, Math.PI / 2, 0], s: [D * 2, CEIL], v: 1 },
  { p: [W, CEIL / 2, 0], r: [0, -Math.PI / 2, 0], s: [D * 2, CEIL], v: 1 },
]

const CEILING_SLABS: Place[] = [
  { p: [(-W + HOLE.x0) / 2, CEIL + 0.11, 0], s: [HOLE.x0 + W, 0.22, D * 2] },
  { p: [(HOLE.x0 + W) / 2, CEIL + 0.11, (-D + HOLE.z0) / 2], s: [W - HOLE.x0, 0.22, HOLE.z0 + D] },
  { p: [(HOLE.x0 + W) / 2, CEIL + 0.11, (HOLE.z1 + D) / 2], s: [W - HOLE.x0, 0.22, D - HOLE.z1] },
  { p: [(HOLE.x1 + W) / 2, CEIL + 0.11, (HOLE.z0 + HOLE.z1) / 2], s: [W - HOLE.x1, 0.22, HOLE.z1 - HOLE.z0] },
]

/** Shaft lining between the ceiling and the trapdoor. */
const SHAFT_WALLS: Place[] = [
  { p: [HOLE.x0 - 0.06, (CEIL + SHAFT_TOP) / 2, (HOLE.z0 + HOLE.z1) / 2], s: [0.12, SHAFT_TOP - CEIL, HOLE.z1 - HOLE.z0] },
  { p: [HOLE.x1 + 0.06, (CEIL + SHAFT_TOP) / 2, (HOLE.z0 + HOLE.z1) / 2], s: [0.12, SHAFT_TOP - CEIL, HOLE.z1 - HOLE.z0] },
  { p: [(HOLE.x0 + HOLE.x1) / 2, (CEIL + SHAFT_TOP) / 2, HOLE.z0 - 0.06], s: [HOLE.x1 - HOLE.x0, SHAFT_TOP - CEIL, 0.12] },
  { p: [(HOLE.x0 + HOLE.x1) / 2, (CEIL + SHAFT_TOP) / 2, HOLE.z1 + 0.06], s: [HOLE.x1 - HOLE.x0, SHAFT_TOP - CEIL, 0.12] },
]

const JOISTS_LONG: Place[] = Array.from({ length: 14 }, (_, i) => ({
  p: [(-W + HOLE.x0) / 2, JOIST_Y, -5.85 + i * 0.9],
}))
const JOISTS_SHORT: Place[] = Array.from({ length: 9 }, (_, i) => ({
  p: [(HOLE.x0 + W) / 2, JOIST_Y, -5.85 + i * 0.9],
}))

const BEAMS: Place[] = COLUMN_X.map((x) => ({ p: [x, BEAM_Y, 0] as [number, number, number] }))
const COLUMNS: Place[] = COLUMN_X.flatMap((x) => COLUMN_Z.map((z) => ({ p: [x, 1.53, z] as [number, number, number] })))
const COLUMN_FEET: Place[] = COLUMNS.map((c) => ({ p: [c.p[0], 0.08, c.p[2]] }))
const COLUMN_CAPS: Place[] = COLUMNS.map((c) => ({ p: [c.p[0], 3.02, c.p[2]] }))

/** Rendered stone plinth at the foot of every wall, where the damp climbs. */
const SKIRT: Place[] = [
  { p: [0, 0.22, -D + 0.07], s: [W * 2, 0.44, 0.14] },
  { p: [0, 0.22, D - 0.07], s: [W * 2, 0.44, 0.14] },
  { p: [-W + 0.07, 0.22, 0], s: [0.14, 0.44, D * 2] },
  { p: [W - 0.07, 0.22, 0], s: [0.14, 0.44, D * 2] },
]

/* -------------------------------------------------------------- furniture */

const CRATES: Place[] = [
  { p: [-7.6, 0.32, -5.3], r: [0, 0.28, 0] },
  { p: [-7.54, 0.94, -5.24], r: [0, -0.2, 0] },
  { p: [-6.8, 0.32, -5.5], r: [0, 0.66, 0] },
  { p: [7.4, 0.32, 5.3], r: [0, -0.36, 0] },
  { p: [7.46, 0.94, 5.24], r: [0, 0.16, 0] },
  { p: [6.6, 0.32, 5.5], r: [0, 0.22, 0] },
  { p: [-2.6, 0.32, 5.55], r: [0, 0.1, 0] },
  { p: [1.4, 0.32, -5.55], r: [0, -0.44, 0] },
]
const CRATE_LIDS: Place[] = [
  { p: [-7.54, 1.27, -5.24], r: [0, -0.2, 0.04] },
  { p: [7.46, 1.27, 5.24], r: [0, 0.16, -0.03] },
  { p: [-2.6, 0.65, 5.55], r: [0, 0.1, 0] },
]

const REAM_BASES: [number, number][] = [
  [5.5, -5.4],
  [4.85, -5.5],
  [-7.6, -3.2],
  [-3.6, 5.5],
]
const REAMS: Place[] = Array.from({ length: 24 }, (_, i) => {
  const b = REAM_BASES[Math.floor(i / 6)]
  const k = i % 6
  return {
    p: [b[0] + (rnd(i) - 0.5) * 0.05, 0.055 + k * 0.112, b[1] + (rnd(i, 3) - 0.5) * 0.05],
    r: [0, (rnd(i, 5) - 0.5) * 0.22, 0],
  }
})

const SACKS: Place[] = [
  { p: [-6.5, 0.32, 5.4], r: [0, 0.4, 0.06], s: [1, 0.8, 1] },
  { p: [-6.02, 0.3, 5.6], r: [0, -0.6, 0.03], s: [0.92, 0.76, 0.92] },
  { p: [-6.7, 0.84, 5.5], r: [0.1, 0.2, 0], s: [0.8, 0.6, 0.8] },
  { p: [7.5, 0.32, -4.4], r: [0, 0.9, 0.05], s: [1, 0.8, 1] },
]

const BARRELS: Place[] = [
  { p: [-7.72, 0.42, -4.5], r: [0, 0.3, 0] },
  { p: [-7.75, 0.42, 2.9], r: [0, -0.2, 0] },
]
const BARREL_HOOPS: Place[] = BARRELS.flatMap((b) => [
  { p: [b.p[0], 0.16, b.p[2]] as [number, number, number], r: [Math.PI / 2, 0, 0] as [number, number, number] },
  { p: [b.p[0], 0.68, b.p[2]] as [number, number, number], r: [Math.PI / 2, 0, 0] as [number, number, number] },
])

/* ------------------------------------------------------------- type cases */

/** A tray of loose sorts, reused for every open drawer and for the galley. */
const TYPE_BLOCKS = Array.from({ length: 60 }, (_, i) => ({
  x: -0.55 + (i % 20) * 0.057,
  y: 0.018 + rnd(i, 4) * 0.005,
  z: -0.115 + Math.floor(i / 20) * 0.115,
  ry: (rnd(i, 6) - 0.5) * 0.12,
  sy: 0.7 + rnd(i, 8) * 0.6,
}))

const TRAY_AT: { y: number; z: number }[] = [
  { y: 0.86, z: 0.54 },
  { y: 0.6, z: 0.34 },
  { y: 0.34, z: 0.18 },
]
const OPEN_TRAYS: Place[] = TRAY_AT.map((t) => ({ p: [0, t.y, t.z], r: [-0.16, 0, 0] }))
const TRAY_SORTS: Place[] = TRAY_AT.flatMap((t) =>
  TYPE_BLOCKS.map((b) => ({
    p: [b.x, t.y + b.y + b.z * 0.16, t.z + b.z] as [number, number, number],
    r: [-0.16, b.ry, 0] as [number, number, number],
    s: [1, b.sy, 1] as [number, number, number],
  })),
)
const GALLEY_SORTS: Place[] = TYPE_BLOCKS.map((b) => ({
  p: [b.x * 0.92, b.y, b.z] as [number, number, number],
  r: [0, b.ry, 0] as [number, number, number],
  s: [1, b.sy, 1] as [number, number, number],
}))

const DRAWER_FRONTS: Place[] = Array.from({ length: 10 }, (_, i) => ({
  p: [-0.66 + (i % 2) * 1.32, 0.19 + Math.floor(i / 2) * 0.235, 0.46],
}))
const DRAWER_PULLS: Place[] = DRAWER_FRONTS.map((d) => ({ p: [d.p[0], d.p[1] - 0.06, 0.51] }))
const DRAWER_LABELS: Place[] = DRAWER_FRONTS.map((d) => ({ p: [d.p[0], d.p[1] + 0.05, 0.5] }))

/* ------------------------------------------------------------------ walls */

/** Two courses of proofs pinned up to dry, clear of the clock above them. */
const PROOFS: Place[] = Array.from({ length: 28 }, (_, i) => ({
  p: [
    -4.2 + (i % 14) * 0.61 + (rnd(i) - 0.5) * 0.08,
    1.73 + Math.floor(i / 14) * 0.55 + (rnd(i, 2) - 0.5) * 0.06,
    -D + 0.05,
  ],
  r: [0, 0, (rnd(i, 3) - 0.5) * 0.15],
  s: [0.44 + rnd(i, 4) * 0.15, 0.42 + rnd(i, 5) * 0.13, 1],
}))
const PROOF_PINS: Place[] = PROOFS.map((sheet) => ({
  p: [sheet.p[0], sheet.p[1] + (Array.isArray(sheet.s) ? sheet.s[1] : 1) / 2 - 0.025, -D + 0.07],
}))

const BOTTLE_TINTS = ['#2f4a2c', '#4a3a20', '#31413f', '#553a24', '#3a2f22']
const SHELF_Y = [1.06, 1.66, 2.26]
const BOTTLES: Place[] = Array.from({ length: 24 }, (_, i) => {
  const sy = 0.7 + rnd(i, 2) * 0.66
  return {
    p: [7.94, SHELF_Y[Math.floor(i / 8)] + 0.03 + 0.13 * sy, -2.9 + (i % 8) * 0.3 + (rnd(i) - 0.5) * 0.05],
    s: [1, sy, 1],
    c: BOTTLE_TINTS[i % 5],
  }
})
const BOTTLE_LABELS: Place[] = BOTTLES.filter((_, i) => i % 3 === 0).map((b) => ({
  p: [b.p[0] - 0.056, b.p[1], b.p[2]],
  r: [0, -Math.PI / 2, 0],
}))

const APRON_Z = [-3.5, -3.0, -2.5]

/* ------------------------------------------------------------------ chalk */

const SEG_MAP: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abged',
  '3': 'abgcd',
  '4': 'fgbc',
  '5': 'afgcd',
  '6': 'afgedc',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
}

/** Seven-segment strokes, for a date scratched or chalked onto something flat. */
function digitStrokes(text: string, size: number, ox0 = 0, oy0 = 0): Place[] {
  const t = size * 0.11
  const w = size * 0.62
  const step = w + size * 0.26
  const out: Place[] = []
  text.split('').forEach((ch, i) => {
    const ox = ox0 - ((text.length - 1) * step) / 2 + i * step
    for (const s of SEG_MAP[ch] ?? '') {
      if (s === 'a') out.push({ p: [ox, oy0 + size / 2, 0], s: [w, t, t] })
      else if (s === 'g') out.push({ p: [ox, oy0, 0], s: [w, t, t] })
      else if (s === 'd') out.push({ p: [ox, oy0 - size / 2, 0], s: [w, t, t] })
      else if (s === 'f') out.push({ p: [ox - w / 2, oy0 + size / 4, 0], s: [t, size / 2, t] })
      else if (s === 'b') out.push({ p: [ox + w / 2, oy0 + size / 4, 0], s: [t, size / 2, t] })
      else if (s === 'e') out.push({ p: [ox - w / 2, oy0 - size / 4, 0], s: [t, size / 2, t] })
      else out.push({ p: [ox + w / 2, oy0 - size / 4, 0], s: [t, size / 2, t] })
    }
  })
  return out
}

/** Ragged dashes that read as a hand-written run list from across the room. */
function chalkedLines(rows: number, top: number, gap: number, right: number): Place[] {
  const out: Place[] = []
  for (let row = 0; row < rows; row++) {
    let x = -0.52
    for (let word = 0; word < 9; word++) {
      const w = 0.05 + rnd(row * 13 + word, 21) * 0.13
      if (x + w > right) break
      out.push({ p: [x + w / 2, top - row * gap, 0], s: [w, 0.011, 0.008] })
      x += w + 0.036
    }
  }
  return out
}

const SLATE_CHALK: Place[] = [
  ...chalkedLines(4, 0.2, 0.13, 0.5),
  ...digitStrokes('1942', 0.11, 0.36, -0.28),
  ...Array.from({ length: 4 }, (_, i) => ({
    p: [-0.4 + i * 0.05, -0.28, 0] as [number, number, number],
    s: [0.01, 0.12, 0.008] as [number, number, number],
  })),
  { p: [-0.325, -0.28, 0], r: [0, 0, 0.9], s: [0.01, 0.2, 0.008] },
]

const FRESH: Place[] = Array.from({ length: 16 }, (_, i) => ({
  p: [(rnd(i) - 0.5) * 0.05, 0.008 + i * 0.013, (rnd(i, 2) - 0.5) * 0.05],
  r: [0, (rnd(i, 3) - 0.5) * 0.1, 0],
}))

/* -------------------------------------------------------------- colliders */

const COLLIDERS: AABB[] = [
  /* shell */
  box(0, -D - 0.5, W * 2 + 2, 1),
  box(0, D + 0.5, W * 2 + 2, 1),
  box(-W - 0.5, 0, 1, D * 2 + 2),
  box(W + 0.5, 0, 1, D * 2 + 2),
  ...COLUMN_X.flatMap((x) => COLUMN_Z.map((z) => box(x, z, 0.46, 0.46))),
  /* machinery and benches */
  box(-1.4, -0.8, 3.4, 2.6),
  box(-4.2, -3.2, 2.6, 1.7),
  box(-0.2, -5.35, 3.1, 1.5),
  box(3.0, -4.9, 1.7, 1.4),
  box(-6.9, -1.0, 2.0, 2.0),
  box(-7.2, 4.4, 1.3, 1.3),
  box(-7.7, 1.2, 1.1, 1.0),
  box(3.4, 1.4, 2.3, 1.5),
  box(7.8, -1.5, 0.7, 3.6),
  box(STAIR_X, 3.7, 1.9, 4.8),
  /* stores */
  box(-7.4, -5.35, 2.1, 1.5),
  box(7.2, 5.3, 2.2, 1.4),
  box(-6.4, 5.5, 1.5, 1.2),
  box(5.2, -5.45, 1.6, 0.9),
  box(-7.72, -4.5, 0.8, 0.8),
  box(-7.75, 2.9, 0.8, 0.8),
  box(7.5, -4.4, 0.8, 0.8),
  box(-7.6, -3.2, 0.65, 0.5),
  box(-3.6, 5.5, 0.65, 0.5),
  box(-2.6, 5.55, 0.8, 0.8),
  box(1.4, -5.55, 0.8, 0.8),
  box(5.05, 5.75, 1.25, 0.6),
]

export function PressScene({ onSelect, solved, focus = null }: Props) {
  useOnlyMotivatedLight(0.04, 0.07, 0.09)

  useEffect(() => {
    setColliders(COLLIDERS)
    return () => setColliders([])
  }, [])

  return (
    <group>
      <fogExp2 attach="fog" args={['#0a0806', 0.055]} />
      <color attach="background" args={['#070605']} />

      <Shell />

      <PrintingPress />
      <JobbingPress />
      <ComposingBench />
      <TypeCases />
      <Guillotine />
      <InkBench />

      <PaperStack position={[2.35, 0, -1.55]} sheets={18} />
      <PaperStack position={[2.95, 0, -0.95]} sheets={10} rotation={0.42} />
      <PaperStack position={[-3.1, 0, 0.9]} sheets={22} rotation={-0.2} />
      <PaperStack position={[6.3, 0, -3.4]} sheets={15} rotation={0.55} />

      <DryingLine y={2.52} z={-2.4} x0={-4.6} x1={4.4} count={12} />
      <DryingLine y={2.4} z={0.6} x0={-4.6} x1={4.4} count={11} tone="#b7ad91" />
      <DryingLine y={2.46} z={3.2} x0={-4.6} x1={4.4} count={10} tone="#bdb295" />

      <ProofWall />
      <Stove />
      <Stairwell />
      <BottleShelf />
      <Stores />
      <WallGear />
      <SlateBoard />
      <WallClock />

      <PressBulb />
      <HurricaneLantern />

      <DustMotes count={200} radius={7} color="#d8bd8a" />

      <Hotspot
        position={[-1.15, 1.5, -0.35]}
        label="The press"
        hint="Set the forme"
        focus={focus === 'press'}
        onSelect={() => onSelect('press')}
      />
      <Hotspot
        position={[2.35, 0.5, -1.55]}
        label="Fresh sheets"
        hint="Take"
        done={solved}
        pickup
        focus={focus === 'stack' || focus === 'press'}
        onSelect={() => onSelect('stack')}
      />

      {/* Once the pamphlet is set, a finished bundle appears on the imposing stone */}
      {solved && (
        <group position={[-3.77, 0.93, -3.72]} rotation={[0, 0.25, 0]}>
          <Cluster items={FRESH} cast>
            <boxGeometry args={[0.42, 0.013, 0.3]} />
            <NewsprintMaterial color="#b9ae91" />
          </Cluster>
        </group>
      )}
    </group>
  )
}

/* ------------------------------------------------------------- primitives */

/** Instanced placements sharing one geometry and material. */
function Cluster({
  items,
  cast = false,
  receive = false,
  children,
}: {
  items: Place[]
  cast?: boolean
  receive?: boolean
  children: ReactNode
}) {
  const mesh = useRef<THREE.InstancedMesh>(null)

  useLayoutEffect(() => {
    const m = mesh.current
    if (!m) return
    const d = new THREE.Object3D()
    const col = new THREE.Color()
    const tinted = items.some((it) => it.c)
    items.forEach((it, i) => {
      d.position.set(it.p[0], it.p[1], it.p[2])
      d.rotation.set(it.r?.[0] ?? 0, it.r?.[1] ?? 0, it.r?.[2] ?? 0)
      const s = it.s ?? 1
      if (typeof s === 'number') d.scale.setScalar(s)
      else d.scale.set(s[0], s[1], s[2])
      d.updateMatrix()
      m.setMatrixAt(i, d.matrix)
      if (tinted) m.setColorAt(i, col.set(it.c ?? '#ffffff'))
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    m.computeBoundingSphere()
  }, [items])

  return (
    <instancedMesh
      ref={mesh}
      args={[undefined, undefined, items.length]}
      castShadow={cast}
      receiveShadow={receive}
      raycast={() => null}
    >
      {children}
    </instancedMesh>
  )
}

/**
 * The app lights every room with a broad ambient plus a hemisphere fill, which
 * flattens a cellar into grey card. While this scene is mounted that fill is
 * clamped to a trace and restored on the way out, so the only things lighting
 * the room are the bulb, the fire, the lantern and the open trapdoor.
 */
type Capped = { light: THREE.Light; cap: number; prior: number }

function useOnlyMotivatedLight(ambient: number, hemisphere: number, environment: number) {
  const scene = useThree((s) => s.scene)
  const capped = useRef<Capped[]>([])

  useEffect(() => {
    const found: Capped[] = []
    scene.traverse((o) => {
      const light = o as THREE.Light & { isAmbientLight?: boolean; isHemisphereLight?: boolean }
      const cap = light.isAmbientLight ? ambient : light.isHemisphereLight ? hemisphere : null
      if (cap !== null) found.push({ light, cap, prior: light.intensity })
    })
    const priorEnv = scene.environmentIntensity
    capped.current = found
    return () => {
      for (const e of found) e.light.intensity = e.prior
      scene.environmentIntensity = priorEnv
      capped.current = []
    }
  }, [scene, ambient, hemisphere])

  // The app re-renders the world after first paint, which can push the room's
  // default fill straight back onto these lights, so hold the cap every frame.
  useFrame(() => {
    for (const e of capped.current) if (e.light.intensity > e.cap) e.light.intensity = e.cap
    if (scene.environmentIntensity > environment) scene.environmentIntensity = environment
  })
}

/**
 * useSurface hands back shared, cached maps tiled square, which smears brick
 * and stone over a long wall. Cloning lets a surface carry its own u/v density
 * and shift the pattern along without mutating the copy every other room uses.
 */
function useTiled(id: SurfaceId, rx: number, ry: number, offset = 0) {
  const base = useSurface(id, 1)
  return useMemo(() => {
    const clone = (t: THREE.Texture) => {
      const c = t.clone()
      c.repeat.set(rx, ry)
      c.offset.set(offset, offset * 0.37)
      c.needsUpdate = true
      return c
    }
    return { map: clone(base.map), normalMap: clone(base.normalMap), roughnessMap: clone(base.roughnessMap) }
  }, [base, rx, ry, offset])
}

/**
 * Oiled cast iron. The albedo map is deliberately left off: on a metal the base
 * colour is the reflectance, and the sooty procedural map crushes it to black.
 */
function IronMaterial({
  color = '#8b8378',
  metalness = 0.92,
  roughness = 0.7,
}: {
  color?: string
  metalness?: number
  roughness?: number
}) {
  const s = useSurface('metal', 3)
  return (
    <meshStandardMaterial
      normalMap={s.normalMap}
      normalScale={new THREE.Vector2(0.7, 0.7)}
      roughnessMap={s.roughnessMap}
      color={color}
      metalness={metalness}
      roughness={roughness}
    />
  )
}

function BrassMaterial({ color = '#e8c477', roughness = 0.42 }: { color?: string; roughness?: number }) {
  const s = useSurface('metal', 3)
  return <meshStandardMaterial normalMap={s.normalMap} color={color} metalness={0.95} roughness={roughness} />
}

function WoodMaterial({ color = '#a08a6a', roughness = 1 }: { color?: string; roughness?: number }) {
  const s = useSurface('wood', 3)
  return (
    <meshStandardMaterial
      map={s.map}
      normalMap={s.normalMap}
      normalScale={new THREE.Vector2(1.1, 1.1)}
      roughnessMap={s.roughnessMap}
      color={color}
      roughness={roughness}
    />
  )
}

function NewsprintMaterial({ color = '#b0a58a', double = false }: { color?: string; double?: boolean }) {
  const s = useSurface('newsprint', 1)
  return (
    <meshStandardMaterial
      map={s.map}
      normalMap={s.normalMap}
      color={color}
      roughness={0.98}
      side={double ? THREE.DoubleSide : THREE.FrontSide}
    />
  )
}

function ClothMaterial({ color = '#7c7157', double = false }: { color?: string; double?: boolean }) {
  const s = useSurface('cloth', 3)
  return (
    <meshStandardMaterial
      map={s.map}
      normalMap={s.normalMap}
      color={color}
      roughness={0.99}
      side={double ? THREE.DoubleSide : THREE.FrontSide}
    />
  )
}

/* ------------------------------------------------------------------ shell */

/** Floor, brick shell, joisted ceiling on cast-iron columns, stair shaft. */
function Shell() {
  const cobble = useTiled('cobble', 15, 11)
  const brickA = useTiled('brick', 14, 3)
  const brickB = useTiled('brick', 10.5, 3, 0.41)
  const stone = useSurface('plaster', 2)
  const bricks = [brickA, brickB]

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[W * 2, D * 2]} />
        <meshStandardMaterial
          map={cobble.map}
          normalMap={cobble.normalMap}
          roughnessMap={cobble.roughnessMap}
          normalScale={new THREE.Vector2(1.7, 1.7)}
          color="#5b564d"
        />
      </mesh>

      {/* Ink and oil trodden into the setts where the pressman stands */}
      <mesh position={[-1.4, 0.004, 0.4]} rotation={[-Math.PI / 2, 0, 0.3]} receiveShadow>
        <circleGeometry args={[1.35, 20]} />
        <meshStandardMaterial color="#100d0a" roughness={0.32} metalness={0.05} transparent opacity={0.72} />
      </mesh>

      {WALLS.map((w, i) => (
        <mesh key={i} position={w.p} rotation={w.r} receiveShadow>
          <planeGeometry args={w.s} />
          <meshStandardMaterial
            map={bricks[w.v].map}
            normalMap={bricks[w.v].normalMap}
            roughnessMap={bricks[w.v].roughnessMap}
            normalScale={new THREE.Vector2(1.8, 1.8)}
            color="#7a6f66"
          />
        </mesh>
      ))}

      <Cluster items={SKIRT} receive>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial map={stone.map} normalMap={stone.normalMap} color="#565046" roughness={1} />
      </Cluster>

      <Cluster items={CEILING_SLABS} cast receive>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#120f0c" roughness={1} />
      </Cluster>
      <Cluster items={SHAFT_WALLS} cast receive>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial map={stone.map} normalMap={stone.normalMap} color="#4a443b" roughness={1} />
      </Cluster>

      <Cluster items={JOISTS_LONG} cast receive>
        <boxGeometry args={[HOLE.x0 + W, 0.2, 0.14]} />
        <WoodMaterial color="#6d5b41" />
      </Cluster>
      <Cluster items={JOISTS_SHORT} cast receive>
        <boxGeometry args={[W - HOLE.x0, 0.2, 0.14]} />
        <WoodMaterial color="#6d5b41" />
      </Cluster>
      <Cluster items={BEAMS} cast receive>
        <boxGeometry args={[0.3, 0.34, D * 2]} />
        <WoodMaterial color="#7a6748" />
      </Cluster>

      <Cluster items={COLUMNS} cast receive>
        <cylinderGeometry args={[0.11, 0.14, 3, 12]} />
        <IronMaterial color="#6f6a62" roughness={0.85} />
      </Cluster>
      <Cluster items={COLUMN_FEET} cast receive>
        <cylinderGeometry args={[0.24, 0.28, 0.16, 12]} />
        <IronMaterial color="#6a655d" roughness={0.9} />
      </Cluster>
      <Cluster items={COLUMN_CAPS} cast receive>
        <cylinderGeometry args={[0.26, 0.18, 0.14, 12]} />
        <IronMaterial color="#6a655d" roughness={0.9} />
      </Cluster>
    </group>
  )
}

/* ---------------------------------------------------------------- presses */

const WHEEL_SPOKES: Place[] = [0, 1, 2].map((i) => ({
  p: [0, 0, 0] as [number, number, number],
  r: [0, 0, (i * Math.PI) / 3] as [number, number, number],
}))

/** The Wharfedale in the middle of the room: the reason the cellar exists. */
function PrintingPress() {
  const wheel = useRef<THREE.Group>(null)
  const roller = useRef<THREE.Mesh>(null)
  useFrame((_, delta) => {
    if (wheel.current) wheel.current.rotation.z += delta * 0.5
    if (roller.current) roller.current.rotation.x += delta * 1.3
  })

  return (
    <group position={[-1.4, 0, -0.8]} rotation={[0, 0.3, 0]}>
      <mesh position={[0, 0.3, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.4, 0.6, 1.4]} />
        <IronMaterial color="#7d766c" />
      </mesh>
      <Cluster items={[{ p: [-1.02, 1.28, 0] }, { p: [1.02, 1.28, 0] }]} cast receive>
        <boxGeometry args={[0.28, 1.96, 1.2]} />
        <IronMaterial color="#8b8378" />
      </Cluster>
      <mesh position={[0, 2.28, 0]} castShadow>
        <boxGeometry args={[2.4, 0.3, 1.06]} />
        <IronMaterial color="#948b7f" roughness={0.62} />
      </mesh>

      {/* Bed, with the forme locked up and a sheet laid on */}
      <mesh position={[0, 0.7, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.8, 0.12, 1.06]} />
        <IronMaterial color="#6e685f" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.765, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[1.24, 0.86]} />
        <NewsprintMaterial color="#b3a88c" />
      </mesh>

      <mesh ref={roller} position={[0, 1.5, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.3, 0.3, 1.56, 22]} />
        <IronMaterial color="#9c9285" roughness={0.5} />
      </mesh>
      <mesh position={[0, 1.86, -0.44]} rotation={[0.35, 0, 0]} castShadow>
        <boxGeometry args={[1.5, 0.03, 0.5]} />
        <WoodMaterial color="#9c8461" />
      </mesh>

      <group ref={wheel} position={[1.42, 1.14, 0.14]} rotation={[0, Math.PI / 2, 0]}>
        <mesh castShadow>
          <torusGeometry args={[0.62, 0.06, 8, 30]} />
          <IronMaterial color="#847c71" roughness={0.6} />
        </mesh>
        <Cluster items={WHEEL_SPOKES} cast>
          <boxGeometry args={[1.2, 0.05, 0.05]} />
          <IronMaterial color="#847c71" roughness={0.6} />
        </Cluster>
        <mesh castShadow>
          <cylinderGeometry args={[0.11, 0.11, 0.22, 12]} />
          <BrassMaterial />
        </mesh>
      </group>

      {/* Drive gear and the pressman's lever */}
      <mesh position={[-1.3, 0.7, 0.22]} rotation={[0, Math.PI / 2, 0]} castShadow>
        <cylinderGeometry args={[0.3, 0.3, 0.09, 18]} />
        <IronMaterial color="#7d766c" roughness={0.6} />
      </mesh>
      <mesh position={[-1.24, 1.62, 0.45]} rotation={[0, 0, 0.52]} castShadow>
        <cylinderGeometry args={[0.045, 0.055, 1.42, 8]} />
        <WoodMaterial color="#9d8259" />
      </mesh>

      {/* Ink disc, delivery board and the maker's plate */}
      <mesh position={[1.1, 2.46, 0]} rotation={[-Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.34, 0.34, 0.05, 20]} />
        <meshStandardMaterial color="#0e0c0a" roughness={0.24} metalness={0.35} />
      </mesh>
      <mesh position={[0, 0.94, 0.78]} rotation={[-0.24, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.5, 0.04, 0.52]} />
        <WoodMaterial color="#8e7752" />
      </mesh>
      <mesh position={[0, 0.985, 0.755]} rotation={[-0.24 - Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.1, 0.4]} />
        <NewsprintMaterial color="#b5aa8e" double />
      </mesh>
      <mesh position={[0, 0.42, 0.706]} castShadow>
        <boxGeometry args={[0.4, 0.13, 0.02]} />
        <BrassMaterial roughness={0.5} />
      </mesh>
      <Cluster
        items={[{ p: [-1.02, 0.04, -0.5] }, { p: [1.02, 0.04, -0.5] }, { p: [-1.02, 0.04, 0.5] }, { p: [1.02, 0.04, 0.5] }]}
        receive
      >
        <boxGeometry args={[0.4, 0.08, 0.4]} />
        <IronMaterial color="#6a655d" roughness={0.85} />
      </Cluster>
    </group>
  )
}

/** The little treadle platen in the west bay, kept for handbills. */
function JobbingPress() {
  const wheel = useRef<THREE.Group>(null)
  useFrame((_, delta) => {
    if (wheel.current) wheel.current.rotation.z += delta * 0.22
  })

  return (
    <group position={[-6.9, 0, -1]} rotation={[0, 1.2, 0]}>
      <mesh position={[0, 0.26, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.5, 0.52, 0.95]} />
        <IronMaterial color="#7b746a" roughness={0.8} />
      </mesh>
      <Cluster items={[{ p: [-0.6, 1.1, 0] }, { p: [0.6, 1.1, 0] }]} cast>
        <boxGeometry args={[0.22, 1.16, 0.82]} />
        <IronMaterial color="#867e73" />
      </Cluster>
      <mesh position={[0, 1.78, 0]} castShadow>
        <boxGeometry args={[1.5, 0.24, 0.74]} />
        <IronMaterial color="#8e857a" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.63, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.05, 0.1, 0.76]} />
        <IronMaterial color="#6c665e" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.69, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.72, 0.5]} />
        <NewsprintMaterial color="#aca182" />
      </mesh>
      <mesh position={[0, 1.2, 0]} castShadow>
        <cylinderGeometry args={[0.06, 0.06, 0.92, 12]} />
        <IronMaterial color="#9a9084" roughness={0.5} />
      </mesh>
      <group ref={wheel} position={[0, 2.06, 0]}>
        <mesh castShadow>
          <torusGeometry args={[0.42, 0.045, 6, 22]} />
          <IronMaterial color="#847c71" roughness={0.62} />
        </mesh>
        <Cluster items={WHEEL_SPOKES} cast>
          <boxGeometry args={[0.82, 0.04, 0.04]} />
          <IronMaterial color="#847c71" roughness={0.62} />
        </Cluster>
      </group>
      <mesh position={[0, 0.09, 0.68]} rotation={[0.06, 0, 0]} castShadow>
        <boxGeometry args={[0.72, 0.05, 0.22]} />
        <IronMaterial color="#6c665e" roughness={0.85} />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------ composition */

/** Stone-topped imposing bench: galley of standing type, chase, stick, mallet. */
function ComposingBench() {
  return (
    <group position={[-4.2, 0, -3.2]} rotation={[0, 0.25, 0]}>
      <mesh position={[0, 0.86, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.3, 0.14, 1.1]} />
        <meshStandardMaterial color="#4f4b45" roughness={0.42} metalness={0.06} />
      </mesh>
      <mesh position={[0, 0.72, 0]} castShadow>
        <boxGeometry args={[2.2, 0.16, 1]} />
        <WoodMaterial color="#8a7452" />
      </mesh>
      <Cluster
        items={[
          { p: [-1.02, 0.32, -0.42] },
          { p: [1.02, 0.32, -0.42] },
          { p: [-1.02, 0.32, 0.42] },
          { p: [1.02, 0.32, 0.42] },
        ]}
        cast
      >
        <boxGeometry args={[0.12, 0.64, 0.12]} />
        <WoodMaterial color="#7a663f" />
      </Cluster>
      <mesh position={[0, 0.18, 0]} receiveShadow>
        <boxGeometry args={[2.1, 0.05, 0.86]} />
        <WoodMaterial color="#6f5c3b" />
      </mesh>

      <group position={[0.42, 0.93, 0.06]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[1.3, 0.02, 0.44]} />
          <IronMaterial color="#7f776c" roughness={0.55} />
        </mesh>
        <Cluster items={GALLEY_SORTS} cast>
          <boxGeometry args={[0.05, 0.028, 0.1]} />
          <IronMaterial color="#a49a8b" roughness={0.5} />
        </Cluster>
      </group>

      {/* Chase sides, composing stick, mallet — the lantern owns the left end */}
      <Cluster items={[{ p: [-0.42, 0.94, -0.3] }, { p: [-0.42, 0.94, 0.3] }]} cast>
        <boxGeometry args={[0.72, 0.04, 0.035]} />
        <IronMaterial color="#8a8175" roughness={0.55} />
      </Cluster>
      <mesh position={[-0.3, 0.97, 0.43]} rotation={[0, 0.3, 0]} castShadow>
        <boxGeometry args={[0.36, 0.05, 0.1]} />
        <IronMaterial color="#9c9284" roughness={0.45} />
      </mesh>
      <mesh position={[-0.36, 0.99, -0.42]} rotation={[0, 0.9, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.05, 0.05, 0.17, 10]} />
        <WoodMaterial color="#a58a5c" />
      </mesh>
      <Etching text="1942" position={[-0.6, 0.86, 0.5528]} size={0.05} />
    </group>
  )
}

/** Bank of type cases against the far wall, three drawers hauled open. */
function TypeCases() {
  return (
    <group position={[-0.2, 0, -5.48]}>
      <mesh position={[0, 0.6, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.8, 1.2, 0.92]} />
        <WoodMaterial color="#8b7550" />
      </mesh>
      <mesh position={[0, 1.24, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.94, 0.08, 1.02]} />
        <WoodMaterial color="#9b8257" />
      </mesh>
      <mesh position={[0, 0.06, 0]} receiveShadow>
        <boxGeometry args={[2.86, 0.12, 0.96]} />
        <WoodMaterial color="#6f5c3b" />
      </mesh>
      <Cluster items={DRAWER_FRONTS} cast>
        <boxGeometry args={[1.26, 0.21, 0.05]} />
        <WoodMaterial color="#9a8156" />
      </Cluster>
      <Cluster items={DRAWER_PULLS} cast>
        <boxGeometry args={[0.2, 0.035, 0.05]} />
        <BrassMaterial roughness={0.5} />
      </Cluster>
      <Cluster items={DRAWER_LABELS}>
        <planeGeometry args={[0.3, 0.07]} />
        <NewsprintMaterial color="#bcb195" />
      </Cluster>

      <Cluster items={OPEN_TRAYS} cast receive>
        <boxGeometry args={[1.26, 0.06, 0.46]} />
        <WoodMaterial color="#9a8156" />
      </Cluster>
      <Cluster items={TRAY_SORTS} cast>
        <boxGeometry args={[0.05, 0.028, 0.1]} />
        <IronMaterial color="#9d9385" roughness={0.5} />
      </Cluster>

      <mesh position={[-0.72, 1.29, 0.08]} rotation={[-Math.PI / 2, 0, 0.22]}>
        <planeGeometry args={[0.5, 0.66]} />
        <NewsprintMaterial color="#b8ad91" double />
      </mesh>
    </group>
  )
}

const OFFCUTS: Place[] = Array.from({ length: 9 }, (_, i) => ({
  p: [0.5 + (rnd(i, 12) - 0.5) * 0.7, 0.003, 0.8 + (rnd(i, 14) - 0.5) * 0.7],
  r: [-Math.PI / 2, 0, rnd(i, 16) * 3],
  s: [0.5 + rnd(i, 18) * 0.6, 1, 1],
}))

/** Lever guillotine for trimming the pamphlets down to size. */
function Guillotine() {
  const paper = useSurface('newsprint', 1)
  return (
    <group position={[3, 0, -4.9]} rotation={[0, -0.22, 0]}>
      <mesh position={[0, 0.82, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.4, 0.1, 1.1]} />
        <WoodMaterial color="#8a7452" />
      </mesh>
      <Cluster
        items={[
          { p: [-0.6, 0.39, -0.44] },
          { p: [0.6, 0.39, -0.44] },
          { p: [-0.6, 0.39, 0.44] },
          { p: [0.6, 0.39, 0.44] },
        ]}
        cast
      >
        <boxGeometry args={[0.1, 0.78, 0.1]} />
        <WoodMaterial color="#7a663f" />
      </Cluster>
      <mesh position={[0, 0.9, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.3, 0.07, 1]} />
        <IronMaterial color="#7a736a" roughness={0.6} />
      </mesh>
      <mesh position={[0, 1, -0.4]} castShadow>
        <boxGeometry args={[1.24, 0.14, 0.05]} />
        <IronMaterial color="#82796e" roughness={0.6} />
      </mesh>
      <mesh position={[0.63, 1.24, 0]} castShadow>
        <boxGeometry args={[0.1, 0.62, 1.02]} />
        <IronMaterial color="#7a736a" roughness={0.62} />
      </mesh>
      <mesh position={[0.34, 1.66, 0]} rotation={[0, 0, 0.62]} castShadow>
        <boxGeometry args={[0.09, 1.28, 0.16]} />
        <IronMaterial color="#8e857a" roughness={0.5} />
      </mesh>
      <mesh position={[0.31, 1.62, 0]} rotation={[0, 0, 0.62]} castShadow>
        <boxGeometry args={[0.02, 1.1, 0.11]} />
        <IronMaterial color="#cfc7ba" roughness={0.18} />
      </mesh>
      <mesh position={[-0.02, 2.24, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.035, 0.035, 0.24, 8]} />
        <WoodMaterial color="#a58a5c" />
      </mesh>
      <mesh position={[-0.18, 0.99, 0.06]} castShadow receiveShadow>
        <boxGeometry args={[0.56, 0.11, 0.72]} />
        <NewsprintMaterial color="#b3a88c" />
      </mesh>
      <Cluster items={OFFCUTS}>
        <planeGeometry args={[0.42, 0.035]} />
        <meshStandardMaterial map={paper.map} color="#b3a88c" roughness={0.98} side={THREE.DoubleSide} />
      </Cluster>
    </group>
  )
}

/** Ink slab, rollers and rags — and the flag somebody pushed underneath. */
function InkBench() {
  return (
    <group position={[3.4, 0, 1.4]} rotation={[0, -0.45, 0]}>
      <mesh position={[0, 0.78, 0]} castShadow receiveShadow>
        <boxGeometry args={[2, 0.09, 0.96]} />
        <WoodMaterial color="#8a7452" />
      </mesh>
      <Cluster
        items={[
          { p: [-0.88, 0.38, -0.38] },
          { p: [0.88, 0.38, -0.38] },
          { p: [-0.88, 0.38, 0.38] },
          { p: [0.88, 0.38, 0.38] },
        ]}
        cast
      >
        <boxGeometry args={[0.1, 0.78, 0.1]} />
        <WoodMaterial color="#7a663f" />
      </Cluster>

      <mesh position={[-0.5, 0.85, 0.02]} castShadow receiveShadow>
        <boxGeometry args={[0.62, 0.05, 0.46]} />
        <meshStandardMaterial color="#0d0b09" roughness={0.22} metalness={0.3} />
      </mesh>
      <Cluster
        items={[
          { p: [-0.52, 0.93, -0.3], r: [0, 0.28, Math.PI / 2] },
          { p: [-0.24, 0.93, -0.34], r: [0, -0.42, Math.PI / 2] },
        ]}
        cast
      >
        <cylinderGeometry args={[0.05, 0.05, 0.36, 14]} />
        <meshStandardMaterial color="#161310" roughness={0.62} />
      </Cluster>
      <Cluster
        items={[
          { p: [-0.52, 1.14, -0.3], r: [0, 0.28, Math.PI / 2] },
          { p: [-0.24, 1.14, -0.34], r: [0, -0.42, Math.PI / 2] },
        ]}
        cast
      >
        <cylinderGeometry args={[0.012, 0.012, 0.2, 6]} />
        <IronMaterial color="#9a9084" roughness={0.45} />
      </Cluster>

      <mesh position={[0.66, 0.9, -0.16]} castShadow>
        <cylinderGeometry args={[0.13, 0.13, 0.16, 14]} />
        <IronMaterial color="#7f776c" roughness={0.8} />
      </mesh>
      <mesh position={[0.66, 1, -0.16]} rotation={[0.2, 0, 0.3]} castShadow>
        <cylinderGeometry args={[0.012, 0.012, 0.26, 6]} />
        <WoodMaterial color="#a58a5c" />
      </mesh>
      <Cluster
        items={[
          { p: [0.72, 0.835, 0.3], r: [-Math.PI / 2, 0, 0.4] },
          { p: [0.5, 0.835, 0.36], r: [-Math.PI / 2, 0, 1.2], s: [0.8, 0.8, 1] },
        ]}
      >
        <planeGeometry args={[0.28, 0.22]} />
        <ClothMaterial color="#5d5445" double />
      </Cluster>

      {/* Hidden gem: the tricolour, folded and pushed under the bench */}
      <group position={[0.1, 0.03, 0.05]} rotation={[0, 0.18, 0]}>
        <Cluster
          items={[
            { p: [0, 0, 0], c: TRICOLOR.green },
            { p: [0, 0.045, 0], c: TRICOLOR.white },
            { p: [0, 0.09, 0], c: TRICOLOR.saffron },
          ]}
          receive
        >
          <boxGeometry args={[0.62, 0.045, 0.4]} />
          <ClothMaterial color="#ffffff" />
        </Cluster>
      </group>
    </group>
  )
}

function PaperStack({
  position,
  sheets,
  rotation = 0,
}: {
  position: [number, number, number]
  sheets: number
  rotation?: number
}) {
  const items = useMemo<Place[]>(
    () =>
      Array.from({ length: sheets }, (_, i) => ({
        p: [Math.sin(i * 2.3) * 0.012, 0.006 + i * 0.011, Math.cos(i * 1.7) * 0.012],
        r: [0, Math.sin(i) * 0.04, 0],
      })),
    [sheets],
  )
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <Cluster items={items} cast receive>
        <boxGeometry args={[0.6, 0.01, 0.44]} />
        <NewsprintMaterial />
      </Cluster>
    </group>
  )
}

/** A sagging cord with damp proofs pegged along it. */
function DryingLine({
  y,
  z,
  x0,
  x1,
  count,
  tone = '#b0a58a',
}: {
  y: number
  z: number
  x0: number
  x1: number
  count: number
  tone?: string
}) {
  const curve = useMemo(
    () =>
      new THREE.CatmullRomCurve3(
        Array.from({ length: 10 }, (_, i) => {
          const t = i / 9
          return new THREE.Vector3(x0 + (x1 - x0) * t, y - Math.sin(t * Math.PI) * 0.2, z)
        }),
      ),
    [x0, x1, y, z],
  )

  const sheets = useMemo<Place[]>(
    () =>
      Array.from({ length: count }, (_, i) => {
        const t = (i + 0.5) / count
        const h = 0.46 + rnd(i + count, 1) * 0.26
        return {
          p: [x0 + (x1 - x0) * t, y - Math.sin(t * Math.PI) * 0.2 - h / 2 - 0.03, z + (rnd(i, 3) - 0.5) * 0.06],
          r: [0, (rnd(i, 5) - 0.5) * 0.5, (rnd(i, 7) - 0.5) * 0.09],
          s: [0.34 + rnd(i, 9) * 0.13, h, 1],
        }
      }),
    [count, x0, x1, y, z],
  )

  const pegs = useMemo<Place[]>(
    () => sheets.map((s) => ({ p: [s.p[0], s.p[1] + (Array.isArray(s.s) ? s.s[1] : 1) / 2, s.p[2]] })),
    [sheets],
  )

  return (
    <group>
      <mesh raycast={() => null}>
        <tubeGeometry args={[curve, 14, 0.007, 5, false]} />
        <meshStandardMaterial color="#2d251c" roughness={0.96} />
      </mesh>
      <Cluster items={sheets} cast>
        <planeGeometry args={[1, 1]} />
        <NewsprintMaterial color={tone} double />
      </Cluster>
      <Cluster items={pegs}>
        <boxGeometry args={[0.022, 0.06, 0.022]} />
        <WoodMaterial color="#a58a5c" />
      </Cluster>
    </group>
  )
}

/** Proofs pinned across the far wall above the type cases. */
function ProofWall() {
  return (
    <group>
      <Cluster items={PROOFS} receive>
        <planeGeometry args={[1, 1]} />
        <NewsprintMaterial color="#a99e83" />
      </Cluster>
      <Cluster items={PROOF_PINS}>
        <sphereGeometry args={[0.013, 6, 6]} />
        <BrassMaterial roughness={0.35} />
      </Cluster>
    </group>
  )
}

/* ----------------------------------------------------------------- lights */

/**
 * The bare bulb over the press: the light the room is really built around.
 * Shadow caster, gently swung, filament flickering on a slack supply.
 */
function PressBulb() {
  const light = useRef<THREE.PointLight>(null)
  const filament = useRef<THREE.MeshStandardMaterial>(null)

  useFrame((state) => {
    const t = state.clock.elapsedTime
    const f = 1 + Math.sin(t * 8.7) * 0.024 + Math.sin(t * 2.3) * 0.045 + Math.sin(t * 31.4) * 0.012
    if (light.current) light.current.intensity = 22 * f
    if (filament.current) filament.current.emissiveIntensity = 9 * f
  })

  return (
    <group position={[-1.4, CEIL - 0.2, -0.8]}>
      <Sway amount={0.026} speed={0.5}>
        <mesh raycast={() => null} position={[0, -0.36, 0]}>
          <cylinderGeometry args={[0.005, 0.005, 0.72, 5]} />
          <meshStandardMaterial color="#161210" roughness={0.9} />
        </mesh>
        <mesh raycast={() => null} position={[0, -0.76, 0]} castShadow>
          <cylinderGeometry args={[0.032, 0.026, 0.09, 10]} />
          <BrassMaterial color="#b09055" roughness={0.55} />
        </mesh>
        <mesh raycast={() => null} position={[0, -0.88, 0]}>
          <sphereGeometry args={[0.07, 16, 14]} />
          <meshStandardMaterial
            color="#3a2f20"
            emissive="#ffc271"
            emissiveIntensity={1.1}
            roughness={0.06}
            metalness={0}
            transparent
            opacity={0.34}
          />
        </mesh>
        <mesh raycast={() => null} position={[0, -0.88, 0]}>
          <sphereGeometry args={[0.016, 8, 8]} />
          <meshStandardMaterial ref={filament} color="#fff3d6" emissive="#ffbe63" emissiveIntensity={9} />
        </mesh>
        <pointLight
          ref={light}
          position={[0, -0.88, 0]}
          color="#ffb765"
          intensity={22}
          distance={13}
          decay={2}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-bias={-0.0013}
          shadow-normalBias={0.02}
        />
        <LightShaft position={[0, -1.9, 0]} radius={1.5} height={2} color="#ffb765" opacity={0.045} />
      </Sway>
    </group>
  )
}

/** Hurricane lamp standing on the imposing bench, wick turned low. */
function HurricaneLantern() {
  const glow = useRef<THREE.PointLight>(null)
  const flame = useRef<THREE.MeshStandardMaterial>(null)
  useFrame((state) => {
    const t = state.clock.elapsedTime
    const f = 1 + Math.sin(t * 6.3) * 0.07 + Math.sin(t * 2.7) * 0.05
    if (glow.current) glow.current.intensity = 3.4 * f
    if (flame.current) flame.current.emissiveIntensity = 5 * f
  })

  return (
    <group position={[-5.12, 0.97, -2.97]} rotation={[0, 0.25, 0]}>
      <mesh castShadow>
        <cylinderGeometry args={[0.085, 0.11, 0.08, 14]} />
        <IronMaterial color="#6f6960" roughness={0.85} />
      </mesh>
      <Cluster
        items={[0, 1, 2, 3].map((i) => ({
          p: [Math.cos((i * Math.PI) / 2) * 0.078, 0.18, Math.sin((i * Math.PI) / 2) * 0.078] as [number, number, number],
        }))}
        cast
      >
        <cylinderGeometry args={[0.006, 0.006, 0.24, 5]} />
        <IronMaterial color="#6f6960" roughness={0.8} />
      </Cluster>
      <mesh position={[0, 0.18, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.062, 0.075, 0.22, 14, 1, true]} />
        <meshStandardMaterial
          color="#3d3324"
          emissive="#ffb96e"
          emissiveIntensity={0.7}
          roughness={0.08}
          transparent
          opacity={0.3}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[0, 0.15, 0]} raycast={() => null}>
        <coneGeometry args={[0.02, 0.075, 8]} />
        <meshStandardMaterial ref={flame} color="#ffdba4" emissive="#ff9a34" emissiveIntensity={5} />
      </mesh>
      <mesh position={[0, 0.33, 0]} castShadow>
        <coneGeometry args={[0.1, 0.11, 14]} />
        <IronMaterial color="#6f6960" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.42, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.05, 0.005, 5, 12, Math.PI]} />
        <IronMaterial color="#6f6960" roughness={0.8} />
      </mesh>
      <pointLight ref={glow} position={[0, 0.17, 0]} color="#ff9a45" intensity={3.4} distance={5} decay={2} />
      {/* Heat haze off the chimney rather than a pool: the lamp stands on wood */}
      <LightShaft position={[0, 0.63, 0]} radius={0.19} height={0.5} color="#ff9a45" opacity={0.05} />
    </group>
  )
}

/** Cast-iron stove, door ajar, a page burning down inside it. */
function Stove() {
  const glow = useRef<THREE.PointLight>(null)
  const ember = useRef<THREE.MeshStandardMaterial>(null)
  useFrame((state) => {
    const t = state.clock.elapsedTime
    const f = 1 + Math.sin(t * 5.1) * 0.16 + Math.sin(t * 1.7) * 0.12 + Math.sin(t * 11.3) * 0.05
    if (glow.current) glow.current.intensity = 3.6 * f
    if (ember.current) ember.current.emissiveIntensity = 3 * f
  })

  return (
    <group position={[-7.2, 0, 4.4]} rotation={[0, 1.15, 0]}>
      <mesh position={[0, 0.5, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.4, 0.45, 1, 18]} />
        <IronMaterial color="#6b665e" roughness={0.85} />
      </mesh>
      <mesh position={[0, 1.03, 0]} castShadow>
        <cylinderGeometry args={[0.48, 0.48, 0.07, 18]} />
        <IronMaterial color="#767066" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.09, 0]} receiveShadow>
        <cylinderGeometry args={[0.5, 0.52, 0.18, 18]} />
        <IronMaterial color="#615c55" roughness={0.9} />
      </mesh>
      <mesh position={[0, 2.3, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.1, 2.5, 12]} />
        <IronMaterial color="#655f58" roughness={0.88} />
      </mesh>

      <mesh position={[0, 0.52, 0.4]}>
        <planeGeometry args={[0.36, 0.3]} />
        <meshStandardMaterial ref={ember} color="#ff8a2b" emissive="#ff4f0d" emissiveIntensity={3} />
      </mesh>
      <mesh position={[0.3, 0.52, 0.42]} rotation={[0, -0.9, 0]} castShadow>
        <boxGeometry args={[0.4, 0.34, 0.03]} />
        <IronMaterial color="#5e5952" roughness={0.9} />
      </mesh>
      <pointLight ref={glow} position={[0, 0.55, 0.55]} color="#ff5f1f" intensity={3.6} distance={5.5} decay={2} />

      {/* Hidden gem: half a printed page, charred, lying in the ash */}
      <group position={[0.14, 0.19, 0.66]} rotation={[-Math.PI / 2, 0, 0.6]}>
        <mesh>
          <planeGeometry args={[0.24, 0.3]} />
          <NewsprintMaterial color="#b0a58a" double />
        </mesh>
        <mesh position={[0, 0.11, 0.002]}>
          <planeGeometry args={[0.24, 0.09]} />
          <meshStandardMaterial color="#15100d" emissive="#ff4d0a" emissiveIntensity={0.5} side={THREE.DoubleSide} />
        </mesh>
      </group>

      <mesh position={[0.17, 1.17, -0.06]} castShadow>
        <sphereGeometry args={[0.14, 14, 10]} />
        <IronMaterial color="#7a736a" roughness={0.6} />
      </mesh>
      <mesh position={[0.31, 1.21, -0.06]} rotation={[0, 0, -0.9]} castShadow>
        <coneGeometry args={[0.035, 0.14, 8]} />
        <IronMaterial color="#7a736a" roughness={0.6} />
      </mesh>
      <mesh position={[0.17, 1.29, -0.06]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.1, 0.008, 5, 12, Math.PI]} />
        <IronMaterial color="#7a736a" roughness={0.6} />
      </mesh>

      <mesh position={[-0.66, 0.16, 0.34]} rotation={[0, 0.4, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.19, 0.14, 0.32, 12]} />
        <IronMaterial color="#5e5952" roughness={0.9} />
      </mesh>
      <Cluster
        items={[
          { p: [0.6, 0.5, 0.3], r: [0, 0, 0.14] },
          { p: [0.68, 0.5, 0.34], r: [0, 0, -0.1] },
        ]}
        cast
      >
        <cylinderGeometry args={[0.012, 0.012, 1, 6]} />
        <IronMaterial color="#8a8175" roughness={0.6} />
      </Cluster>
    </group>
  )
}

/** Wooden stair to the trapdoor: the only daylight down here, and it is cold. */
function Stairwell() {
  const target = useMemo(() => new THREE.Object3D(), [])

  const treads = useMemo<Place[]>(
    () => Array.from({ length: STAIR_COUNT }, (_, i) => ({ p: [0, 0.27 + i * STAIR_RISE, STAIR_Z0 + i * STAIR_GOING] })),
    [],
  )
  const risers = useMemo<Place[]>(
    () =>
      Array.from({ length: STAIR_COUNT }, (_, i) => ({
        p: [0, 0.14 + i * STAIR_RISE, STAIR_Z0 + i * STAIR_GOING - 0.17],
      })),
    [],
  )
  /** Rail covers the lower nine treads, then stops short of the trapdoor. */
  const railLength = STAIR_SLOPE * 9
  const railY = 1.17 + STAIR_RISE * 4.5
  const railZ = STAIR_Z0 + STAIR_GOING * 4.5
  const posts = useMemo<Place[]>(
    () => [
      { p: [-0.78, 0.5, STAIR_Z0 - 0.25], s: [1, 1, 1] },
      ...[1, 4, 7].map((k) => ({
        p: [-0.78, 0.3 + k * STAIR_RISE + 0.435, STAIR_Z0 + k * STAIR_GOING] as [number, number, number],
        s: [1, 0.87, 1] as [number, number, number],
      })),
    ],
    [],
  )
  const stringers = useMemo<Place[]>(
    () => [
      { p: [-0.76, 1.84, STAIR_Z0 + (STAIR_GOING * 13) / 2], r: [-STAIR_PITCH, 0, 0] },
      { p: [0.76, 1.84, STAIR_Z0 + (STAIR_GOING * 13) / 2], r: [-STAIR_PITCH, 0, 0] },
    ],
    [],
  )

  return (
    <group position={[STAIR_X, 0, 0]}>
      <Cluster items={treads} cast receive>
        <boxGeometry args={[1.42, 0.06, 0.36]} />
        <WoodMaterial color="#8d7550" />
      </Cluster>
      <Cluster items={risers} cast>
        <boxGeometry args={[1.36, 0.24, 0.03]} />
        <WoodMaterial color="#6f5c3b" />
      </Cluster>
      <Cluster items={stringers} cast receive>
        <boxGeometry args={[0.09, 0.38, STAIR_SLOPE * 13 + 0.6]} />
        <WoodMaterial color="#7a663f" />
      </Cluster>

      <mesh position={[-0.78, railY, railZ]} rotation={[Math.PI / 2 - STAIR_PITCH, 0, 0]} castShadow>
        <cylinderGeometry args={[0.032, 0.032, railLength, 8]} />
        <WoodMaterial color="#a58a5c" />
      </mesh>
      <Cluster items={posts} cast>
        <boxGeometry args={[0.055, 1, 0.055]} />
        <WoodMaterial color="#7a663f" />
      </Cluster>

      {/* Trapdoor leaf, propped back against the yard wall */}
      <mesh position={[0, SHAFT_TOP + 0.42, HOLE.z1 + 0.14]} rotation={[0.3, 0, 0]} castShadow>
        <boxGeometry args={[2.2, 0.08, 1.4]} />
        <WoodMaterial color="#6f5c3b" />
      </mesh>
      {/* The opening onto an overcast yard */}
      <mesh
        position={[(HOLE.x0 + HOLE.x1) / 2 - STAIR_X, SHAFT_TOP, (HOLE.z0 + HOLE.z1) / 2]}
        rotation={[Math.PI / 2, 0, 0]}
        raycast={() => null}
      >
        <planeGeometry args={[HOLE.x1 - HOLE.x0, HOLE.z1 - HOLE.z0]} />
        <meshStandardMaterial color="#b9c9e6" emissive="#8ba4cf" emissiveIntensity={1.15} />
      </mesh>

      <primitive object={target} position={[-0.9, 0.2, -1.4]} />
      <spotLight
        position={[0, SHAFT_TOP - 0.12, (HOLE.z0 + HOLE.z1) / 2]}
        target={target}
        color="#8ea9d9"
        intensity={44}
        angle={0.56}
        penumbra={0.88}
        distance={15}
        decay={1.45}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0016}
        shadow-normalBias={0.02}
      />
      <group position={[-0.35, SHAFT_TOP - 0.5, 2.7]} rotation={[0.44, 0, 0.16]}>
        <LightShaft position={[0, -1.9, 0]} radius={1.35} height={4} color="#8ea9d9" opacity={0.05} />
      </group>
    </group>
  )
}

/* -------------------------------------------------------------- east wall */

/** Shelves of ink, spirit and gum on the east wall. */
function BottleShelf() {
  return (
    <group>
      <Cluster items={SHELF_Y.map((y) => ({ p: [7.98, y, -1.5] }))} cast receive>
        <boxGeometry args={[0.36, 0.05, 3.2]} />
        <WoodMaterial color="#8a7452" />
      </Cluster>
      <Cluster
        items={SHELF_Y.flatMap((y) => [
          { p: [8.1, y - 0.14, -2.8] },
          { p: [8.1, y - 0.14, -0.2] },
        ])}
        cast
      >
        <boxGeometry args={[0.1, 0.28, 0.06]} />
        <WoodMaterial color="#6f5c3b" />
      </Cluster>
      <Cluster items={BOTTLES} cast>
        <cylinderGeometry args={[0.05, 0.055, 0.26, 10]} />
        <meshStandardMaterial color="#ffffff" roughness={0.16} metalness={0} transparent opacity={0.84} />
      </Cluster>
      <Cluster items={BOTTLE_LABELS}>
        <planeGeometry args={[0.07, 0.09]} />
        <NewsprintMaterial color="#bcb195" double />
      </Cluster>
      <Cluster items={[{ p: [7.9, 2.37, -0.6] }, { p: [7.9, 2.37, -0.31], r: [0, 0.5, 0] }]} cast>
        <cylinderGeometry args={[0.08, 0.08, 0.17, 10]} />
        <IronMaterial color="#787168" roughness={0.85} />
      </Cluster>
    </group>
  )
}

/** Crates, reams, sacks and barrels filling out the corners. */
function Stores() {
  return (
    <group>
      <Cluster items={CRATES} cast receive>
        <boxGeometry args={[0.66, 0.62, 0.66]} />
        <WoodMaterial color="#9a8156" />
      </Cluster>
      <Cluster items={CRATE_LIDS} cast>
        <boxGeometry args={[0.7, 0.04, 0.7]} />
        <WoodMaterial color="#8a7452" />
      </Cluster>
      <Cluster items={REAMS} cast receive>
        <boxGeometry args={[0.52, 0.1, 0.38]} />
        <NewsprintMaterial color="#aa9f84" />
      </Cluster>
      <Cluster items={SACKS} cast receive>
        <sphereGeometry args={[0.36, 12, 8]} />
        <ClothMaterial color="#7a6f57" />
      </Cluster>
      <Cluster items={BARRELS} cast receive>
        <cylinderGeometry args={[0.34, 0.32, 0.84, 14]} />
        <WoodMaterial color="#8a7452" />
      </Cluster>
      <Cluster items={BARREL_HOOPS} cast>
        <torusGeometry args={[0.335, 0.018, 5, 16]} />
        <IronMaterial color="#6f6960" roughness={0.85} />
      </Cluster>
    </group>
  )
}

const DRAIN_BARS: Place[] = Array.from({ length: 4 }, (_, i) => ({ p: [-7.1, 0.008, 1.02 + i * 0.09] }))

const FLOOR_RAGS: Place[] = [
  { p: [-0.4, 0.004, 1.9], r: [-Math.PI / 2, 0, 0.5] },
  { p: [0.15, 0.004, 2.25], r: [-Math.PI / 2, 0, 2.1], s: [0.8, 0.8, 1] },
  { p: [-2.9, 0.004, -1.4], r: [-Math.PI / 2, 0, 1.1], s: [0.9, 0.9, 1] },
]

/** Aprons, brooms, basin, oil cans, buckets, rope and rags along the walls. */
function WallGear() {
  return (
    <group>
      <Cluster items={APRON_Z.map((z) => ({ p: [-W + 0.06, 1.98, z] as [number, number, number] }))} cast>
        <boxGeometry args={[0.08, 0.05, 0.05]} />
        <WoodMaterial color="#7a663f" />
      </Cluster>
      <Cluster
        items={APRON_Z.map((z, i) => ({
          p: [-W + 0.04, 1.6, z] as [number, number, number],
          r: [0, Math.PI / 2, (i - 1) * 0.05] as [number, number, number],
        }))}
        cast
      >
        <planeGeometry args={[0.44, 0.74]} />
        <ClothMaterial color="#5f5646" double />
      </Cluster>

      {/* Brooms stood in the clear stretch of wall between slate and aprons */}
      <Cluster
        items={[
          { p: [-8.02, 0.78, -1.95], r: [0.1, 0, 0.16] },
          { p: [-7.86, 0.78, -1.78], r: [0.08, 0, -0.11] },
        ]}
        cast
      >
        <cylinderGeometry args={[0.021, 0.021, 1.56, 7]} />
        <WoodMaterial color="#a58a5c" />
      </Cluster>
      <Cluster
        items={[
          { p: [-7.88, 0.11, -2.02], r: [0.1, 0, 0.16] },
          { p: [-7.84, 0.11, -1.85], r: [0.08, 0, -0.11] },
        ]}
        cast
      >
        <boxGeometry args={[0.18, 0.22, 0.1]} />
        <ClothMaterial color="#8a7a4e" />
      </Cluster>

      {/* Wash basin on a stand, with a jug and a hanging towel */}
      <group position={[-7.7, 0, 1.2]} rotation={[0, Math.PI / 2, 0]}>
        <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.78, 0.06, 0.54]} />
          <WoodMaterial color="#8a7452" />
        </mesh>
        <Cluster
          items={[
            { p: [-0.33, 0.22, -0.21] },
            { p: [0.33, 0.22, -0.21] },
            { p: [-0.33, 0.22, 0.21] },
            { p: [0.33, 0.22, 0.21] },
          ]}
          cast
        >
          <boxGeometry args={[0.06, 0.44, 0.06]} />
          <WoodMaterial color="#7a663f" />
        </Cluster>
        <mesh position={[0, 0.53, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.25, 0.19, 0.13, 18]} />
          <IronMaterial color="#a29a8e" metalness={0.75} roughness={0.55} />
        </mesh>
        <mesh position={[0.29, 0.6, 0.02]} castShadow>
          <cylinderGeometry args={[0.08, 0.1, 0.27, 12]} />
          <IronMaterial color="#968e83" metalness={0.7} roughness={0.6} />
        </mesh>
        <mesh position={[-0.12, 0.555, 0.12]} rotation={[-Math.PI / 2, 0, 0.4]}>
          <planeGeometry args={[0.22, 0.26]} />
          <ClothMaterial color="#6b6252" double />
        </mesh>
      </group>

      {/* Floor drain under the basin */}
      <mesh position={[-7.1, 0.003, 1.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[0.17, 14]} />
        <meshStandardMaterial color="#0d0b09" roughness={0.95} />
      </mesh>
      <Cluster items={DRAIN_BARS}>
        <boxGeometry args={[0.3, 0.012, 0.03]} />
        <IronMaterial color="#6a655d" roughness={0.9} />
      </Cluster>

      {/* Oil cans, buckets, rope, rags */}
      <Cluster items={[{ p: [-6.2, 0.12, 0.3] }, { p: [-5.95, 0.12, -0.05], r: [0, 0.7, 0] }]} cast receive>
        <cylinderGeometry args={[0.09, 0.11, 0.24, 10]} />
        <IronMaterial color="#7f776c" roughness={0.75} />
      </Cluster>
      <Cluster items={[{ p: [-6.2, 0.28, 0.3], r: [0, 0, -0.5] }]} cast>
        <coneGeometry args={[0.02, 0.22, 7]} />
        <IronMaterial color="#8a8175" roughness={0.6} />
      </Cluster>
      <Cluster items={[{ p: [5.4, 0.16, 5.8] }, { p: [4.7, 0.16, 5.7], r: [0, 0.5, 0] }]} cast receive>
        <cylinderGeometry args={[0.19, 0.15, 0.33, 12]} />
        <IronMaterial color="#8a8278" roughness={0.7} />
      </Cluster>
      <group position={[W - 0.16, 2.1, 3.3]} rotation={[0, Math.PI / 2, 0]}>
        <Cluster items={[{ p: [0, 0, 0] }, { p: [0.04, 0, 0.03] }, { p: [0.08, 0, -0.02] }]} cast>
          <torusGeometry args={[0.19, 0.022, 5, 14]} />
          <meshStandardMaterial color="#7d6f4d" roughness={1} />
        </Cluster>
      </group>
      <mesh position={[W - 0.08, 2.1, 3.3]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.022, 0.022, 0.18, 6]} />
        <WoodMaterial color="#7a663f" />
      </mesh>
      <Cluster items={FLOOR_RAGS}>
        <planeGeometry args={[0.3, 0.24]} />
        <ClothMaterial color="#524a3d" double />
      </Cluster>
    </group>
  )
}

/** Slate hung by the jobbing press, the night's run chalked up on it. */
function SlateBoard() {
  return (
    <group position={[-W + 0.05, 1.62, -0.6]} rotation={[0, Math.PI / 2, 0]}>
      <mesh castShadow>
        <boxGeometry args={[1.22, 0.82, 0.05]} />
        <WoodMaterial color="#7a663f" />
      </mesh>
      <mesh position={[0, 0, 0.028]}>
        <planeGeometry args={[1.1, 0.7]} />
        <meshStandardMaterial color="#14171a" roughness={0.86} />
      </mesh>
      <group position={[0, 0.02, 0.033]}>
        <Cluster items={SLATE_CHALK}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color="#b8b3a4" roughness={1} />
        </Cluster>
      </group>
      <mesh position={[0.44, -0.36, 0.06]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.011, 0.011, 0.07, 6]} />
        <meshStandardMaterial color="#c9c4b4" roughness={1} />
      </mesh>
    </group>
  )
}

/** Works clock over the type cases, running slow. */
function WallClock() {
  const hand = useRef<THREE.Group>(null)
  const paper = useSurface('paper', 1)
  useFrame((state) => {
    if (hand.current) hand.current.rotation.z = -state.clock.elapsedTime * 0.09
  })
  return (
    <group position={[-0.2, 3.02, -D + 0.06]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.23, 0.23, 0.08, 20]} />
        <WoodMaterial color="#6f5c3b" />
      </mesh>
      <mesh position={[0, 0, 0.045]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.195, 0.195, 0.01, 20]} />
        <meshStandardMaterial map={paper.map} color="#b3a88c" roughness={1} />
      </mesh>
      <group position={[0, 0, 0.065]} rotation={[0, 0, 2.1]}>
        <mesh>
          <boxGeometry args={[0.013, 0.11, 0.006]} />
          <meshStandardMaterial color="#1c1712" roughness={1} />
        </mesh>
      </group>
      <group ref={hand} position={[0, 0, 0.075]}>
        <mesh>
          <boxGeometry args={[0.009, 0.15, 0.005]} />
          <meshStandardMaterial color="#231c14" roughness={1} />
        </mesh>
      </group>
    </group>
  )
}

function Etching({
  text,
  position,
  size = 0.06,
  color = '#241c14',
}: {
  text: string
  position: [number, number, number]
  size?: number
  color?: string
}) {
  const items = useMemo(() => digitStrokes(text, size), [text, size])
  return (
    <group position={position}>
      <Cluster items={items}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={color} roughness={1} />
      </Cluster>
    </group>
  )
}
