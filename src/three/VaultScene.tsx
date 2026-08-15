import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type { ReactNode } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Hotspot } from './Hotspot'
import { DustMotes, LightShaft, TRICOLOR, useSurface } from './props'
import type { SurfaceId } from './textures'
import { box, setColliders, type AABB } from './collision'

type Props = {
  onSelect: (id: 'quit' | 'voices' | 'locked') => void
  unlocked: boolean
  opened: string[]
  focus?: string | null
}

/** One instanced placement inside a Cluster. */
type Place = {
  p: [number, number, number]
  r?: [number, number, number]
  s?: [number, number, number] | number
  c?: string
}

/** A records hall 11.2m wide and 17.8m deep, running away from the door. */
const HW = 5.6
const Z_NEAR = 6.4
const Z_FAR = -11.4
const CEIL = 4.6
const MID = (Z_NEAR + Z_FAR) / 2
const LEN = Z_NEAR - Z_FAR

function rnd(i: number, k = 0) {
  const x = Math.sin(i * 91.7 + k * 271.3 + 0.7) * 43758.5453
  return x - Math.floor(x)
}

const WALLS: { p: [number, number, number]; r: [number, number, number]; s: [number, number] }[] = [
  { p: [-HW, CEIL / 2, MID], r: [0, Math.PI / 2, 0], s: [LEN, CEIL] },
  { p: [HW, CEIL / 2, MID], r: [0, -Math.PI / 2, 0], s: [LEN, CEIL] },
  { p: [0, CEIL / 2, Z_FAR], r: [0, 0, 0], s: [HW * 2, CEIL] },
  { p: [0, CEIL / 2, Z_NEAR], r: [0, Math.PI, 0], s: [HW * 2, CEIL] },
]

const BEAMS: Place[] = Array.from({ length: 13 }, (_, i) => ({ p: [0, 4.44, 5.6 - i * 1.38] }))

const TRIM: Place[] = [
  { p: [-HW + 0.06, 0.11, MID], s: [0.12, 0.22, LEN] },
  { p: [HW - 0.06, 0.11, MID], s: [0.12, 0.22, LEN] },
  { p: [0, 0.11, Z_FAR + 0.06], s: [HW * 2, 0.22, 0.12] },
  { p: [0, 0.11, Z_NEAR - 0.06], s: [HW * 2, 0.22, 0.12] },
  { p: [-HW + 0.09, 4.14, MID], s: [0.18, 0.16, LEN] },
  { p: [HW - 0.09, 4.14, MID], s: [0.18, 0.16, LEN] },
]

/* --------------------------------------------------------- wall cabinets */

/** Centre of the cabinet run: far enough in that the backs clear the skirting. */
const CAB_X = 5.16
/** Both runs break for an alcove: the west for the flag, the east for the maps. */
const CAB_Z = Array.from({ length: 10 }, (_, i) => 5.2 - i * 1.66)
const WEST_Z = CAB_Z.filter((_, i) => i !== 2 && i !== 3)
const EAST_Z = CAB_Z.filter((_, i) => i !== 6)
const CARCASSES: Place[] = [
  ...EAST_Z.map((z) => ({ p: [CAB_X, 1.45, z] as [number, number, number] })),
  ...WEST_Z.map((z) => ({ p: [-CAB_X, 1.45, z] as [number, number, number] })),
]
const PLINTHS: Place[] = CARCASSES.map((c) => ({ p: [c.p[0] - Math.sign(c.p[0]) * 0.02, 0.09, c.p[2]] }))

const ROW_Y = [0.42, 0.87, 1.32, 1.77, 2.22, 2.67]
const COL_Z = [-0.53, 0, 0.53]

function bank(zs: number[], x: number, dx: number, dy: number, rot?: [number, number, number]): Place[] {
  const out: Place[] = []
  for (const z of zs) {
    for (const y of ROW_Y) {
      for (const c of COL_Z) out.push({ p: [x + dx, y + dy, z + c], r: rot })
    }
  }
  return out
}

const DRAWERS: Place[] = [...bank(EAST_Z, CAB_X, -0.35, 0), ...bank(WEST_Z, -CAB_X, 0.35, 0)]
const HANDLES: Place[] = [...bank(EAST_Z, CAB_X, -0.39, -0.09), ...bank(WEST_Z, -CAB_X, 0.39, -0.09)]
const LABELS: Place[] = [
  ...bank(EAST_Z, CAB_X, -0.385, 0.1, [0, -Math.PI / 2, 0]),
  ...bank(WEST_Z, -CAB_X, 0.385, 0.1, [0, Math.PI / 2, 0]),
]

/* Two tiers of bound volumes above each cabinet run; y is the working surface. */
const SHELF_TIERS = [2.96, 3.63]
const SHELF_X = 5.25
const SHELF_BOARDS: Place[] = SHELF_TIERS.flatMap((y) => {
  const board: [number, number, number] = [0.68, 0.06, LEN - 1]
  /** Wall cleat carrying the board where the cabinets break for an alcove. */
  const cleat: [number, number, number] = [0.08, 0.1, LEN - 1]
  return [
    { p: [SHELF_X, y - 0.03, MID] as [number, number, number], s: board },
    { p: [-SHELF_X, y - 0.03, MID] as [number, number, number], s: board },
    { p: [5.55, y - 0.11, MID] as [number, number, number], s: cleat },
    { p: [-5.55, y - 0.11, MID] as [number, number, number], s: cleat },
  ]
})
/** Uprights carrying the upper board, set back behind the spines. */
const SHELF_ENDS: Place[] = [5.86, 1.68, -2.5, -6.68, -10.86].flatMap((z) => [
  { p: [5.5, 3.265, z] as [number, number, number] },
  { p: [-5.5, 3.265, z] as [number, number, number] },
])
const BOOK_TINTS = ['#3d1f16', '#26301c', '#2a2338', '#4a3318', '#1d2a33', '#3d2e1e']

/** Packed spine by spine down the run, with the odd gap where one was pulled. */
function shelveBooks(): Place[] {
  const out: Place[] = []
  let n = 0
  for (const x of [SHELF_X - 0.05, -SHELF_X + 0.05]) {
    for (const tier of SHELF_TIERS) {
      let z = 5.72
      while (z > -10.6) {
        const thick = 0.05 + rnd(n, 4) * 0.08
        const sy = 0.78 + rnd(n, 2) * 0.4
        z -= thick / 2
        out.push({
          p: [x, tier + 0.005 + 0.17 * sy, z],
          r: [0, 0, (rnd(n, 3) - 0.5) * 0.05],
          s: [1, sy, thick / 0.055],
          c: BOOK_TINTS[n % 6],
        })
        z -= thick / 2 + (rnd(n, 7) < 0.1 ? 0.19 : 0.005)
        n++
      }
    }
  }
  return out
}
const SHELF_BOOKS: Place[] = shelveBooks()

/** Files tied in string bundles, stacked on the floor against the cabinets. */
const BUNDLE_AT: [number, number, number][] = [
  [-4.55, 0.11, 2.02],
  [-4.57, 0.33, 2.06],
  [4.55, 0.11, -6.9],
  [4.53, 0.33, -6.86],
  [-4.55, 0.11, -6.4],
  [4.57, 0.11, 4.9],
]
const BUNDLES: Place[] = BUNDLE_AT.map((p, i) => ({ p, r: [0, 0, (rnd(i, 9) - 0.5) * 0.06] }))
const BUNDLE_TIES: Place[] = BUNDLE_AT.flatMap((p) => [
  { p: [p[0], p[1], p[2] - 0.1] as [number, number, number] },
  { p: [p[0], p[1], p[2] + 0.1] as [number, number, number] },
])

/* --------------------------------------------------------------- clutter */

const FILE_TINTS = ['#4c412e', '#40382a', '#544733']
const BOX_AT: Place[] = [
  { p: [-4.44, 0.19, 4.7], r: [0, 0.12, 0] },
  { p: [-4.44, 0.57, 4.66], r: [0, -0.16, 0] },
  { p: [-4.42, 0.95, 4.72], r: [0, 0.3, 0] },
  { p: [-4.3, 0.19, 3.95], r: [0, -0.4, 0] },
  { p: [4.34, 0.19, -9.3], r: [0, 0.2, 0] },
  { p: [4.36, 0.57, -9.26], r: [0, -0.1, 0] },
  { p: [3.6, 0.19, 5.1], r: [0, 0.6, 0] },
  { p: [3.62, 0.57, 5.06], r: [0, -0.24, 0] },
  { p: [-1.55, 0.19, -1.75], r: [0, 0.44, 0] },
  { p: [-1.5, 0.57, -1.72], r: [0, 0.1, 0] },
]
const BOXES: Place[] = BOX_AT.map((b, i) => ({ ...b, c: FILE_TINTS[i % 3] }))
const BOX_LABELS: Place[] = BOX_AT.map((b) => {
  const ry = b.r?.[1] ?? 0
  return {
    p: [b.p[0] + Math.sin(ry) * 0.176, b.p[1] + 0.04, b.p[2] + Math.cos(ry) * 0.176] as [number, number, number],
    r: [0, ry, 0] as [number, number, number],
  }
})

/** Treads tracked onto the lean of the stiles so nothing floats off the rails. */
const LADDER_LEAN = 0.1
const LADDER_RUNGS: Place[] = Array.from({ length: 8 }, (_, i) => {
  const y = 0.28 + i * 0.32
  return { p: [0, y, -0.023 + (y + 0.003) * Math.tan(LADDER_LEAN)] as [number, number, number] }
})

const CHAIR_AT: { p: [number, number, number]; r: number }[] = [
  { p: [0.75, 0, 0.72], r: 0.2 },
  { p: [-0.8, 0, 0.64], r: -0.35 },
  { p: [-2.5, 0, -7.2], r: 1.4 },
  { p: [2.5, 0, -8.0], r: -1.5 },
  { p: [2.6, 0, 3.4], r: -1.2 },
]
const CHAIR_SEATS: Place[] = CHAIR_AT.map((c) => ({ p: [c.p[0], 0.46, c.p[2]], r: [0, c.r, 0] }))
const CHAIR_BACKS: Place[] = CHAIR_AT.map((c) => ({
  p: [c.p[0] - Math.sin(c.r) * 0.22, 0.76, c.p[2] - Math.cos(c.r) * 0.22],
  r: [0, c.r, 0],
}))
const CHAIR_LEGS: Place[] = CHAIR_AT.flatMap((c) =>
  [
    [-0.19, -0.19],
    [0.19, -0.19],
    [-0.19, 0.19],
    [0.19, 0.19],
  ].map(([ox, oz]) => ({
    p: [
      c.p[0] + ox * Math.cos(c.r) + oz * Math.sin(c.r),
      0.23,
      c.p[2] - ox * Math.sin(c.r) + oz * Math.cos(c.r),
    ] as [number, number, number],
  })),
)

/** Frames on the far wall and in the east alcove. `n` is the glass offset. */
const FRAMES: { p: [number, number, number]; r: [number, number, number]; s: [number, number]; n: [number, number, number] }[] = [
  { p: [-1.4, 1.45, -11.32], r: [0, 0, 0], s: [0.62, 0.8], n: [0, 0, 0.022] },
  { p: [1.4, 1.45, -11.32], r: [0, 0, 0], s: [0.62, 0.8], n: [0, 0, 0.022] },
  { p: [-2.1, 2.36, -11.32], r: [0, 0, 0], s: [0.5, 0.62], n: [0, 0, 0.022] },
  { p: [2.1, 2.36, -11.32], r: [0, 0, 0], s: [0.5, 0.62], n: [0, 0, 0.022] },
  { p: [5.54, 2.15, -4.3], r: [0, -Math.PI / 2, 0], s: [0.54, 0.68], n: [-0.022, 0, 0] },
  { p: [5.54, 2.15, -5.3], r: [0, -Math.PI / 2, 0], s: [0.46, 0.58], n: [-0.022, 0, 0] },
]
const FRAME_BODIES: Place[] = FRAMES.map((f) => ({ p: f.p, r: f.r, s: [f.s[0], f.s[1], 0.035] }))
const FRAME_MATS: Place[] = FRAMES.map((f) => ({
  p: [f.p[0] + f.n[0], f.p[1] + f.n[1], f.p[2] + f.n[2]],
  r: f.r,
  s: [f.s[0] - 0.09, f.s[1] - 0.09, 1],
}))

const BARS: Place[] = [
  ...Array.from({ length: 5 }, (_, i) => ({
    p: [-0.88 + i * 0.44, 0, 0.05] as [number, number, number],
    s: [1, 1.32, 1] as [number, number, number],
  })),
  { p: [0, 0.34, 0.05], r: [0, 0, Math.PI / 2], s: [1, 2.24, 1] },
  { p: [0, -0.34, 0.05], r: [0, 0, Math.PI / 2], s: [1, 2.24, 1] },
]

const ROLLED_MAPS: Place[] = Array.from({ length: 11 }, (_, i) => ({
  p: [(rnd(i) - 0.5) * 0.34, 0.5, (rnd(i, 2) - 0.5) * 0.34],
  r: [(rnd(i, 3) - 0.5) * 0.26, rnd(i, 4) * 3, (rnd(i, 5) - 0.5) * 0.26],
  s: [1, 0.8 + rnd(i, 6) * 0.4, 1],
}))

/* ------------------------------------------------------------ pigeonholes */

const PIGEON_X = [-3.5, 3.5]
const PIGEON_COLS = 6
const PIGEON_ROWS = 5
const PIGEON_W = 2.3
const PIGEON_H = 1.9
const PIGEON_Z = -10.95

const PIGEON_SHELVES: Place[] = PIGEON_X.flatMap((x) =>
  Array.from({ length: PIGEON_ROWS + 1 }, (_, r) => ({
    p: [x, 0.18 + (r * PIGEON_H) / PIGEON_ROWS, PIGEON_Z] as [number, number, number],
  })),
)
const PIGEON_DIVIDERS: Place[] = PIGEON_X.flatMap((x) =>
  Array.from({ length: PIGEON_COLS + 1 }, (_, c) => ({
    p: [x - PIGEON_W / 2 + (c * PIGEON_W) / PIGEON_COLS, 0.18 + PIGEON_H / 2, PIGEON_Z] as [number, number, number],
  })),
)
/** A little over half the holes still hold a folded return. */
const PIGEON_FILL: Place[] = PIGEON_X.flatMap((x, u) =>
  Array.from({ length: PIGEON_COLS * PIGEON_ROWS }, (_, i) => i)
    .filter((i) => rnd(i + u * 41, 5) >= 0.42)
    .map((i) => ({
      p: [
        x - PIGEON_W / 2 + (((i % PIGEON_COLS) + 0.5) * PIGEON_W) / PIGEON_COLS,
        0.295 + (Math.floor(i / PIGEON_COLS) * PIGEON_H) / PIGEON_ROWS,
        PIGEON_Z + 0.04,
      ] as [number, number, number],
      r: [0, 0, (rnd(i + u * 41, 7) - 0.5) * 0.2] as [number, number, number],
      s: [0.7 + rnd(i + u * 41, 11) * 0.3, 1, 1] as [number, number, number],
    })),
)

/* -------------------------------------------------------------- colliders */

const COLLIDERS: AABB[] = [
  /* shell */
  box(0, Z_FAR - 0.5, HW * 2 + 2, 1),
  box(0, Z_NEAR + 0.5, HW * 2 + 2, 1),
  box(-HW - 0.5, MID, 1, LEN + 2),
  box(HW + 0.5, MID, 1, LEN + 2),
  /* cabinet runs */
  box(CAB_X + 0.03, MID, 0.82, LEN),
  box(-CAB_X - 0.03, MID, 0.82, LEN),
  /* catalogue islands and reading tables */
  box(0, -4.8, 5.45, 1.62),
  box(0, -8.4, 3.65, 1.42),
  box(0, -0.4, 2.7, 1.4),
  box(-3.4, -7.2, 1.4, 2.7),
  box(3.4, -8.0, 1.4, 2.7),
  box(3.5, 3.4, 1.4, 2.7),
  /* chairs, pushed back from the tables */
  ...CHAIR_AT.map((c) => box(c.p[0], c.p[2], 0.52, 0.52)),
  /* fixed furniture */
  box(5.05, -4.76, 0.9, 1.7),
  box(4.5, 1.4, 0.68, 0.68),
  box(-5.0, 1.05, 0.76, 1.3),
  box(4.58, -2.2, 0.6, 0.78),
  box(-2.2, 2.2, 1.3, 1.05),
  box(-2.9, -3.4, 0.65, 0.6),
  box(-3.5, PIGEON_Z, 2.5, 0.7),
  box(3.5, PIGEON_Z, 2.5, 0.7),
  /* stacked boxes, bundles and the shrouded pile */
  box(-4.3, -9.5, 1.3, 1.4),
  box(-4.4, 4.35, 0.9, 1.6),
  box(4.35, -9.28, 0.6, 0.6),
  box(3.61, 5.08, 0.6, 0.6),
  box(-1.52, -1.73, 0.7, 0.7),
  box(-4.55, 2.04, 0.55, 0.5),
  box(-4.55, -6.4, 0.5, 0.4),
  box(4.54, -6.88, 0.55, 0.5),
  box(4.57, 4.9, 0.5, 0.4),
]

export function VaultScene({ onSelect, unlocked, opened, focus = null }: Props) {
  useOnlyMotivatedLight(0.05, 0.09, 0.12)

  useEffect(() => {
    setColliders(COLLIDERS)
    return () => setColliders([])
  }, [])

  return (
    <group>
      <fogExp2 attach="fog" args={['#0b0906', 0.045]} />
      <color attach="background" args={['#080706']} />

      <Hall />
      <WallCabinets />

      {/* The catalogue island the player works at, and its echo down the hall */}
      <CardBank position={[0, 0, -4.8]} width={5.2} depth={1.3} height={2.9} cols={8} rows={6} ajar />
      <CardBank position={[0, 0, -8.4]} width={3.4} depth={1.1} height={2.2} cols={5} rows={4} />

      <ReadingTable position={[0, 0, -0.4]} rotation={0} lamp="key" />
      <ReadingTable position={[-3.4, 0, -7.2]} rotation={Math.PI / 2} lamp="fill" />
      <ReadingTable position={[3.4, 0, -8.0]} rotation={Math.PI / 2} lamp="fill" />
      <ReadingTable position={[3.5, 0, 3.4]} rotation={Math.PI / 2} lamp="none" />

      <Cluster items={CHAIR_SEATS} cast receive>
        <boxGeometry args={[0.42, 0.05, 0.42]} />
        <WoodMaterial color="#7f6a45" />
      </Cluster>
      <Cluster items={CHAIR_BACKS} cast>
        <boxGeometry args={[0.42, 0.5, 0.05]} />
        <WoodMaterial color="#7f6a45" />
      </Cluster>
      <Cluster items={CHAIR_LEGS} cast>
        <boxGeometry args={[0.05, 0.46, 0.05]} />
        <WoodMaterial color="#6b5936" />
      </Cluster>

      <RollingLadder />
      <MapChest />
      <MapBin />
      <Pigeonholes />
      <Trolley />
      <StepStool />
      <ShroudedStack />
      <FramedDocs />
      <FlagOnWall />
      <FlagCase />
      <VaultClock />
      <BarredWindow />

      <Cluster items={BOXES} cast receive>
        <boxGeometry args={[0.46, 0.38, 0.34]} />
        <PaperMaterial color="#ffffff" />
      </Cluster>
      <Cluster items={BOX_LABELS}>
        <planeGeometry args={[0.22, 0.1]} />
        <PaperMaterial color="#b8ad90" />
      </Cluster>

      <Pendant position={[0, CEIL, -3]} />

      <DustMotes count={230} radius={7} color="#e0c795" />

      <Hotspot
        position={[-1.6, 1.95, -3.9]}
        label="Quit India, 1942"
        hint="Read"
        done={opened.includes('quit')}
        focus={focus === 'quit'}
        onSelect={() => onSelect('quit')}
      />
      <Hotspot
        position={[1.6, 1.95, -3.9]}
        label="Voices of 1942"
        hint="Read"
        done={opened.includes('voices')}
        focus={focus === 'voices'}
        onSelect={() => onSelect('voices')}
      />
      <Hotspot
        position={[0, 0.9, -3.9]}
        label={unlocked ? 'Open drawer' : 'Sealed drawer'}
        hint={unlocked ? 'Open' : 'Try'}
        color={unlocked ? '#f0c46a' : '#8fa2c0'}
        done={!unlocked}
        focus={focus === 'locked'}
        onSelect={() => onSelect('locked')}
      />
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
 * flattens this hall into grey card. While the scene is mounted that fill is
 * clamped to a trace and restored on the way out, so the only things lighting
 * the room are the reading lamps, the pendant and the high window.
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
 * useSurface hands back shared, cached maps tiled square, which smears boards
 * and plaster over a long hall. Cloning lets a surface carry its own u/v
 * density without mutating the copy every other room is using.
 */
function useTiled(id: SurfaceId, rx: number, ry: number) {
  const base = useSurface(id, 1)
  return useMemo(() => {
    const clone = (t: THREE.Texture) => {
      const c = t.clone()
      c.repeat.set(rx, ry)
      c.needsUpdate = true
      return c
    }
    return { map: clone(base.map), normalMap: clone(base.normalMap), roughnessMap: clone(base.roughnessMap) }
  }, [base, rx, ry])
}

function WoodMaterial({ color = '#8b7550', roughness = 1 }: { color?: string; roughness?: number }) {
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

function PaperMaterial({ color = '#b8ad90', double = false }: { color?: string; double?: boolean }) {
  const s = useSurface('paper', 1)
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
      roughness={0.98}
      side={double ? THREE.DoubleSide : THREE.FrontSide}
    />
  )
}

/** Aged brass: the albedo map is left off so the base colour reads as F0. */
function BrassMaterial({ color = TRICOLOR.brass, roughness = 0.4 }: { color?: string; roughness?: number }) {
  const s = useSurface('metal', 3)
  return <meshStandardMaterial normalMap={s.normalMap} color={color} metalness={0.95} roughness={roughness} />
}

function IronMaterial({ color = '#7c766c', roughness = 0.7 }: { color?: string; roughness?: number }) {
  const s = useSurface('metal', 3)
  return (
    <meshStandardMaterial
      normalMap={s.normalMap}
      roughnessMap={s.roughnessMap}
      color={color}
      metalness={0.9}
      roughness={roughness}
    />
  )
}

/* ------------------------------------------------------------------- hall */

/** Board floor, distempered plaster, coffered ceiling, skirting and cornice. */
function Hall() {
  const boards = useTiled('wood', 11, 7)
  const plasterLong = useTiled('plaster', 8, 2.1)
  const plasterEnd = useTiled('plaster', 5, 2.1)

  return (
    <group>
      <mesh position={[0, 0, MID]} rotation={[-Math.PI / 2, 0, Math.PI / 2]} receiveShadow>
        <planeGeometry args={[LEN, HW * 2]} />
        <meshStandardMaterial
          map={boards.map}
          normalMap={boards.normalMap}
          normalScale={new THREE.Vector2(1.2, 1.2)}
          roughnessMap={boards.roughnessMap}
          color="#7c6748"
        />
      </mesh>

      {WALLS.map((w, i) => {
        const s = i < 2 ? plasterLong : plasterEnd
        return (
          <mesh key={i} position={w.p} rotation={w.r} receiveShadow>
            <planeGeometry args={w.s} />
            <meshStandardMaterial
              map={s.map}
              normalMap={s.normalMap}
              normalScale={new THREE.Vector2(1.3, 1.3)}
              roughnessMap={s.roughnessMap}
              color="#6a6154"
            />
          </mesh>
        )
      })}

      <mesh position={[0, CEIL, MID]} rotation={[Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[HW * 2, LEN]} />
        <meshStandardMaterial color="#171310" roughness={1} />
      </mesh>

      <Cluster items={BEAMS} cast receive>
        <boxGeometry args={[HW * 2, 0.26, 0.2]} />
        <WoodMaterial color="#6b5936" />
      </Cluster>
      <Cluster items={TRIM} cast receive>
        <boxGeometry args={[1, 1, 1]} />
        <WoodMaterial color="#7a663f" />
      </Cluster>

      {/* Hidden gem: a mouse hole in the alcove skirting, and what it dragged out */}
      <mesh position={[-5.477, 0.1, 2.5]} rotation={[0, Math.PI / 2, 0]}>
        <circleGeometry args={[0.075, 12, 0, Math.PI]} />
        <meshStandardMaterial color="#080605" roughness={1} />
      </mesh>
      <mesh position={[-5.31, 0.006, 2.4]} rotation={[-Math.PI / 2, 0, 0.7]}>
        <planeGeometry args={[0.09, 0.13]} />
        <PaperMaterial color="#b0a488" double />
      </mesh>
    </group>
  )
}

/** Index-card cabinets down both walls, with bound volumes shelved above. */
function WallCabinets() {
  return (
    <group>
      <Cluster items={CARCASSES} cast receive>
        <boxGeometry args={[0.62, 2.9, 1.62]} />
        <WoodMaterial color="#7f6a45" />
      </Cluster>
      <Cluster items={PLINTHS} receive>
        <boxGeometry args={[0.68, 0.18, 1.62]} />
        <WoodMaterial color="#63512f" />
      </Cluster>
      <Cluster items={DRAWERS} cast receive>
        <boxGeometry args={[0.06, 0.4, 0.48]} />
        <WoodMaterial color="#8d7550" />
      </Cluster>
      <Cluster items={HANDLES}>
        <boxGeometry args={[0.045, 0.05, 0.2]} />
        <BrassMaterial />
      </Cluster>
      <Cluster items={LABELS}>
        <planeGeometry args={[0.3, 0.11]} />
        <PaperMaterial />
      </Cluster>

      <Cluster items={SHELF_BOARDS} cast receive>
        <boxGeometry args={[1, 1, 1]} />
        <WoodMaterial color="#7f6a45" />
      </Cluster>
      <Cluster items={SHELF_ENDS} cast receive>
        <boxGeometry args={[0.14, 0.61, 0.06]} />
        <WoodMaterial color="#7a6642" />
      </Cluster>
      <Cluster items={SHELF_BOOKS} cast>
        <boxGeometry args={[0.42, 0.34, 0.055]} />
        <meshStandardMaterial color="#ffffff" roughness={0.9} />
      </Cluster>
      <Cluster items={BUNDLES} cast>
        <boxGeometry args={[0.44, 0.22, 0.32]} />
        <PaperMaterial color="#a99d80" />
      </Cluster>
      <Cluster items={BUNDLE_TIES}>
        <boxGeometry args={[0.45, 0.23, 0.012]} />
        <meshStandardMaterial color="#3a3025" roughness={1} />
      </Cluster>
    </group>
  )
}

/** A free-standing card catalogue, drawered on both faces. */
function CardBank({
  position,
  width,
  depth,
  height,
  cols,
  rows,
  ajar = false,
}: {
  position: [number, number, number]
  width: number
  depth: number
  height: number
  cols: number
  rows: number
  ajar?: boolean
}) {
  const step = width / cols
  const rise = (height - 0.24) / rows
  const face = depth / 2 + 0.04

  const drawers = useMemo<Place[]>(() => {
    const out: Place[] = []
    for (let side = 0; side < 2; side++) {
      const z = side === 0 ? face : -face
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          out.push({ p: [-width / 2 + step * (c + 0.5), 0.26 + rise * (r + 0.5), z] })
        }
      }
    }
    return out
  }, [cols, rows, step, rise, width, face])

  const handles = useMemo<Place[]>(
    () => drawers.map((d) => ({ p: [d.p[0], d.p[1] - rise * 0.28, d.p[2] > 0 ? d.p[2] + 0.03 : d.p[2] - 0.03] })),
    [drawers, rise],
  )
  const labels = useMemo<Place[]>(
    () =>
      drawers.map((d) => ({
        p: [d.p[0], d.p[1] + rise * 0.24, d.p[2] > 0 ? d.p[2] + 0.025 : d.p[2] - 0.025],
        r: [0, d.p[2] > 0 ? 0 : Math.PI, 0] as [number, number, number],
      })),
    [drawers, rise],
  )

  return (
    <group position={position}>
      <mesh position={[0, height / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[width, height, depth]} />
        <WoodMaterial color="#7a6642" />
      </mesh>
      <mesh position={[0, height + 0.05, 0]} castShadow receiveShadow>
        <boxGeometry args={[width + 0.18, 0.1, depth + 0.26]} />
        <WoodMaterial color="#8b7550" />
      </mesh>
      <mesh position={[0, 0.09, 0]} receiveShadow>
        <boxGeometry args={[width + 0.1, 0.18, depth + 0.12]} />
        <WoodMaterial color="#63512f" />
      </mesh>

      <Cluster items={drawers} cast receive>
        <boxGeometry args={[step - 0.05, rise - 0.05, 0.08]} />
        <WoodMaterial color="#8d7550" />
      </Cluster>
      <Cluster items={handles}>
        <boxGeometry args={[step * 0.32, 0.045, 0.05]} />
        <BrassMaterial />
      </Cluster>
      <Cluster items={labels}>
        <planeGeometry args={[step * 0.5, rise * 0.28]} />
        <PaperMaterial />
      </Cluster>

      {/* Hidden gem: one drawer never pushed back, a slip still standing in it */}
      {ajar && (
        <group position={[-width / 2 + step * 0.5, 0.26 + rise * 1.5, face + 0.14]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[step - 0.05, rise - 0.05, 0.34]} />
            <WoodMaterial color="#93794f" />
          </mesh>
          <mesh position={[0, rise * 0.44, 0.04]} rotation={[0.12, 0, 0.05]}>
            <planeGeometry args={[0.2, 0.16]} />
            <PaperMaterial color="#bdb194" double />
          </mesh>
        </group>
      )}
    </group>
  )
}

/** Slips standing in the card tray pulled out onto every reading table. */
const CARD_SLIPS: Place[] = Array.from({ length: 14 }, (_, i) => {
  const along = 0.18 - i * 0.026
  return {
    p: [-0.1 + Math.sin(-0.18) * along, 0.965, -0.4 + Math.cos(-0.18) * along] as [number, number, number],
    r: [0, -0.18, (rnd(i, 3) - 0.5) * 0.12] as [number, number, number],
  }
})

/** Reading table. The near one carries the room's key light. */
function ReadingTable({
  position,
  rotation,
  lamp,
}: {
  position: [number, number, number]
  rotation: number
  lamp: 'key' | 'fill' | 'none'
}) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh position={[0, 0.76, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.6, 0.09, 1.3]} />
        <WoodMaterial color="#8b7550" />
      </mesh>
      <Cluster
        items={[
          { p: [-1.2, 0.38, -0.55] },
          { p: [1.2, 0.38, -0.55] },
          { p: [-1.2, 0.38, 0.55] },
          { p: [1.2, 0.38, 0.55] },
        ]}
        cast
      >
        <boxGeometry args={[0.11, 0.76, 0.11]} />
        <WoodMaterial color="#6b5936" />
      </Cluster>
      <mesh position={[0, 0.3, 0]} castShadow>
        <boxGeometry args={[2.3, 0.07, 0.08]} />
        <WoodMaterial color="#6b5936" />
      </mesh>

      {/* Ledgers, an open volume and loose sheets */}
      <mesh position={[-0.75, 0.86, 0.1]} rotation={[0, 0.2, 0]} castShadow>
        <boxGeometry args={[0.44, 0.11, 0.62]} />
        <meshStandardMaterial color="#43231a" roughness={0.85} />
      </mesh>
      <mesh position={[-0.75, 0.93, 0.1]} rotation={[0, 0.2, 0]} castShadow>
        <boxGeometry args={[0.42, 0.03, 0.6]} />
        <PaperMaterial color="#b4a98d" />
      </mesh>
      <mesh position={[0.5, 0.812, 0.16]} rotation={[-Math.PI / 2, 0, 0.3]} receiveShadow>
        <planeGeometry args={[0.5, 0.66]} />
        <PaperMaterial color="#b8ac90" double />
      </mesh>

      {/* Wooden card tray pulled from the catalogue */}
      <mesh position={[-0.1, 0.855, -0.4]} rotation={[0, -0.18, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.24, 0.1, 0.44]} />
        <WoodMaterial color="#93794f" />
      </mesh>
      <Cluster items={CARD_SLIPS}>
        <planeGeometry args={[0.2, 0.13]} />
        <PaperMaterial color="#bdb194" double />
      </Cluster>

      {lamp !== 'none' && <ReadingLamp key_={lamp === 'key'} />}
      {lamp === 'none' && (
        <mesh position={[0.8, 0.93, -0.2]} rotation={[0, -0.3, 0]} castShadow>
          <boxGeometry args={[0.4, 0.25, 0.55]} />
          <ClothMaterial color="#584f3f" />
        </mesh>
      )}

      {/* Hidden gem: someone's spectacles, folded on the open ledger */}
      {lamp === 'key' && (
        <group position={[-0.72, 0.96, 0.1]} rotation={[0, 0.2, 0]}>
          {[-0.09, 0.09].map((x) => (
            <mesh key={x} position={[x, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.055, 0.006, 5, 16]} />
              <BrassMaterial roughness={0.32} />
            </mesh>
          ))}
          <mesh>
            <boxGeometry args={[0.07, 0.005, 0.005]} />
            <BrassMaterial roughness={0.32} />
          </mesh>
          <mesh position={[0, -0.01, 0.14]} rotation={[0.3, 0, 0]}>
            <boxGeometry args={[0.005, 0.005, 0.18]} />
            <BrassMaterial roughness={0.32} />
          </mesh>
        </group>
      )}
    </group>
  )
}

/**
 * Green-shaded banker's lamp. The key one is the only shadow-casting practical
 * in the room; the rest are the same fitting with the map turned off.
 */
function ReadingLamp({ key_ }: { key_: boolean }) {
  return (
    <group position={[0.95, 0.83, -0.32]}>
      <mesh castShadow>
        <cylinderGeometry args={[0.12, 0.155, 0.05, 18]} />
        <BrassMaterial roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.2, 0]} castShadow>
        <cylinderGeometry args={[0.022, 0.022, 0.4, 8]} />
        <BrassMaterial roughness={0.34} />
      </mesh>
      <mesh position={[0, 0.42, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.27, 0.2, 20, 1, true]} />
        <meshStandardMaterial color="#123d2a" metalness={0.3} roughness={0.42} />
      </mesh>
      {/* Milk-glass lining: what actually makes the pool of light warm */}
      <mesh position={[0, 0.42, 0]}>
        <cylinderGeometry args={[0.094, 0.262, 0.2, 20, 1, true]} />
        <meshStandardMaterial
          color="#e8dcc4"
          emissive="#ffc888"
          emissiveIntensity={0.55}
          roughness={0.85}
          side={THREE.BackSide}
        />
      </mesh>
      <mesh position={[0, 0.36, 0]} raycast={() => null}>
        <sphereGeometry args={[0.055, 12, 12]} />
        <meshStandardMaterial color="#fff2cf" emissive="#ffc888" emissiveIntensity={6} />
      </mesh>
      <pointLight
        position={[0, 0.33, 0]}
        color="#ffc481"
        intensity={key_ ? 13 : 6}
        distance={key_ ? 11 : 7}
        decay={2}
        castShadow={key_}
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0013}
        shadow-normalBias={0.02}
      />
      <LightShaft position={[0, 0.19, 0]} radius={0.46} height={0.46} color="#ffc481" opacity={0.06} />
    </group>
  )
}

/** Library ladder parked halfway down the east run. */
function RollingLadder() {
  return (
    <group>
      <mesh position={[4.78, 2.8, MID]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.025, 0.025, LEN - 1, 8]} />
        <BrassMaterial color="#9a814f" roughness={0.5} />
      </mesh>
      <group position={[4.5, 0, -2.2]} rotation={[0, Math.PI / 2, 0]}>
        <Cluster
          items={[
            { p: [-0.28, 1.42, 0.12], r: [LADDER_LEAN, 0, 0] },
            { p: [0.28, 1.42, 0.12], r: [LADDER_LEAN, 0, 0] },
          ]}
          cast
        >
          <boxGeometry args={[0.07, 2.86, 0.06]} />
          <WoodMaterial color="#8b7550" />
        </Cluster>
        <Cluster items={LADDER_RUNGS} cast>
          <boxGeometry args={[0.56, 0.05, 0.14]} />
          <WoodMaterial color="#93794f" />
        </Cluster>
        <Cluster
          items={[
            { p: [-0.28, 0.052, -0.023], r: [Math.PI / 2, 0, 0] },
            { p: [0.28, 0.052, -0.023], r: [Math.PI / 2, 0, 0] },
          ]}
          cast
        >
          <cylinderGeometry args={[0.055, 0.055, 0.04, 10]} />
          <BrassMaterial roughness={0.45} />
        </Cluster>
      </group>
    </group>
  )
}

/** Shallow-drawered chest for survey sheets, stood in the east alcove. */
function MapChest() {
  const drawers = useMemo<Place[]>(() => Array.from({ length: 7 }, (_, i) => ({ p: [-0.37, 0.18 + i * 0.155, 0] })), [])
  return (
    <group position={[5.05, 0, -4.76]}>
      <mesh position={[0, 0.6, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.74, 1.2, 1.5]} />
        <WoodMaterial color="#7a6642" />
      </mesh>
      <mesh position={[0, 1.23, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.86, 0.07, 1.62]} />
        <WoodMaterial color="#8b7550" />
      </mesh>
      <Cluster items={drawers} cast>
        <boxGeometry args={[0.05, 0.13, 1.44]} />
        <WoodMaterial color="#8d7550" />
      </Cluster>
      <Cluster items={drawers.map((d) => ({ p: [d.p[0] - 0.03, d.p[1], d.p[2]] }))}>
        <boxGeometry args={[0.04, 0.04, 0.22]} />
        <BrassMaterial />
      </Cluster>
      <mesh position={[0, 1.272, 0.1]} rotation={[-Math.PI / 2, 0, 0.1]}>
        <planeGeometry args={[0.6, 0.82]} />
        <PaperMaterial color="#b2a582" double />
      </mesh>
    </group>
  )
}

function MapBin() {
  return (
    <group position={[4.5, 0, 1.4]}>
      <mesh position={[0, 0.34, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.32, 0.28, 0.68, 14, 1, true]} />
        <WoodMaterial color="#7a6642" roughness={0.95} />
      </mesh>
      <Cluster items={ROLLED_MAPS} cast>
        <cylinderGeometry args={[0.045, 0.045, 1, 8]} />
        <PaperMaterial color="#ab9e7d" />
      </Cluster>
    </group>
  )
}

/** Two racks of pigeonholes flanking the window at the far end. */
function Pigeonholes() {
  return (
    <group>
      <Cluster items={PIGEON_X.map((x) => ({ p: [x, 0.09, PIGEON_Z] as [number, number, number] }))} receive>
        <boxGeometry args={[PIGEON_W + 0.12, 0.18, 0.62]} />
        <WoodMaterial color="#63512f" />
      </Cluster>
      <Cluster items={PIGEON_SHELVES} cast receive>
        <boxGeometry args={[PIGEON_W, 0.03, 0.54]} />
        <WoodMaterial color="#7f6a45" />
      </Cluster>
      <Cluster items={PIGEON_DIVIDERS} cast receive>
        <boxGeometry args={[0.03, PIGEON_H, 0.54]} />
        <WoodMaterial color="#7a6642" />
      </Cluster>
      <Cluster items={PIGEON_FILL}>
        <boxGeometry args={[0.3, 0.2, 0.4]} />
        <PaperMaterial color="#a99d80" />
      </Cluster>
    </group>
  )
}

/** Porter's trolley, left loaded halfway down the hall. */
function Trolley() {
  return (
    <group position={[-2.2, 0, 2.2]} rotation={[0, 0.34, 0]}>
      <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.05, 0.07, 0.66]} />
        <WoodMaterial color="#7f6a45" />
      </mesh>
      <mesh position={[-0.48, 0.72, 0]} castShadow>
        <boxGeometry args={[0.06, 0.94, 0.6]} />
        <WoodMaterial color="#6b5936" />
      </mesh>
      <Cluster
        items={[
          { p: [-0.42, 0.14, -0.28], r: [Math.PI / 2, 0, 0] },
          { p: [-0.42, 0.14, 0.28], r: [Math.PI / 2, 0, 0] },
          { p: [0.42, 0.14, -0.28], r: [Math.PI / 2, 0, 0] },
          { p: [0.42, 0.14, 0.28], r: [Math.PI / 2, 0, 0] },
        ]}
        cast
      >
        <cylinderGeometry args={[0.13, 0.13, 0.05, 12]} />
        <IronMaterial color="#6e685f" roughness={0.8} />
      </Cluster>
      <Cluster
        items={[
          { p: [-0.16, 0.5, 0.02], r: [0, 0.1, 0], c: '#4c412e' },
          { p: [-0.14, 0.88, 0.05], r: [0, -0.22, 0], c: '#544733' },
          { p: [0.26, 0.5, -0.06], r: [0, 0.4, 0], c: '#40382a' },
        ]}
        cast
        receive
      >
        <boxGeometry args={[0.46, 0.38, 0.34]} />
        <PaperMaterial color="#ffffff" />
      </Cluster>
    </group>
  )
}

function StepStool() {
  return (
    <group position={[-2.9, 0, -3.4]} rotation={[0, 0.5, 0]}>
      <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.5, 0.05, 0.4]} />
        <WoodMaterial color="#8b7550" />
      </mesh>
      <mesh position={[0, 0.22, 0.16]} castShadow receiveShadow>
        <boxGeometry args={[0.5, 0.05, 0.28]} />
        <WoodMaterial color="#8b7550" />
      </mesh>
      <Cluster
        items={[
          { p: [-0.21, 0.22, -0.16] },
          { p: [0.21, 0.22, -0.16] },
          { p: [-0.21, 0.22, 0.16] },
          { p: [0.21, 0.22, 0.16] },
        ]}
        cast
      >
        <boxGeometry args={[0.05, 0.44, 0.05]} />
        <WoodMaterial color="#6b5936" />
      </Cluster>
    </group>
  )
}

/** A run of boxes nobody has catalogued, under a dust sheet. */
function ShroudedStack() {
  return (
    <group position={[-4.3, 0, -9.5]} rotation={[0, 0.2, 0]}>
      <mesh position={[0, 0.36, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.9, 0.72, 1]} />
        <WoodMaterial color="#63512f" />
      </mesh>
      <mesh position={[0, 0.76, 0]} castShadow>
        <boxGeometry args={[1.04, 0.1, 1.14]} />
        <ClothMaterial color="#6e6754" />
      </mesh>
      {/* Three hanging faces of the dust sheet; the fourth is against the wall */}
      <Cluster
        items={[
          { p: [-0.52, 0.4, 0], r: [0, -Math.PI / 2, 0.05] },
          { p: [0.52, 0.4, 0], r: [0, Math.PI / 2, -0.05] },
          { p: [0, 0.4, 0.58], r: [0, 0, 0.04] },
        ]}
      >
        <planeGeometry args={[1.1, 0.74]} />
        <ClothMaterial color="#6e6754" double />
      </Cluster>
    </group>
  )
}

function FramedDocs() {
  const paper = useSurface('paper', 1)
  return (
    <group>
      <Cluster items={FRAME_BODIES} cast>
        <boxGeometry args={[1, 1, 1]} />
        <WoodMaterial color="#5b4a2c" />
      </Cluster>
      <Cluster items={FRAME_MATS}>
        <planeGeometry args={[1, 1]} />
        <meshStandardMaterial map={paper.map} normalMap={paper.normalMap} color="#a89b7c" roughness={1} />
      </Cluster>
    </group>
  )
}

/** The flag itself, hung in the alcove where the west cabinets break. */
function FlagOnWall() {
  const cloth = useSurface('cloth', 4)
  const spokes = useMemo<Place[]>(
    () => Array.from({ length: 24 }, (_, i) => ({ p: [0, 0, 0.006], r: [0, 0, (i * Math.PI) / 12] })),
    [],
  )
  return (
    <group position={[-5.51, 2.05, 1.05]} rotation={[0, Math.PI / 2, 0]}>
      <mesh castShadow receiveShadow>
        <planeGeometry args={[2.3, 1.53]} />
        <meshStandardMaterial color={TRICOLOR.white} map={cloth.map} normalMap={cloth.normalMap} roughness={0.97} />
      </mesh>
      <mesh position={[0, 0.51, 0.004]}>
        <planeGeometry args={[2.3, 0.51]} />
        <meshStandardMaterial color={TRICOLOR.saffron} map={cloth.map} normalMap={cloth.normalMap} roughness={0.97} />
      </mesh>
      <mesh position={[0, -0.51, 0.004]}>
        <planeGeometry args={[2.3, 0.51]} />
        <meshStandardMaterial color={TRICOLOR.green} map={cloth.map} normalMap={cloth.normalMap} roughness={0.97} />
      </mesh>
      <mesh position={[0, 0, 0.006]}>
        <ringGeometry args={[0.15, 0.17, 32]} />
        <meshStandardMaterial color={TRICOLOR.navy} roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <Cluster items={spokes}>
        <planeGeometry args={[0.006, 0.3]} />
        <meshStandardMaterial color={TRICOLOR.navy} roughness={0.9} />
      </Cluster>
      <mesh position={[0, 0.84, 0.02]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.022, 0.022, 2.45, 8]} />
        <BrassMaterial roughness={0.45} />
      </mesh>
      <mesh position={[0, -0.92, 0.02]}>
        <planeGeometry args={[0.5, 0.12]} />
        <BrassMaterial roughness={0.32} />
      </mesh>
    </group>
  )
}

/** An older flag, folded flat in a glazed case below it. */
function FlagCase() {
  return (
    <group position={[-5, 0, 1.05]} rotation={[0, Math.PI / 2, 0]}>
      <mesh position={[0, 0.42, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.24, 0.84, 0.7]} />
        <WoodMaterial color="#7a6642" />
      </mesh>
      <mesh position={[0, 0.86, 0]} castShadow>
        <boxGeometry args={[1.3, 0.05, 0.76]} />
        <WoodMaterial color="#8b7550" />
      </mesh>
      <group position={[0, 0.9, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.78, 0.03, 0.44]} />
          <ClothMaterial color={TRICOLOR.saffron} />
        </mesh>
        <mesh position={[0, 0.03, 0]}>
          <boxGeometry args={[0.74, 0.03, 0.42]} />
          <ClothMaterial color={TRICOLOR.white} />
        </mesh>
        <mesh position={[0, 0.06, 0]}>
          <boxGeometry args={[0.7, 0.03, 0.4]} />
          <ClothMaterial color={TRICOLOR.green} />
        </mesh>
      </group>
      <mesh position={[0, 0.98, 0]}>
        <boxGeometry args={[1.12, 0.16, 0.62]} />
        <meshPhysicalMaterial color="#b6c6d2" transparent opacity={0.13} roughness={0.05} metalness={0} />
      </mesh>
      <mesh position={[0, 0.72, 0.36]} rotation={[0.2, 0, 0]}>
        <planeGeometry args={[0.34, 0.09]} />
        <BrassMaterial roughness={0.3} />
      </mesh>
    </group>
  )
}

function VaultClock() {
  const hand = useRef<THREE.Group>(null)
  const paper = useSurface('paper', 1)
  useFrame((state) => {
    if (hand.current) hand.current.rotation.z = -state.clock.elapsedTime * 0.08
  })
  return (
    <group position={[3.4, 2.85, Z_FAR + 0.06]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.26, 0.26, 0.09, 20]} />
        <WoodMaterial color="#5b4a2c" />
      </mesh>
      <mesh position={[0, 0, 0.05]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.22, 0.22, 0.01, 20]} />
        <meshStandardMaterial map={paper.map} color="#b0a488" roughness={1} />
      </mesh>
      <group position={[0, 0, 0.07]} rotation={[0, 0, 1.4]}>
        <mesh>
          <boxGeometry args={[0.014, 0.12, 0.006]} />
          <meshStandardMaterial color="#191410" roughness={1} />
        </mesh>
      </group>
      <group ref={hand} position={[0, 0, 0.08]}>
        <mesh>
          <boxGeometry args={[0.01, 0.17, 0.005]} />
          <meshStandardMaterial color="#211a13" roughness={1} />
        </mesh>
      </group>
    </group>
  )
}

/**
 * Barred window at the far end. The wall planes do not cast, so the daylight
 * passes through them and only the bars print onto the floor of the hall.
 */
function BarredWindow() {
  const target = useMemo(() => new THREE.Object3D(), [])
  return (
    <group>
      <group position={[0, 3.2, Z_FAR + 0.09]}>
        <mesh position={[0, 0, -0.07]}>
          <planeGeometry args={[2.36, 1.44]} />
          <meshStandardMaterial color="#090d13" roughness={1} />
        </mesh>
        <mesh>
          <planeGeometry args={[2.2, 1.32]} />
          <meshStandardMaterial color="#9db3d8" emissive="#7e9acf" emissiveIntensity={1.5} />
        </mesh>
        <Cluster items={BARS} cast>
          <boxGeometry args={[0.035, 1, 0.035]} />
          <IronMaterial color="#5c574f" roughness={0.75} />
        </Cluster>
        <mesh position={[0, -0.76, 0.16]} castShadow receiveShadow>
          <boxGeometry args={[2.6, 0.13, 0.36]} />
          <meshStandardMaterial color="#5a5347" roughness={0.98} />
        </mesh>
        <mesh position={[0, 0.74, 0.1]} castShadow>
          <boxGeometry args={[2.6, 0.16, 0.24]} />
          <meshStandardMaterial color="#5a5347" roughness={0.98} />
        </mesh>
      </group>

      <primitive object={target} position={[0, 0.4, -6]} />
      <spotLight
        position={[0, 3.2, Z_FAR - 0.15]}
        target={target}
        color="#93add8"
        intensity={34}
        angle={0.5}
        penumbra={0.82}
        distance={17}
        decay={1.4}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0016}
        shadow-normalBias={0.02}
      />
      <group position={[0, 3.2, Z_FAR + 0.3]} rotation={[-0.46, 0, 0]}>
        <LightShaft position={[0, -2, 0]} radius={1.5} height={4.4} color="#8fa9d6" opacity={0.05} />
      </group>
    </group>
  )
}

/** The single working ceiling fitting, hung too high to be much use. */
function Pendant({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, -0.34, 0]} raycast={() => null}>
        <cylinderGeometry args={[0.014, 0.014, 0.68, 6]} />
        <meshStandardMaterial color="#171310" metalness={0.5} roughness={0.7} />
      </mesh>
      <mesh position={[0, -0.8, 0]} castShadow>
        <cylinderGeometry args={[0.09, 0.34, 0.26, 18, 1, true]} />
        <meshStandardMaterial color="#1a2418" metalness={0.35} roughness={0.6} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, -0.89, 0]} raycast={() => null}>
        <sphereGeometry args={[0.07, 12, 12]} />
        <meshStandardMaterial color="#fff1c9" emissive="#ffc888" emissiveIntensity={4} transparent opacity={0.92} />
      </mesh>
      <pointLight position={[0, -0.9, 0]} color="#ffc178" intensity={5.5} distance={9} decay={2} />
      <LightShaft position={[0, -2, 0]} radius={1.2} height={2.2} color="#ffc888" opacity={0.035} />
    </group>
  )
}
