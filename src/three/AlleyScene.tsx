import { useEffect, useMemo, useRef } from 'react'
import { Instance, Instances, MeshReflectorMaterial, SpotLight } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { Hotspot } from './Hotspot'
import { Bunting, DustMotes, PhotoPlate, Rain, Sway, TRICOLOR, useSurface } from './props'
import { box, setColliders, type AABB } from './collision'

type Props = {
  onSelect: (id: 'letter' | 'meeting' | 'stamp') => void
  letterDone: boolean
  meetingDone: boolean
  stampDone: boolean
  focus?: string | null
}

/* ------------------------------------------------------------------ *
 * Street layout
 *
 * The lane runs along Z. The player is fenced to x -3.2..3.2 by World,
 * so every building face and every prop sits outside that corridor.
 * Buildings are described once, as data, and three things read that
 * data: the facade meshes, the instanced detail (windows, tiles,
 * balusters, flyers) and the collider list.
 * ------------------------------------------------------------------ */

/** Nominal building line. Each block pushes out from here by its setback. */
const FACE = 4.2

const OVERHANG_Y = 4.0
const ORIEL_Y = 3.9
const ORIEL_H = 2.5
const ORIEL_W = 1.9
const ORIEL_OUT = 0.78
const AWNING_Y = 3.05
const AWNING_OUT = 0.95
const ARCADE_H = 3.5
const ARCADE_DEEP = 1.6

const INK = '#241f18'

const N_WALL = new THREE.Vector2(1.5, 1.5)
const N_GROUND = new THREE.Vector2(1.9, 1.9)
const N_MED = new THREE.Vector2(1.0, 1.0)
const N_WET = new THREE.Vector2(0.16, 0.16)

/** Deterministic noise so the dressing never reshuffles between renders. */
function rand(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type FacadeKind = 'shop' | 'arcade' | 'house' | 'godown' | 'notice'

type FacadeSpec = {
  side: 1 | -1
  /** centre of the block along the street */
  z: number
  /** frontage along the street */
  depth: number
  height: number
  /** how far this block sits back from the building line */
  setback: number
  tone: string
  plinth: string
  kind: FacadeKind
  /** full-width projecting upper floor, 0 for none */
  overhang: number
  /** discrete jharokha oriels, given as offsets along the frontage */
  oriels: number[]
  /** offset along the frontage of the ground-floor doorway */
  door: number
  seed: number
}

/**
 * Eight blocks, no two alike: different frontage, height, setback,
 * cornice and colour, with a cross-lane broken into the left side and a
 * covered arcade on the right.
 */
const FACADES: FacadeSpec[] = [
  { side: 1, z: 13.2, depth: 6.4, height: 8.4, setback: 0.35, tone: '#4c4437', plinth: '#2a251e', kind: 'shop', overhang: 0, oriels: [-1.5], door: 1.85, seed: 11 },
  { side: 1, z: 6.6, depth: 6.8, height: 11.4, setback: -0.15, tone: '#544a3a', plinth: '#2e2820', kind: 'arcade', overhang: 0, oriels: [], door: 0, seed: 23 },
  { side: 1, z: -0.9, depth: 6.6, height: 13.2, setback: 0, tone: '#403c33', plinth: '#26231d', kind: 'house', overhang: 0, oriels: [-1.3, 1.8], door: 2.1, seed: 37 },
  { side: 1, z: -8.6, depth: 7.8, height: 9.2, setback: 0.55, tone: '#4a4033', plinth: '#29241d', kind: 'godown', overhang: 0.5, oriels: [], door: 0, seed: 41 },
  { side: -1, z: 12.0, depth: 7.2, height: 10.6, setback: 0.3, tone: '#4e4639', plinth: '#2a251f', kind: 'house', overhang: 0.72, oriels: [], door: 2.2, seed: 67 },
  { side: -1, z: 4.9, depth: 6.4, height: 8.2, setback: 0, tone: '#575040', plinth: '#2c2721', kind: 'notice', overhang: 0, oriels: [], door: 0, seed: 79 },
  { side: -1, z: -3.6, depth: 6.8, height: 12.6, setback: 0.2, tone: '#413b31', plinth: '#25211b', kind: 'house', overhang: 0, oriels: [-1.9, 1.5], door: 2.2, seed: 83 },
  { side: -1, z: -11.8, depth: 8.4, height: 9.8, setback: 0.45, tone: '#494339', plinth: '#27231d', kind: 'godown', overhang: 0, oriels: [], door: 0, seed: 97 },
]

function faceX(f: FacadeSpec) {
  return f.side * (FACE + f.setback)
}

/** Facade-local (along-street, up, out-of-wall) to world. */
function toWorld(f: FacadeSpec, lx: number, ly: number, lz: number): [number, number, number] {
  return [faceX(f) - f.side * lz, ly, f.z + f.side * lx]
}

/** Yaw that turns a plane's +Z to face the street from this side. */
function wallYaw(side: 1 | -1) {
  return side > 0 ? -Math.PI / 2 : Math.PI / 2
}

type Inst = {
  p: [number, number, number]
  r: [number, number, number]
  s: [number, number, number]
  c: string
}

/* ---------- windows, generated from the block data ---------- */

const WINDOWS = (() => {
  const litA: Inst[] = []
  const litB: Inst[] = []
  const dark: Inst[] = []
  const mullions: Inst[] = []
  const sills: Inst[] = []
  const shutters: Inst[] = []

  for (const f of FACADES) {
    const r = rand(f.seed)
    const yaw = wallYaw(f.side)
    const rows = [4.6, 7.5, 10.4, 13.3].filter((y) => y < f.height - 1.6)
    const cols = [-f.depth / 3.2, 0, f.depth / 3.2]

    for (const y of rows) {
      for (const lx of cols) {
        // an oriel already is the window on the floor it projects from
        const inOriel = y < ORIEL_Y + ORIEL_H && f.oriels.some((o) => Math.abs(o - lx) < ORIEL_W / 2 + 0.45)
        if (inOriel) continue
        const out = (f.overhang > 0 && y > OVERHANG_Y ? f.overhang : 0) + 0.04
        const w = 0.8 + r() * 0.2
        const h = 1.15 + r() * 0.25
        const glass = { p: toWorld(f, lx, y, out), r: [0, yaw, 0] as [number, number, number], s: [w, h, 1] as [number, number, number] }

        if (r() < 0.34) {
          const tint = ['#8a6034', '#7d5730', '#8f6a3c'][Math.floor(r() * 3)]
          ;(r() < 0.5 ? litA : litB).push({ ...glass, c: tint })
        } else {
          dark.push({ ...glass, c: ['#14141a', '#191820', '#101218'][Math.floor(r() * 3)] })
        }

        mullions.push({ p: toWorld(f, lx, y, out + 0.03), r: [0, yaw, 0], s: [0.05, h + 0.06, 0.04], c: INK })
        mullions.push({ p: toWorld(f, lx, y + h * 0.1, out + 0.03), r: [0, yaw, 0], s: [w + 0.05, 0.045, 0.04], c: INK })
        sills.push({ p: toWorld(f, lx, y - h / 2 - 0.06, out + 0.09), r: [0, yaw, 0], s: [w + 0.28, 0.11, 0.28], c: '#3a352c' })

        if (r() < 0.55) {
          const swing = 0.5 + r() * 0.35
          for (const o of [-1, 1] as const) {
            shutters.push({
              p: toWorld(f, lx + o * (w / 2 + 0.16), y, out + 0.12),
              r: [0, yaw - o * f.side * swing, 0],
              s: [w * 0.6, h + 0.04, 0.05],
              c: '#3d3020',
            })
          }
        }
      }
    }
  }
  return { litA, litB, dark, mullions, sills, shutters }
})()

/* ---------- terracotta tiling along every eave ---------- */

type EaveRun = { p: [number, number, number]; side: 1 | -1; len: number; along: 'z' }

const EAVES: EaveRun[] = (() => {
  const runs: EaveRun[] = []
  for (const f of FACADES) {
    runs.push({ p: toWorld(f, 0, f.height + 0.14, f.overhang + 0.34), side: f.side, len: f.depth + 0.3, along: 'z' })
    if (f.kind === 'arcade') runs.push({ p: toWorld(f, 0, ARCADE_H + 0.16, 0.4), side: f.side, len: f.depth, along: 'z' })
    if (f.kind === 'notice') runs.push({ p: toWorld(f, 0.25, AWNING_Y + 0.34, AWNING_OUT), side: f.side, len: 3.6, along: 'z' })
    for (const lx of f.oriels) runs.push({ p: toWorld(f, lx, ORIEL_Y + ORIEL_H + 0.18, ORIEL_OUT), side: f.side, len: ORIEL_W + 0.3, along: 'z' })
  }
  return runs
})()

const TILES: Inst[] = (() => {
  const out: Inst[] = []
  const tones = ['#5a2f1e', '#663522', '#4e2a1b', '#713c25']
  for (const run of EAVES) {
    const n = Math.max(3, Math.round(run.len / 0.26))
    const r = rand(Math.round(run.p[2] * 37 + run.p[1] * 11))
    for (let i = 0; i < n; i++) {
      const t = -run.len / 2 + (i + 0.5) * (run.len / n)
      out.push({
        p: [run.p[0], run.p[1] + (r() - 0.5) * 0.012, run.p[2] + run.side * t],
        r: run.side > 0 ? [0, 0, Math.PI / 2] : [0, Math.PI, Math.PI / 2],
        s: [1, 1, 1],
        c: tones[Math.floor(r() * tones.length)],
      })
    }
  }
  return out
})()

/* ---------- turned balusters and carved brackets ---------- */

const BALUSTERS: Inst[] = (() => {
  const out: Inst[] = []
  for (const f of FACADES) {
    for (const lx of f.oriels) {
      const n = 11
      for (let i = 0; i < n; i++) {
        const t = -ORIEL_W / 2 + 0.12 + (i * (ORIEL_W - 0.24)) / (n - 1)
        out.push({ p: toWorld(f, lx + t, ORIEL_Y + 0.1, ORIEL_OUT - 0.07), r: [0, 0, 0], s: [1, 0.72, 1], c: '#4a3a24' })
      }
    }
    if (f.overhang > 0) {
      const n = Math.round(f.depth * 1.5)
      for (let i = 0; i < n; i++) {
        const t = -f.depth / 2 + 0.4 + (i * (f.depth - 0.8)) / (n - 1)
        out.push({ p: toWorld(f, t, OVERHANG_Y + 0.06, f.overhang + 0.24), r: [0, 0, 0], s: [1, 0.6, 1], c: '#463726' })
      }
    }
  }
  return out
})()

const BRACKETS: Inst[] = (() => {
  const out: Inst[] = []
  for (const f of FACADES) {
    const yaw = f.side > 0 ? Math.PI : 0
    for (const lx of f.oriels) {
      for (const o of [-0.6, 0, 0.6]) {
        out.push({ p: toWorld(f, lx + o, ORIEL_Y - 0.3, 0.05), r: [0, yaw, 0], s: [1, 1, 1], c: '#33281a' })
      }
    }
    if (f.overhang > 0) {
      for (let i = -1; i <= 1; i++) {
        out.push({ p: toWorld(f, i * f.depth * 0.3, OVERHANG_Y - 0.32, 0.05), r: [0, yaw, 0], s: [1.2, 1.2, 1], c: '#33281a' })
      }
    }
    if (f.kind === 'notice') {
      for (const o of [-1.4, 0.2, 1.6]) {
        out.push({ p: toWorld(f, 0.25 + o, AWNING_Y - 0.28, 0.05), r: [0, yaw, 0], s: [1, 1, 1], c: '#33281a' })
      }
    }
  }
  return out
})()

/* ---------- pasted flyers, handbills and torn notices ---------- */

type Cluster = { x: number; z: number; span: number; normal: 1 | -1; count: number; seed: number }

const CLUSTERS: Cluster[] = [
  { x: -4.2, z: 5.0, span: 2.7, normal: 1, count: 17, seed: 5 },
  { x: -4.4, z: -2.2, span: 2.1, normal: 1, count: 11, seed: 13 },
  { x: -4.5, z: 11.6, span: 2.2, normal: 1, count: 10, seed: 19 },
  { x: -4.65, z: -10.6, span: 2.2, normal: 1, count: 9, seed: 29 },
  { x: 4.2, z: -3.2, span: 1.7, normal: -1, count: 10, seed: 31 },
  { x: 4.2, z: 0.0, span: 1.2, normal: -1, count: 8, seed: 43 },
  { x: 4.75, z: -8.2, span: 1.6, normal: -1, count: 11, seed: 47 },
  { x: 5.6, z: 8.3, span: 1.5, normal: -1, count: 8, seed: 59 },
]

const PAPER_TONES = ['#8a8069', '#7d7563', '#948a72', '#6f6b5c', '#9b8e6e', '#857a5f']
const WALL_TONES = ['#2e2a23', '#332e26', '#28241e']

/** Rotates an in-plane offset onto a wall that has been rolled slightly. */
function inPlane(normal: 1 | -1, roll: number, lx: number, ly: number) {
  const c = Math.cos(roll)
  const s = Math.sin(roll)
  return { dy: lx * s + ly * c, dz: -normal * (lx * c - ly * s) }
}

const FLYERS = (() => {
  const sheets: Inst[] = []
  const ink: Inst[] = []
  const tears: Inst[] = []
  const bands: Inst[] = []

  for (const cl of CLUSTERS) {
    const r = rand(cl.seed)
    const yaw = cl.normal > 0 ? Math.PI / 2 : -Math.PI / 2
    for (let i = 0; i < cl.count; i++) {
      const roll = (r() - 0.5) * 0.16
      const w = 0.26 + r() * 0.26
      const h = 0.34 + r() * 0.34
      const z = cl.z + (r() - 0.5) * cl.span
      const y = 1.3 + r() * 0.9
      const x = cl.x + cl.normal * (0.012 + i * 0.0016)
      const rot: [number, number, number] = [0, yaw, roll]
      sheets.push({ p: [x, y, z], r: rot, s: [w, h, 1], c: PAPER_TONES[Math.floor(r() * PAPER_TONES.length)] })

      const tri = r() < 0.22
      if (tri) {
        const stripe = [TRICOLOR.saffron, TRICOLOR.white, TRICOLOR.green]
        for (let b = 0; b < 3; b++) {
          const o = inPlane(cl.normal, roll, 0, h * 0.32 - b * h * 0.075)
          bands.push({
            p: [x + cl.normal * 0.004, y + o.dy, z + o.dz],
            r: rot,
            s: [w * 0.78, h * 0.06, 1],
            c: stripe[b],
          })
        }
      }

      const lines = 3 + Math.floor(r() * 4)
      for (let l = 0; l < lines; l++) {
        const ly = h * (tri ? 0.06 : 0.28) - l * h * 0.115
        const lw = w * (0.4 + r() * 0.38)
        const o = inPlane(cl.normal, roll, (r() - 0.5) * w * 0.12, ly)
        ink.push({ p: [x + cl.normal * 0.005, y + o.dy, z + o.dz], r: rot, s: [lw, h * 0.035, 1], c: '#5b5346' })
      }

      if (r() < 0.42) {
        const cx = (r() < 0.5 ? -1 : 1) * w * 0.42
        const cy = (r() < 0.5 ? -1 : 1) * h * 0.42
        const o = inPlane(cl.normal, roll, cx, cy)
        tears.push({
          p: [x + cl.normal * 0.007, y + o.dy, z + o.dz],
          r: [0, yaw, roll + 0.7],
          s: [w * (0.2 + r() * 0.2), h * (0.16 + r() * 0.2), 1],
          c: WALL_TONES[Math.floor(r() * WALL_TONES.length)],
        })
      }
    }
  }
  return { sheets, ink, tears, bands }
})()

/** A handful of bills half stripped off the wall, curling forward. */
const PEELED = [
  { p: [-4.19, 1.72, 6.15] as [number, number, number], n: 1 as const, w: 0.4, h: 0.52 },
  { p: [-4.19, 2.02, 3.95] as [number, number, number], n: 1 as const, w: 0.34, h: 0.46 },
  { p: [4.19, 1.58, -3.75] as [number, number, number], n: -1 as const, w: 0.36, h: 0.5 },
  { p: [4.74, 1.86, -8.5] as [number, number, number], n: -1 as const, w: 0.42, h: 0.44 },
  { p: [-4.39, 1.44, -1.5] as [number, number, number], n: 1 as const, w: 0.3, h: 0.42 },
]

/* ---------- bamboo scaffolding, lashings and external stairs ---------- */

const SCAFFOLD = (() => {
  const poles: Inst[] = []
  const lash: Inst[] = []
  const f = FACADES[7] // the left-hand godown, under repair
  const yaw = wallYaw(f.side)
  const uprights = [-3.4, -2.3, -1.2, -0.1]
  for (const lx of uprights) {
    poles.push({ p: toWorld(f, lx, 3.3, 0.62), r: [0, 0, 0], s: [1, 6.6, 1], c: '#6e6440' })
    poles.push({ p: toWorld(f, lx, 3.1, 0.16), r: [0.06, 0, 0], s: [1, 6.2, 1], c: '#665d3b' })
  }
  for (const y of [1.9, 3.7, 5.6]) {
    poles.push({ p: toWorld(f, -1.75, y, 0.4), r: [Math.PI / 2, yaw, 0], s: [1, 3.8, 1], c: '#736846' })
    for (const lx of uprights) lash.push({ p: toWorld(f, lx, y, 0.4), r: [0, yaw, 0], s: [1, 1, 1], c: '#4a4128' })
  }
  for (const lx of [-2.85, -0.65]) {
    poles.push({ p: toWorld(f, lx, 3.75, 0.4), r: [Math.PI / 2, yaw, 1.02], s: [1, 2.9, 1], c: '#6b6140' })
  }
  // A plank walkway at the second lift
  poles.push({ p: toWorld(f, -1.75, 3.78, 0.42), r: [Math.PI / 2, yaw, 0], s: [1, 3.6, 1], c: '#5c5335' })
  return { poles, lash }
})()

const STEPS: Inst[] = (() => {
  const out: Inst[] = []
  const f = FACADES[3] // right-hand godown: outside stair up to the loading door
  for (let i = 0; i < 9; i++) {
    out.push({
      p: toWorld(f, -3.4 + i * 0.34, 0.16 + i * 0.24, 0.55),
      r: [0, wallYaw(f.side), 0],
      s: [0.36, 0.22, 1.05],
      c: '#3b362c',
    })
  }
  return out
})()

/* ---------- what the player can walk into ---------- */

const COLLIDERS: AABB[] = [
  ...FACADES.map((f) => box(f.side * (FACE + f.setback + 2), f.z, 4, f.depth)),
  box(0, -19, 36, 8),
  box(0, 21, 36, 8),
  box(-10, 17.5, 11, 10),
  box(10, 17.5, 11, 10),
  box(-3.78, 2.9, 0.95, 1.95),
  box(-3.8, 0.7, 0.9, 0.9),
  box(-4.2, 0.9, 0.7, 0.7),
  box(-3.8, 5.4, 0.85, 0.85),
  box(3.62, 9.6, 0.68, 0.68),
  box(3.68, -3.6, 0.9, 0.9),
  box(4.42, -4.9, 0.68, 0.68),
  box(4.05, -7.3, 1.35, 2.2),
  box(-3.85, -7.2, 1.4, 2.5),
  box(1.2, 14.6, 3.4, 0.5),
  box(-2.2, 17.6, 1.6, 2.4),
]

/* ================================================================== */

export function AlleyScene({ onSelect, letterDone, meetingDone, stampDone, focus = null }: Props) {
  const cobble = useSurface('cobble', 34)
  const stone = useSurface('cobble', 4)
  const plaster = useSurface('plaster', 2)
  const wood = useSurface('wood', 3)
  const paper = useSurface('paper', 1)
  const cloth = useSurface('cloth', 3)

  useEffect(() => {
    setColliders(COLLIDERS)
    return () => setColliders([])
  }, [])

  return (
    <group>
      {/* Blackout night in the monsoon: everything is gone by about 15 m */}
      <fogExp2 attach="fog" args={['#0b1018', 0.058]} />
      <color attach="background" args={['#070a10']} />

      {/* ---- ground ---- */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[60, 60]} />
        <meshStandardMaterial
          map={cobble.map}
          normalMap={cobble.normalMap}
          roughnessMap={cobble.roughnessMap}
          normalScale={N_GROUND}
          color="#4b4740"
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, -2]}>
        <planeGeometry args={[8.6, 50]} />
        <MeshReflectorMaterial
          resolution={256}
          mixBlur={1.3}
          mixStrength={1.5}
          blur={[300, 110]}
          mirror={0.45}
          depthScale={0.9}
          minDepthThreshold={0.3}
          maxDepthThreshold={1.2}
          roughness={0.42}
          metalness={0.5}
          color="#1a2029"
          normalMap={cobble.normalMap ?? undefined}
          normalScale={N_WET}
          transparent
          opacity={0.44}
        />
      </mesh>

      {/* Tram rails and the granite strip they are bedded into */}
      <mesh position={[0, 0.008, -4]} receiveShadow>
        <boxGeometry args={[2.1, 0.016, 46]} />
        <meshStandardMaterial map={stone.map} normalMap={stone.normalMap} normalScale={N_MED} color="#3e3b36" roughness={0.9} />
      </mesh>
      {[-0.86, 0.86].map((x) => (
        <mesh key={x} position={[x, 0.02, -4]} receiveShadow>
          <boxGeometry args={[0.085, 0.028, 46]} />
          <meshStandardMaterial color="#3c3934" metalness={0.9} roughness={0.3} />
        </mesh>
      ))}

      {/* A gali is one surface: a flush stone edging and the open gutter that
          runs beside it, so barrows and stalls stand level with the lane */}
      {FACADES.map((f, i) => (
        <group key={`edge-${i}`}>
          <mesh position={[f.side * (FACE + f.setback - 0.42), 0.014, f.z]} receiveShadow>
            <boxGeometry args={[0.5, 0.028, f.depth]} />
            <meshStandardMaterial map={stone.map} normalMap={stone.normalMap} normalScale={N_MED} color="#464138" roughness={0.94} />
          </mesh>
          <mesh position={[f.side * (FACE + f.setback - 0.78), 0.006, f.z]} receiveShadow>
            <boxGeometry args={[0.3, 0.012, f.depth]} />
            <meshStandardMaterial color="#1b1f23" roughness={0.2} metalness={0.55} />
          </mesh>
        </group>
      ))}

      <Puddle position={[-1.7, 0.022, 5.4]} scale={1.8} />
      <Puddle position={[1.5, 0.022, 1.2]} scale={1.3} />
      <Puddle position={[0.1, 0.022, -3.6]} scale={2.2} />
      <Puddle position={[2.3, 0.022, -8.8]} scale={1.5} />
      <Puddle position={[-2.9, 0.022, 0.9]} scale={1.2} />
      <Puddle position={[-2.2, 0.022, -12.4]} scale={1.6} />

      <Rubble />

      {/* ---- architecture ---- */}
      {FACADES.map((f, i) => (
        <Facade key={i} f={f} />
      ))}
      <CrossLane />
      <FarBlocks />
      <BehindSpawn />

      {/* ---- instanced detail ---- */}
      <LitGlass items={WINDOWS.litA} phase={0} />
      <LitGlass items={WINDOWS.litB} phase={2.7} />
      <PlaneInstances items={WINDOWS.dark} color="#0d0e12" roughness={0.28} metalness={0.15} />
      <BoxInstances items={WINDOWS.mullions} color="#ffffff" roughness={0.92} />
      <BoxInstances items={WINDOWS.sills} color="#ffffff" roughness={0.95} />
      <ShutterInstances items={WINDOWS.shutters} />
      <RoofTiles items={TILES} />
      <BalusterInstances items={BALUSTERS} />
      <BracketInstances items={BRACKETS} />
      <BambooInstances items={SCAFFOLD.poles} />
      <LashingInstances items={SCAFFOLD.lash} />
      <BoxInstances items={STEPS} color="#ffffff" roughness={0.96} />

      <FlyerInstances sheets={FLYERS.sheets} ink={FLYERS.ink} tears={FLYERS.tears} bands={FLYERS.bands} />
      {PEELED.map((p, i) => (
        <PeeledBill key={i} position={p.p} normal={p.n} width={p.w} height={p.h} />
      ))}

      {/* The one notice worth stopping for */}
      <group position={[-4.17, 1.85, 4.2]} rotation={[0, Math.PI / 2, 0.015]}>
        <mesh>
          <planeGeometry args={[0.62, 0.86]} />
          <meshStandardMaterial map={paper.map} normalMap={paper.normalMap} color="#a2977a" roughness={0.98} />
        </mesh>
        <mesh position={[0, 0.3, 0.004]}>
          <planeGeometry args={[0.5, 0.058]} />
          <meshStandardMaterial color={TRICOLOR.saffron} roughness={0.95} />
        </mesh>
        <mesh position={[0, 0.236, 0.004]}>
          <planeGeometry args={[0.5, 0.058]} />
          <meshStandardMaterial color={TRICOLOR.white} roughness={0.95} />
        </mesh>
        <mesh position={[0, 0.172, 0.004]}>
          <planeGeometry args={[0.5, 0.058]} />
          <meshStandardMaterial color={TRICOLOR.green} roughness={0.95} />
        </mesh>
        <mesh position={[0, 0.05, 0.004]}>
          <planeGeometry args={[0.44, 0.075]} />
          <meshStandardMaterial color="#3f382c" roughness={1} />
        </mesh>
        <mesh position={[-0.03, -0.09, 0.004]}>
          <planeGeometry args={[0.38, 0.035]} />
          <meshStandardMaterial color="#4d4638" roughness={1} />
        </mesh>
        <mesh position={[-0.05, -0.16, 0.004]}>
          <planeGeometry args={[0.34, 0.03]} />
          <meshStandardMaterial color="#4d4638" roughness={1} />
        </mesh>
      </group>

      {/* ---- archive photographs, all of them under shelter ---- */}
      <PhotoPlate position={[5.6, 1.94, 4.88]} rotation={[0, -Math.PI / 2, 0.014]} width={0.96} height={0.7} src="/assets/images/gandhi-gowalia-tank-1942.jpg" />
      <PhotoPlate position={[5.6, 1.88, 6.62]} rotation={[0, -Math.PI / 2, -0.02]} width={0.86} height={0.64} src="/assets/images/nehru-gandhi-aicc-bombay-1942.jpg" />
      <PhotoPlate position={[5.6, 1.62, 8.37]} rotation={[0, -Math.PI / 2, 0.03]} width={0.74} height={0.56} src="/assets/images/gowalia-tank-teargas-1942.jpg" />
      <PhotoPlate position={[4.16, 1.74, -1.2]} rotation={[0, -Math.PI / 2, -0.016]} width={0.8} height={0.6} src="/assets/images/quit-india-discussion-nehru-1942.jpg" />
      <PhotoPlate position={[-4.16, 1.66, 5.9]} rotation={[0, Math.PI / 2, 0.02]} width={0.72} height={0.54} src="/assets/images/gandhi-spinning-1942.jpg" />
      <PhotoPlate position={[-4.16, 2.16, 3.35]} rotation={[0, Math.PI / 2, -0.018]} width={0.6} height={0.76} src="/assets/images/aruna-asaf-ali-1940s.jpg" />

      {/* ---- lighting: pools in the dark, nothing general ---- */}
      <StreetLamp position={[3.72, 3.5, -2.4]} side={1} shadows />
      <StreetLamp position={[-4.02, 3.35, 8.4]} side={-1} />
      <StreetLamp position={[-4.12, 3.3, -6.8]} side={-1} />
      <StreetLamp position={[4.28, 3.4, 11.6]} side={1} />

      {/* ---- street life ---- */}
      <ChaiStall position={[-3.78, 0, 2.9]} />
      <Thela position={[4.05, 0, -7.3]} rotation={0.1} />
      <HandPump position={[-3.8, 0, 0.7]} />
      <Charpai position={[-4.06, 0, -4.0]} side={-1} />
      <Charpai position={[-4.22, 0, 9.4]} side={-1} />
      <Shrine position={[4.72, 0, -6.0]} side={1} />
      <CycleRickshaw position={[-3.85, 0, -7.2]} rotation={-0.08} />
      <Postbox position={[3.62, 0, 9.6]} />
      <Bicycle position={[3.85, 0, 3.6]} />

      <Crate position={[-3.8, 0.32, 5.4]} rotation={0.24} />
      <Crate position={[-3.86, 0.93, 5.5]} rotation={-0.4} scale={0.7} />
      <Crate position={[3.68, 0.32, -3.6]} rotation={0.5} />
      <Barrel position={[4.42, 0, -4.9]} />
      <Barrel position={[-4.2, 0, 0.9]} scale={0.86} />
      <Sack position={[-3.78, 0.26, 6.95]} rotation={0.3} />
      <Sack position={[-3.95, 0.23, 7.4]} rotation={-0.5} scale={0.86} />
      <Sack position={[3.85, 0.25, 12.1]} rotation={0.8} />
      <Vessels position={[-3.75, 0, 1.45]} />
      <RopeCoil position={[-4.15, 0.07, -3.2]} />
      <BananaBundle position={[-4.02, 0.46, 6.6]} />
      <PotStack position={[-4.3, 0, -12.6]} />

      <HangingLantern position={[-4.02, 2.83, 6.2]} withLight />
      <HangingLantern position={[4.55, 3.2, 5.6]} withLight />

      {/* ---- upper level: poles, wires, washing, bunting ---- */}
      <Pole position={[-3.62, 0, 7.4]} />
      <Pole position={[3.68, 0, -0.4]} mirrored />
      <Wire from={[-3.62, 5.4, 7.4]} to={[3.68, 5.1, -0.4]} />
      <Wire from={[3.68, 5.1, -0.4]} to={[-4.4, 5.6, -10.5]} />
      <Wire from={[-3.62, 4.7, 7.4]} to={[-4.5, 4.9, 14]} sag={0.5} />

      <Bunting from={[-4.2, 6.2, 2.4]} to={[4.2, 6.6, 0.2]} count={15} />
      <Bunting from={[-4.5, 5.7, -6.4]} to={[4.75, 6.0, -8.6]} count={13} sag={0.48} />
      <Laundry y={6.9} z={-2.6} cloth={cloth} />

      {/* ---- the meeting doorway ---- */}
      <group position={[4.18, 0, -2.2]}>
        <mesh position={[0, 1.25, -0.1]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[1.45, 2.5]} />
          <meshStandardMaterial color="#07060a" roughness={1} />
        </mesh>
        <mesh position={[-0.07, 1.2, 0]} rotation={[0, -Math.PI / 2, 0]} castShadow>
          <boxGeometry args={[1.26, 2.32, 0.1]} />
          <meshStandardMaterial map={wood.map} normalMap={wood.normalMap} roughnessMap={wood.roughnessMap} color="#52401f" />
        </mesh>
        {[-0.42, 0.42].map((z) => (
          <mesh key={z} position={[-0.14, 1.2, z]} rotation={[0, -Math.PI / 2, 0]}>
            <boxGeometry args={[0.42, 1.9, 0.03]} />
            <meshStandardMaterial color="#3c2d15" roughness={0.9} />
          </mesh>
        ))}
        <mesh position={[-0.15, 1.14, 0.42]}>
          <sphereGeometry args={[0.052, 12, 12]} />
          <meshStandardMaterial color={TRICOLOR.brass} metalness={0.92} roughness={0.28} />
        </mesh>
        <mesh position={[-0.02, 2.52, 0]} castShadow>
          <boxGeometry args={[0.52, 0.16, 1.9]} />
          <meshStandardMaterial map={plaster.map} normalMap={plaster.normalMap} color="#3b362d" roughness={0.95} />
        </mesh>
        <pointLight position={[-0.55, 1.5, 0]} color="#ffa855" intensity={2.6} distance={3.6} decay={2} />
        <Figure position={[-0.62, 0, 0.5]} rotation={-1.5} scale={0.98} />
      </group>

      {/* ---- the envelope in the wet ---- */}
      <group position={[-1.05, 0, 2.1]} rotation={[0, 0.5, 0]}>
        <mesh position={[0, 0.014, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[0.32, 0.21]} />
          <meshStandardMaterial map={paper.map} normalMap={paper.normalMap} color="#9c9074" side={THREE.DoubleSide} roughness={0.6} />
        </mesh>
        <mesh position={[0.012, 0.022, 0.012]} rotation={[-Math.PI / 2, 0, 0.28]}>
          <planeGeometry args={[0.27, 0.18]} />
          <meshStandardMaterial color="#a89b7c" roughness={0.7} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* ---- people, animals, small human traces ---- */}
      <Figure position={[-3.45, 0, 4.6]} rotation={1.3} scale={0.95} />
      <Figure position={[4.7, 0.22, 7.1]} rotation={-1.7} scale={1.02} />
      <Figure position={[-4.12, 0.14, -5.8]} rotation={1.5} scale={0.92} />
      <StrayDog position={[-2.9, 0, 7.6]} />
      <Kite position={[2.72, 4.78, -1.6]} />
      <Hopscotch position={[1.6, 0.024, 8.2]} />

      <Rain count={1400} area={26} height={14} />
      <DustMotes count={90} radius={7} color="#c9a878" />

      <Hotspot
        position={[-1.05, 0.3, 2.1]}
        label="A folded note"
        hint="Read it"
        done={letterDone}
        pickup
        focus={focus === 'letter'}
        onSelect={() => onSelect('letter')}
      />
      <Hotspot
        position={[3.5, 1.55, -2.2]}
        label="The lantern door"
        hint="Knock"
        done={meetingDone}
        focus={focus === 'meeting'}
        onSelect={() => onSelect('meeting')}
      />
      <Hotspot
        position={[-3.95, 1.85, 4.2]}
        label="Pasted notice"
        hint="Look closer"
        done={stampDone}
        pickup
        focus={focus === 'stamp'}
        onSelect={() => onSelect('stamp')}
      />
    </group>
  )
}

/* ================= instanced detail ================= */

function LitGlass({ items, phase }: { items: Inst[]; phase: number }) {
  const mat = useRef<THREE.MeshStandardMaterial>(null)
  useFrame((state) => {
    if (!mat.current) return
    const t = state.clock.elapsedTime + phase
    mat.current.emissiveIntensity = 3 + Math.sin(t * 1.2) * 0.4 + Math.sin(t * 6.9) * 0.14
  })
  if (!items.length) return null
  return (
    <Instances limit={items.length} range={items.length}>
      <planeGeometry args={[1, 1]} />
      <meshStandardMaterial ref={mat} emissive="#ffa64d" emissiveIntensity={3} roughness={0.45} />
      {items.map((w, i) => (
        <Instance key={i} position={w.p} rotation={w.r} scale={w.s} color={w.c} />
      ))}
    </Instances>
  )
}

function PlaneInstances({
  items,
  color,
  roughness,
  metalness = 0,
}: {
  items: Inst[]
  color: string
  roughness: number
  metalness?: number
}) {
  if (!items.length) return null
  return (
    <Instances limit={items.length} range={items.length}>
      <planeGeometry args={[1, 1]} />
      <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} />
      {items.map((w, i) => (
        <Instance key={i} position={w.p} rotation={w.r} scale={w.s} color={w.c} />
      ))}
    </Instances>
  )
}

function BoxInstances({ items, color, roughness }: { items: Inst[]; color: string; roughness: number }) {
  if (!items.length) return null
  return (
    <Instances limit={items.length} range={items.length} castShadow receiveShadow>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color={color} roughness={roughness} />
      {items.map((w, i) => (
        <Instance key={i} position={w.p} rotation={w.r} scale={w.s} color={w.c} />
      ))}
    </Instances>
  )
}

function ShutterInstances({ items }: { items: Inst[] }) {
  const wood = useSurface('wood', 1)
  if (!items.length) return null
  return (
    <Instances limit={items.length} range={items.length} castShadow>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial map={wood.map} normalMap={wood.normalMap} roughness={0.9} />
      {items.map((w, i) => (
        <Instance key={i} position={w.p} rotation={w.r} scale={w.s} color={w.c} />
      ))}
    </Instances>
  )
}

function RoofTiles({ items }: { items: Inst[] }) {
  if (!items.length) return null
  return (
    <Instances limit={items.length} range={items.length} castShadow>
      <cylinderGeometry args={[0.115, 0.115, 0.62, 7, 1, true, 0, Math.PI]} />
      <meshStandardMaterial roughness={0.92} side={THREE.DoubleSide} />
      {items.map((w, i) => (
        <Instance key={i} position={w.p} rotation={w.r} scale={w.s} color={w.c} />
      ))}
    </Instances>
  )
}

/** Turned wooden balusters, profiled once and reused everywhere. */
const BALUSTER_PROFILE = [0.03, 0.048, 0.03, 0.055, 0.066, 0.055, 0.03, 0.042, 0.028].map(
  (r, i, a) => new THREE.Vector2(r, i / (a.length - 1)),
)

function BalusterInstances({ items }: { items: Inst[] }) {
  if (!items.length) return null
  return (
    <Instances limit={items.length} range={items.length} castShadow>
      <latheGeometry args={[BALUSTER_PROFILE, 7]} />
      <meshStandardMaterial roughness={0.88} />
      {items.map((w, i) => (
        <Instance key={i} position={w.p} rotation={w.r} scale={w.s} color={w.c} />
      ))}
    </Instances>
  )
}

/** Carved struts under every oriel, eave and chhajja. */
function BracketInstances({ items }: { items: Inst[] }) {
  if (!items.length) return null
  return (
    <Instances limit={items.length} range={items.length} castShadow>
      <torusGeometry args={[0.28, 0.055, 5, 9, Math.PI / 2]} />
      <meshStandardMaterial roughness={0.9} />
      {items.map((w, i) => (
        <Instance key={i} position={w.p} rotation={w.r} scale={w.s} color={w.c} />
      ))}
    </Instances>
  )
}

function BambooInstances({ items }: { items: Inst[] }) {
  if (!items.length) return null
  return (
    <Instances limit={items.length} range={items.length} castShadow>
      <cylinderGeometry args={[0.042, 0.046, 1, 6]} />
      <meshStandardMaterial roughness={0.85} />
      {items.map((w, i) => (
        <Instance key={i} position={w.p} rotation={w.r} scale={w.s} color={w.c} />
      ))}
    </Instances>
  )
}

function LashingInstances({ items }: { items: Inst[] }) {
  if (!items.length) return null
  return (
    <Instances limit={items.length} range={items.length}>
      <torusGeometry args={[0.075, 0.02, 4, 8]} />
      <meshStandardMaterial roughness={0.98} />
      {items.map((w, i) => (
        <Instance key={i} position={w.p} rotation={w.r} scale={w.s} color={w.c} />
      ))}
    </Instances>
  )
}

function FlyerInstances({ sheets, ink, tears, bands }: { sheets: Inst[]; ink: Inst[]; tears: Inst[]; bands: Inst[] }) {
  const news = useSurface('newsprint', 1)
  const plaster = useSurface('plaster', 2)
  return (
    <>
      <Instances limit={sheets.length} range={sheets.length}>
        <planeGeometry args={[1, 1]} />
        <meshStandardMaterial map={news.map} normalMap={news.normalMap} roughness={0.98} />
        {sheets.map((w, i) => (
          <Instance key={i} position={w.p} rotation={w.r} scale={w.s} color={w.c} />
        ))}
      </Instances>
      <Instances limit={ink.length} range={ink.length}>
        <planeGeometry args={[1, 1]} />
        <meshStandardMaterial roughness={1} />
        {ink.map((w, i) => (
          <Instance key={i} position={w.p} rotation={w.r} scale={w.s} color={w.c} />
        ))}
      </Instances>
      <Instances limit={bands.length} range={bands.length}>
        <planeGeometry args={[1, 1]} />
        <meshStandardMaterial roughness={0.95} />
        {bands.map((w, i) => (
          <Instance key={i} position={w.p} rotation={w.r} scale={w.s} color={w.c} />
        ))}
      </Instances>
      <Instances limit={tears.length} range={tears.length}>
        <planeGeometry args={[1, 1]} />
        <meshStandardMaterial map={plaster.map} normalMap={plaster.normalMap} roughness={0.97} />
        {tears.map((w, i) => (
          <Instance key={i} position={w.p} rotation={w.r} scale={w.s} color={w.c} />
        ))}
      </Instances>
    </>
  )
}

/** A bill someone started tearing off and gave up on. */
function PeeledBill({
  position,
  normal,
  width,
  height,
}: {
  position: [number, number, number]
  normal: 1 | -1
  width: number
  height: number
}) {
  const news = useSurface('newsprint', 1)
  const yaw = normal > 0 ? Math.PI / 2 : -Math.PI / 2
  return (
    <group position={position} rotation={[0, yaw, 0.04]}>
      <mesh>
        <planeGeometry args={[width, height * 0.45]} />
        <meshStandardMaterial map={news.map} color="#8d8369" roughness={0.98} side={THREE.DoubleSide} />
      </mesh>
      <group position={[0, -height * 0.225, 0]} rotation={[0.85, 0, 0.06]}>
        <mesh position={[0, -height * 0.275, 0]}>
          <planeGeometry args={[width * 0.94, height * 0.55]} />
          <meshStandardMaterial map={news.map} color="#7b7460" roughness={0.99} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  )
}

/* ================= architecture ================= */

function Facade({ f }: { f: FacadeSpec }) {
  const plaster = useSurface('plaster', 8)
  const brick = useSurface('brick', 4)
  const yaw = wallYaw(f.side)
  const recess = f.kind === 'arcade' ? ARCADE_DEEP : 0
  const lowerH = f.kind === 'arcade' ? ARCADE_H : f.height

  return (
    <group position={[faceX(f), 0, f.z]} rotation={[0, yaw, 0]}>
      {/* main mass; an arcade splits into a set-back ground storey and the
          upper floors carried on piers at the building line */}
      <mesh position={[0, lowerH / 2, -4.2 - recess]} receiveShadow castShadow>
        <boxGeometry args={[f.depth, lowerH, 8.4]} />
        <meshStandardMaterial
          map={plaster.map}
          normalMap={plaster.normalMap}
          roughnessMap={plaster.roughnessMap}
          normalScale={N_WALL}
          color={f.tone}
        />
      </mesh>
      {recess > 0 && (
        <mesh position={[0, ARCADE_H + (f.height - ARCADE_H) / 2, -4.2]} receiveShadow castShadow>
          <boxGeometry args={[f.depth, f.height - ARCADE_H, 8.4]} />
          <meshStandardMaterial
            map={plaster.map}
            normalMap={plaster.normalMap}
            roughnessMap={plaster.roughnessMap}
            normalScale={N_WALL}
            color={f.tone}
          />
        </mesh>
      )}

      {/* Rising damp: a dark stained plinth, plaster gone to brick above it */}
      <mesh position={[0, 0.33, 0.06]} receiveShadow>
        <boxGeometry args={[f.depth + 0.06, 0.66, 0.28]} />
        <meshStandardMaterial color={f.plinth} roughness={0.98} />
      </mesh>
      <mesh position={[-f.depth * 0.4, 2.6, 0.008]}>
        <planeGeometry args={[f.depth * 0.14, 1.9]} />
        <meshStandardMaterial map={brick.map} normalMap={brick.normalMap} normalScale={N_MED} color="#3a2a22" roughness={0.96} />
      </mesh>

      {/* Cornice and string course */}
      <mesh position={[0, f.height - 0.3, f.overhang / 2 + 0.1]} castShadow>
        <boxGeometry args={[f.depth + 0.34, 0.38, 0.5 + f.overhang]} />
        <meshStandardMaterial color={f.plinth} roughness={0.95} />
      </mesh>
      <mesh position={[0, 3.3, 0.08]}>
        <boxGeometry args={[f.depth + 0.1, 0.17, 0.36]} />
        <meshStandardMaterial color={f.plinth} roughness={0.94} />
      </mesh>

      {/* Projecting upper floor */}
      {f.overhang > 0 && (
        <mesh position={[0, OVERHANG_Y + (f.height - OVERHANG_Y - 0.6) / 2, f.overhang / 2]} receiveShadow castShadow>
          <boxGeometry args={[f.depth - 0.4, f.height - OVERHANG_Y - 0.6, f.overhang]} />
          <meshStandardMaterial
            map={plaster.map}
            normalMap={plaster.normalMap}
            normalScale={N_WALL}
            color={f.plinth}
          />
        </mesh>
      )}

      {/* Rainwater goods */}
      <mesh position={[f.depth / 2 - 0.2, f.height / 2, 0.16]}>
        <cylinderGeometry args={[0.068, 0.068, f.height, 7]} />
        <meshStandardMaterial color="#2c2721" metalness={0.5} roughness={0.72} />
      </mesh>

      {f.oriels.map((lx) => (
        <Oriel key={lx} lx={lx} />
      ))}

      {f.kind === 'arcade' && <ArcadeFront f={f} />}
      {f.kind === 'shop' && <ShopFront f={f} />}
      {f.kind === 'house' && <HouseFront f={f} />}
      {f.kind === 'godown' && <GodownFront f={f} />}
      {f.kind === 'notice' && <NoticeWall f={f} />}
    </group>
  )
}

/** A jharokha: projecting timber box window on carved brackets. */
function Oriel({ lx }: { lx: number }) {
  const wood = useSurface('wood', 3)
  return (
    <group position={[lx, 0, 0]}>
      <mesh position={[0, ORIEL_Y, ORIEL_OUT / 2]} castShadow receiveShadow>
        <boxGeometry args={[ORIEL_W + 0.16, 0.14, ORIEL_OUT]} />
        <meshStandardMaterial map={wood.map} normalMap={wood.normalMap} color="#3f3120" roughness={0.9} />
      </mesh>
      <mesh position={[0, ORIEL_Y + ORIEL_H / 2 + 0.3, ORIEL_OUT / 2]} castShadow>
        <boxGeometry args={[ORIEL_W, ORIEL_H - 0.6, ORIEL_OUT - 0.04]} />
        <meshStandardMaterial map={wood.map} normalMap={wood.normalMap} color="#37291a" roughness={0.92} />
      </mesh>
      <mesh position={[0, ORIEL_Y + 0.78, ORIEL_OUT - 0.01]}>
        <planeGeometry args={[ORIEL_W - 0.42, 0.86]} />
        <meshStandardMaterial color="#0b0b10" roughness={0.35} />
      </mesh>
      <mesh position={[0, ORIEL_Y + 0.62, ORIEL_OUT + 0.005]} castShadow>
        <boxGeometry args={[ORIEL_W - 0.4, 0.055, 0.05]} />
        <meshStandardMaterial color="#2f2416" roughness={0.9} />
      </mesh>
      <mesh position={[0, ORIEL_Y + ORIEL_H + 0.06, ORIEL_OUT / 2]} castShadow>
        <boxGeometry args={[ORIEL_W + 0.3, 0.12, ORIEL_OUT + 0.24]} />
        <meshStandardMaterial color="#332a1d" roughness={0.94} />
      </mesh>
    </group>
  )
}

/** Covered arcade: piers and arches at the building line, shops set back. */
function ArcadeFront({ f }: { f: FacadeSpec }) {
  const stone = useSurface('cobble', 4)
  const piers = [-2.55, -0.85, 0.85, 2.55]
  return (
    <group>
      <mesh position={[0, 0.11, -ARCADE_DEEP / 2]} receiveShadow>
        <boxGeometry args={[f.depth, 0.22, ARCADE_DEEP]} />
        <meshStandardMaterial map={stone.map} normalMap={stone.normalMap} normalScale={N_MED} color="#3f3a33" roughness={0.92} />
      </mesh>
      {piers.map((lx) => (
        <mesh key={lx} position={[lx, ARCADE_H / 2 - 0.2, -0.26]} castShadow receiveShadow>
          <boxGeometry args={[0.44, ARCADE_H - 0.4, 0.52]} />
          <meshStandardMaterial color={f.plinth} roughness={0.94} />
        </mesh>
      ))}
      {[-1.7, 0, 1.7].map((lx) => (
        <mesh key={lx} position={[lx, ARCADE_H - 0.52, -0.26]} rotation={[0, Math.PI / 2, 0]} castShadow>
          <torusGeometry args={[0.62, 0.14, 5, 12, Math.PI]} />
          <meshStandardMaterial color={f.plinth} roughness={0.94} />
        </mesh>
      ))}
      <mesh position={[0, ARCADE_H + 0.02, 0.1]} castShadow>
        <boxGeometry args={[f.depth + 0.2, 0.3, 0.8]} />
        <meshStandardMaterial color={f.plinth} roughness={0.95} />
      </mesh>
      {/* Shops shuttered at the back of the walk */}
      {[-1.7, 1.7].map((lx) => (
        <mesh key={lx} position={[lx, 1.32, -1.57]}>
          <planeGeometry args={[1.4, 2.2]} />
          <meshStandardMaterial color="#0d0c10" roughness={1} />
        </mesh>
      ))}
    </group>
  )
}

/** Shuttered shopfront, padlocked for the night, board above. */
function ShopFront({ f }: { f: FacadeSpec }) {
  const metal = useSurface('metal', 6)
  const wood = useSurface('wood', 3)
  return (
    <group>
      <mesh position={[-0.5, 1.4, 0.02]}>
        <planeGeometry args={[2.6, 2.8]} />
        <meshStandardMaterial color="#0a0a0e" roughness={1} />
      </mesh>
      <mesh position={[-0.5, 1.35, 0.09]} castShadow receiveShadow>
        <boxGeometry args={[2.5, 2.6, 0.09]} />
        <meshStandardMaterial
          map={metal.map}
          normalMap={metal.normalMap}
          normalScale={new THREE.Vector2(2.4, 0.2)}
          color="#38352e"
          metalness={0.7}
          roughness={0.55}
        />
      </mesh>
      <mesh position={[-0.5, 0.16, 0.15]} castShadow>
        <boxGeometry args={[0.36, 0.2, 0.07]} />
        <meshStandardMaterial color="#2b2721" metalness={0.7} roughness={0.5} />
      </mesh>
      <mesh position={[-0.5, 0.09, 0.19]} castShadow>
        <torusGeometry args={[0.05, 0.014, 5, 10]} />
        <meshStandardMaterial color="#5a5348" metalness={0.85} roughness={0.42} />
      </mesh>
      <mesh position={[-0.5, 2.9, 0.16]} castShadow>
        <boxGeometry args={[2.9, 0.62, 0.1]} />
        <meshStandardMaterial map={wood.map} normalMap={wood.normalMap} color="#33281a" roughness={0.9} />
      </mesh>
      <SignBlocks position={[-0.5, 2.9, 0.22]} width={2.5} band="#8a3a22" seed={f.seed} />
      <mesh position={[1.85, 1.1, 0.06]} castShadow>
        <boxGeometry args={[1.0, 2.2, 0.08]} />
        <meshStandardMaterial map={wood.map} normalMap={wood.normalMap} color="#463516" roughness={0.9} />
      </mesh>
      <mesh position={[-0.5, 0.06, 0.35]} receiveShadow>
        <boxGeometry args={[2.7, 0.12, 0.62]} />
        <meshStandardMaterial color={f.plinth} roughness={0.96} />
      </mesh>
    </group>
  )
}

/** Dwelling: recessed door, stone threshold, a fanlight over it. */
function HouseFront({ f }: { f: FacadeSpec }) {
  const wood = useSurface('wood', 3)
  const doorX = f.door
  return (
    <group>
      <group position={[doorX, 0, 0]}>
        <mesh position={[0, 1.2, -0.14]}>
          <planeGeometry args={[1.3, 2.4]} />
          <meshStandardMaterial color="#07070b" roughness={1} />
        </mesh>
        <mesh position={[0, 1.14, 0.02]} castShadow>
          <boxGeometry args={[1.14, 2.2, 0.08]} />
          <meshStandardMaterial map={wood.map} normalMap={wood.normalMap} color="#46331c" roughness={0.9} />
        </mesh>
        <mesh position={[0, 2.42, 0.05]}>
          <planeGeometry args={[1.2, 0.3]} />
          <meshStandardMaterial color="#6a4a1e" emissive="#e08a34" emissiveIntensity={1.4} roughness={0.6} />
        </mesh>
        <mesh position={[0, 2.66, 0.1]} castShadow>
          <boxGeometry args={[1.5, 0.2, 0.3]} />
          <meshStandardMaterial color={f.plinth} roughness={0.95} />
        </mesh>
        <mesh position={[0, 0.07, 0.28]} receiveShadow>
          <boxGeometry args={[1.5, 0.14, 0.6]} />
          <meshStandardMaterial color="#4a443a" roughness={0.96} />
        </mesh>
      </group>
    </group>
  )
}

/** Godown: blank wall, loading door with a hoist beam, bamboo up the front. */
function GodownFront({ f }: { f: FacadeSpec }) {
  const wood = useSurface('wood', 3)
  return (
    <group>
      <mesh position={[-1.6, 1.55, 0.03]} castShadow>
        <boxGeometry args={[2.1, 3.1, 0.1]} />
        <meshStandardMaterial map={wood.map} normalMap={wood.normalMap} color="#3a2c19" roughness={0.92} />
      </mesh>
      <mesh position={[-1.6, 1.55, 0.1]}>
        <boxGeometry args={[0.06, 3, 0.04]} />
        <meshStandardMaterial color="#241f18" metalness={0.6} roughness={0.6} />
      </mesh>
      <mesh position={[1.7, 5.4, 0.55]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.075, 0.075, 1.2, 7]} />
        <meshStandardMaterial map={wood.map} color="#3d2f1c" roughness={0.92} />
      </mesh>
      <mesh position={[1.7, 4.9, 1.05]}>
        <cylinderGeometry args={[0.008, 0.008, 1.0, 5]} />
        <meshStandardMaterial color="#3a3226" roughness={0.98} />
      </mesh>
      <mesh position={[1.7, 4.3, 1.05]} castShadow>
        <torusGeometry args={[0.1, 0.03, 5, 10]} />
        <meshStandardMaterial color="#3f382c" roughness={0.9} />
      </mesh>
      <mesh position={[1.7, 3.4, 0.02]}>
        <planeGeometry args={[1.5, 1.9]} />
        <meshStandardMaterial color="#0b0a0e" roughness={1} />
      </mesh>
      <mesh position={[0, 0.06, 0.3]} receiveShadow>
        <boxGeometry args={[f.depth - 0.4, 0.12, 0.55]} />
        <meshStandardMaterial color={f.plinth} roughness={0.96} />
      </mesh>
    </group>
  )
}

/** Party wall given over entirely to bills, under a timber chhajja. */
function NoticeWall({ f }: { f: FacadeSpec }) {
  const wood = useSurface('wood', 3)
  return (
    <group>
      <mesh position={[0.25, AWNING_Y + 0.12, AWNING_OUT / 2]} castShadow receiveShadow>
        <boxGeometry args={[3.7, 0.15, AWNING_OUT]} />
        <meshStandardMaterial map={wood.map} normalMap={wood.normalMap} color="#382b1a" roughness={0.92} />
      </mesh>
      <mesh position={[-2.5, 1.15, 0.04]} castShadow>
        <boxGeometry args={[1.0, 2.2, 0.08]} />
        <meshStandardMaterial map={wood.map} normalMap={wood.normalMap} color="#3f3018" roughness={0.92} />
      </mesh>
      {[-0.35, 0.3].map((y) => (
        <mesh key={y} position={[-2.5, 1.3 + y, 0.1]} rotation={[0, 0, y > 0 ? 0.14 : -0.14]}>
          <boxGeometry args={[1.05, 0.09, 0.03]} />
          <meshStandardMaterial color="#2e2519" roughness={0.94} />
        </mesh>
      ))}
      <mesh position={[2.6, 2.5, 0.06]} castShadow>
        <boxGeometry args={[0.85, 1.3, 0.08]} />
        <meshStandardMaterial map={wood.map} normalMap={wood.normalMap} color="#2f2818" roughness={0.9} />
      </mesh>
      <SignBlocks position={[2.6, 2.5, 0.12]} width={0.72} band={TRICOLOR.green} seed={f.seed} tall />
      <mesh position={[0, 0.06, 0.32]} receiveShadow>
        <boxGeometry args={[f.depth - 0.6, 0.12, 0.6]} />
        <meshStandardMaterial color={f.plinth} roughness={0.96} />
      </mesh>
    </group>
  )
}

/**
 * Painted shop lettering, reduced to the shapes you actually read at night:
 * a headline rule with word blocks hung beneath it. No attempt at letterforms.
 */
function SignBlocks({
  position,
  width,
  band,
  seed,
  tall = false,
}: {
  position: [number, number, number]
  width: number
  band: string
  seed: number
  tall?: boolean
}) {
  const words = useMemo(() => {
    const r = rand(seed)
    const rows = tall ? 4 : 2
    const out: { y: number; x: number; w: number; h: number }[] = []
    for (let row = 0; row < rows; row++) {
      let x = -width / 2 + 0.04
      while (x < width / 2 - 0.1) {
        const w = 0.08 + r() * 0.16
        if (x + w > width / 2 - 0.04) break
        out.push({ y: (tall ? 0.42 : 0.1) - row * (tall ? 0.28 : 0.2), x: x + w / 2, w, h: 0.075 })
        x += w + 0.045
      }
    }
    return out
  }, [width, seed, tall])

  return (
    <group position={position}>
      {words.map((w, i) => (
        <mesh key={i} position={[w.x, w.y - 0.055, 0]}>
          <planeGeometry args={[w.w, w.h]} />
          <meshStandardMaterial color="#c2ae86" roughness={0.95} />
        </mesh>
      ))}
      {[...new Set(words.map((w) => w.y))].map((y) => (
        <mesh key={y} position={[0, y, 0.002]}>
          <planeGeometry args={[width - 0.08, 0.016]} />
          <meshStandardMaterial color={band} roughness={0.95} />
        </mesh>
      ))}
    </group>
  )
}

/** The lane that breaks the left terrace, running away into the dark. */
function CrossLane() {
  const plaster = useSurface('plaster', 8)
  return (
    <group>
      {[-0.3, 1.8].map((z) => (
        <mesh key={z} position={[-8.5, 4.4, z]} receiveShadow>
          <boxGeometry args={[8, 8.8, 0.3]} />
          <meshStandardMaterial map={plaster.map} normalMap={plaster.normalMap} normalScale={N_WALL} color="#3a352c" />
        </mesh>
      ))}
      <mesh position={[-12.6, 4.4, 0.75]} receiveShadow>
        <boxGeometry args={[0.4, 8.8, 2.4]} />
        <meshStandardMaterial map={plaster.map} normalMap={plaster.normalMap} color="#2e2a23" />
      </mesh>
      <mesh position={[-4.3, 6.6, 0.75]} castShadow>
        <boxGeometry args={[0.6, 1.2, 2.4]} />
        <meshStandardMaterial map={plaster.map} normalMap={plaster.normalMap} color="#38332b" />
      </mesh>
      {/* One window still burning at the far end of it */}
      <mesh position={[-12.36, 2.4, 0.6]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[0.8, 1.1]} />
        <meshStandardMaterial color="#7d5730" emissive="#ffab52" emissiveIntensity={2.6} roughness={0.5} />
      </mesh>
      <Puddle position={[-6.2, 0.022, 0.9]} scale={1.9} />
    </group>
  )
}

/** Silhouettes the lane runs into, kept flat and cheap: the fog eats them. */
function FarBlocks() {
  return (
    <group>
      {[
        { p: [-9.5, 8, -26] as [number, number, number], s: [10, 16, 12] as [number, number, number] },
        { p: [8.5, 6.5, -30] as [number, number, number], s: [12, 13, 10] as [number, number, number] },
        { p: [-2, 5.5, -38] as [number, number, number], s: [16, 11, 10] as [number, number, number] },
        { p: [0, 6, -19.5] as [number, number, number], s: [9, 12, 4] as [number, number, number] },
        { p: [14, 9, -20] as [number, number, number], s: [9, 18, 14] as [number, number, number] },
      ].map((b, i) => (
        <mesh key={i} position={b.p}>
          <boxGeometry args={b.s} />
          <meshStandardMaterial color="#0d0f14" roughness={1} />
        </mesh>
      ))}
    </group>
  )
}

/** The junction the player walked in from: a corner shop and a picket. */
function BehindSpawn() {
  const plaster = useSurface('plaster', 8)
  const wood = useSurface('wood', 3)

  return (
    <group>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 10, 6, 17.5]} receiveShadow>
          <boxGeometry args={[11, 12, 10]} />
          <meshStandardMaterial map={plaster.map} normalMap={plaster.normalMap} normalScale={N_WALL} color="#35312a" />
        </mesh>
      ))}
      <mesh position={[0, 7.5, 24]}>
        <boxGeometry args={[30, 15, 8]} />
        <meshStandardMaterial color="#181a20" roughness={1} />
      </mesh>

      <group position={[-4.5, 0, 14.6]}>
        <mesh position={[0, 1.4, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[3.0, 2.6]} />
          <meshStandardMaterial color="#7a5228" emissive="#e08a3c" emissiveIntensity={2.2} roughness={0.6} />
        </mesh>
        <pointLight position={[1.0, 1.8, 0]} color="#ff9f4e" intensity={9} distance={9} decay={2} />
        <mesh position={[0.55, 2.85, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
          <boxGeometry args={[3, 0.55, 0.09]} />
          <meshStandardMaterial map={wood.map} normalMap={wood.normalMap} color="#2f2517" />
        </mesh>
      </group>

      <group position={[1.2, 0, 14.6]} rotation={[0, 0.22, 0]}>
        {[0.34, 0.72].map((y) => (
          <mesh key={y} position={[0, y, 0]} castShadow>
            <boxGeometry args={[3.2, 0.12, 0.1]} />
            <meshStandardMaterial color="#5c5340" roughness={0.92} />
          </mesh>
        ))}
        {[-1.4, 1.4].map((x) => (
          <mesh key={x} position={[x, 0.5, 0]} rotation={[0.24, 0, 0]} castShadow>
            <boxGeometry args={[0.12, 1, 0.12]} />
            <meshStandardMaterial color="#4a412f" roughness={0.94} />
          </mesh>
        ))}
        <mesh position={[1.5, 0.9, 0.1]}>
          <sphereGeometry args={[0.075, 8, 8]} />
          <meshStandardMaterial color="#c2521f" emissive="#ff6a28" emissiveIntensity={2.4} />
        </mesh>
      </group>

      <Figure position={[-2.8, 0, 13.4]} rotation={2.9} scale={0.98} />
      <Figure position={[3.1, 0, 16.4]} rotation={3.3} scale={1} />
      <Thela position={[-2.2, 0, 17.6]} rotation={1.4} />
      <Puddle position={[0.4, 0.022, 13.8]} scale={2.3} />
    </group>
  )
}

/* ================= lighting ================= */

/**
 * A bracket gas lamp: a real spot light with drei's volumetric cone, tuned
 * so it makes a pool on the setts and dies within a few metres.
 */
function StreetLamp({
  position,
  side,
  shadows = false,
}: {
  position: [number, number, number]
  side: 1 | -1
  shadows?: boolean
}) {
  const glass = useRef<THREE.MeshStandardMaterial>(null)
  const spot = useRef<THREE.SpotLight>(null)
  const seed = useMemo(() => Math.random() * 6, [])

  useFrame((state) => {
    const t = state.clock.elapsedTime + seed
    const flicker = 1 + Math.sin(t * 9.3) * 0.045 + Math.sin(t * 2.1) * 0.06
    if (glass.current) glass.current.emissiveIntensity = 3.4 * flicker
    if (spot.current) spot.current.intensity = (shadows ? 30 : 21) * flicker
  })

  return (
    <group position={position}>
      <mesh castShadow>
        <boxGeometry args={[0.9, 0.06, 0.06]} />
        <meshStandardMaterial color="#1e1912" roughness={0.85} metalness={0.4} />
      </mesh>
      <mesh position={[-0.42 * side, -0.12, 0]} rotation={[0, 0, side * 0.7]} castShadow>
        <boxGeometry args={[0.42, 0.04, 0.04]} />
        <meshStandardMaterial color="#1e1912" roughness={0.85} metalness={0.4} />
      </mesh>
      <Sway amount={0.028} speed={0.58}>
        <group position={[-0.45 * side, -0.38, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.015, 0.015, 0.38, 6]} />
            <meshStandardMaterial color="#1e1912" metalness={0.6} roughness={0.62} />
          </mesh>
          <mesh position={[0, -0.34, 0]} castShadow>
            <boxGeometry args={[0.26, 0.1, 0.26]} />
            <meshStandardMaterial color="#211a12" metalness={0.55} roughness={0.5} />
          </mesh>
          <mesh position={[0, -0.55, 0]}>
            <boxGeometry args={[0.19, 0.26, 0.19]} />
            <meshStandardMaterial
              ref={glass}
              color="#4a3418"
              emissive="#ffab4a"
              emissiveIntensity={3.4}
              transparent
              opacity={0.9}
            />
          </mesh>
          <SpotLight
            ref={spot}
            position={[0, -0.56, 0]}
            target-position={[0, -4, 0]}
            color="#ffa857"
            intensity={shadows ? 30 : 21}
            distance={9}
            decay={2}
            angle={0.62}
            penumbra={0.92}
            attenuation={3.6}
            anglePower={6}
            radiusTop={0.09}
            radiusBottom={1.9}
            opacity={0.13}
            volumetric
            castShadow={shadows}
            shadow-mapSize={[1024, 1024]}
            shadow-bias={-0.0015}
          />
        </group>
      </Sway>
    </group>
  )
}

/* ================= street furniture ================= */

/** Chai stall: kettle on a coal stove, clay kulhads, glass jars, a bench. */
function ChaiStall({ position }: { position: [number, number, number] }) {
  const wood = useSurface('wood', 3)
  const metal = useSurface('metal', 2)
  const cloth = useSurface('cloth', 3)
  const coal = useRef<THREE.MeshStandardMaterial>(null)
  useFrame((state) => {
    if (coal.current) coal.current.emissiveIntensity = 2.2 + Math.sin(state.clock.elapsedTime * 2.6) * 0.5
  })

  const kulhads = useMemo(() => {
    const r = rand(7)
    return Array.from({ length: 12 }, (_, i) => ({
      p: [0.1 + (r() - 0.5) * 0.2, 1.11 + Math.floor(i / 6) * 0.09, -0.7 + (i % 6) * 0.19] as [number, number, number],
      s: 0.9 + r() * 0.2,
    }))
  }, [])

  return (
    <group position={position} rotation={[0, 0.1, 0]}>
      <mesh position={[0, 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.7, 1, 1.8]} />
        <meshStandardMaterial map={wood.map} normalMap={wood.normalMap} color="#3f2f1b" roughness={0.92} />
      </mesh>
      <mesh position={[0, 1.03, 0]} castShadow>
        <boxGeometry args={[0.82, 0.06, 1.94]} />
        <meshStandardMaterial map={wood.map} normalMap={wood.normalMap} color="#4a3820" roughness={0.9} />
      </mesh>
      {/* Coal stove */}
      <mesh position={[-0.05, 1.2, -0.6]} castShadow>
        <cylinderGeometry args={[0.2, 0.24, 0.3, 12]} />
        <meshStandardMaterial map={metal.map} normalMap={metal.normalMap} color="#2f2a23" metalness={0.6} roughness={0.68} />
      </mesh>
      <mesh position={[-0.05, 1.35, -0.6]}>
        <cylinderGeometry args={[0.15, 0.15, 0.03, 10]} />
        <meshStandardMaterial ref={coal} color="#7a2c10" emissive="#ff5a18" emissiveIntensity={2.2} roughness={0.9} />
      </mesh>
      {/* Kettle */}
      <mesh position={[-0.05, 1.5, -0.6]} castShadow>
        <cylinderGeometry args={[0.15, 0.18, 0.26, 12]} />
        <meshStandardMaterial map={metal.map} normalMap={metal.normalMap} color="#4d463c" metalness={0.85} roughness={0.42} />
      </mesh>
      <mesh position={[0.16, 1.5, -0.5]} rotation={[0, 0, -0.7]}>
        <cylinderGeometry args={[0.025, 0.035, 0.22, 7]} />
        <meshStandardMaterial color="#4d463c" metalness={0.85} roughness={0.42} />
      </mesh>
      <mesh position={[-0.05, 1.66, -0.6]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.1, 0.012, 4, 10]} />
        <meshStandardMaterial color="#3c362e" metalness={0.8} roughness={0.5} />
      </mesh>
      {/* Glass jars of biscuits */}
      {[0.55, 0.85].map((z) => (
        <mesh key={z} position={[-0.12, 1.19, z]} castShadow>
          <cylinderGeometry args={[0.11, 0.11, 0.26, 10]} />
          <meshStandardMaterial color="#5a5347" transparent opacity={0.5} roughness={0.22} metalness={0.15} />
        </mesh>
      ))}
      {/* Clay kulhads, stacked in rows */}
      <Instances limit={kulhads.length} range={kulhads.length} castShadow>
        <cylinderGeometry args={[0.042, 0.032, 0.075, 8]} />
        <meshStandardMaterial color="#6b4028" roughness={0.96} />
        {kulhads.map((k, i) => (
          <Instance key={i} position={k.p} scale={[k.s, k.s, k.s]} />
        ))}
      </Instances>
      {/* Rain sheet stretched over the counter */}
      <mesh position={[0.12, 2.16, 0]} rotation={[0, 0, -0.22]} castShadow>
        <boxGeometry args={[1.25, 0.035, 2.0]} />
        <meshStandardMaterial map={cloth.map} normalMap={cloth.normalMap} color="#4a3524" roughness={0.97} />
      </mesh>
      {[-0.85, 0.85].map((z) => (
        <mesh key={z} position={[0.4, 1.55, z]} castShadow>
          <cylinderGeometry args={[0.03, 0.03, 1.15, 6]} />
          <meshStandardMaterial map={wood.map} color="#3b2d1a" roughness={0.92} />
        </mesh>
      ))}
      <mesh position={[0.34, 0.24, 1.2]} castShadow receiveShadow>
        <boxGeometry args={[0.32, 0.08, 0.9]} />
        <meshStandardMaterial map={wood.map} normalMap={wood.normalMap} color="#41321d" roughness={0.94} />
      </mesh>
      <pointLight position={[0.2, 1.35, -0.5]} color="#ff8a34" intensity={2.4} distance={3.8} decay={2} />
    </group>
  )
}

/** Wooden thela: plank bed, spoked wheels, load under a tarpaulin. */
function Thela({ position, rotation = 0 }: { position: [number, number, number]; rotation?: number }) {
  const wood = useSurface('wood', 3)
  const cloth = useSurface('cloth', 3)
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      {[-0.42, -0.14, 0.14, 0.42].map((x) => (
        <mesh key={x} position={[x, 0.66, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.25, 0.06, 2.0]} />
          <meshStandardMaterial map={wood.map} normalMap={wood.normalMap} color="#4a3720" roughness={0.92} />
        </mesh>
      ))}
      <mesh position={[0, 0.6, 0]} castShadow>
        <boxGeometry args={[1.16, 0.09, 0.14]} />
        <meshStandardMaterial map={wood.map} color="#3d2e1a" roughness={0.92} />
      </mesh>
      {[-0.56, 0.56].map((x) => (
        <group key={x} position={[x, 0.4, 0.15]} rotation={[0, 0, Math.PI / 2]}>
          <mesh castShadow>
            <torusGeometry args={[0.38, 0.048, 6, 18]} />
            <meshStandardMaterial color="#33281a" roughness={0.92} />
          </mesh>
          {[0, 1, 2, 3].map((i) => (
            <mesh key={i} rotation={[0, 0, (i * Math.PI) / 4]}>
              <boxGeometry args={[0.74, 0.035, 0.035]} />
              <meshStandardMaterial color="#3a2d1c" roughness={0.92} />
            </mesh>
          ))}
        </group>
      ))}
      {[-0.36, 0.36].map((x) => (
        <mesh key={x} position={[x, 0.52, -1.3]} rotation={[0.28, 0, 0]} castShadow>
          <cylinderGeometry args={[0.04, 0.04, 1.3, 6]} />
          <meshStandardMaterial map={wood.map} color="#42321d" roughness={0.92} />
        </mesh>
      ))}
      <mesh position={[0, 0.86, 0.25]} rotation={[0, 0.28, 0]} castShadow>
        <boxGeometry args={[0.9, 0.34, 1.0]} />
        <meshStandardMaterial map={cloth.map} normalMap={cloth.normalMap} color="#4b4231" roughness={0.97} />
      </mesh>
    </group>
  )
}

/** Cast-iron public tap standing in the water it has spilled for years. */
function HandPump({ position }: { position: [number, number, number] }) {
  const metal = useSurface('metal', 2)
  return (
    <group position={position}>
      <mesh position={[0, 0.08, 0]} receiveShadow>
        <cylinderGeometry args={[0.42, 0.46, 0.16, 12]} />
        <meshStandardMaterial color="#3b3730" roughness={0.94} />
      </mesh>
      <mesh position={[0, 0.17, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.35, 20]} />
        <meshStandardMaterial color="#20262c" roughness={0.14} metalness={0.5} />
      </mesh>
      <mesh position={[0, 0.62, 0]} castShadow>
        <cylinderGeometry args={[0.075, 0.1, 0.9, 10]} />
        <meshStandardMaterial map={metal.map} normalMap={metal.normalMap} color="#2e2a24" metalness={0.72} roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.1, 0]} castShadow>
        <boxGeometry args={[0.16, 0.24, 0.16]} />
        <meshStandardMaterial color="#332e27" metalness={0.7} roughness={0.6} />
      </mesh>
      <mesh position={[0.16, 1.02, 0]} rotation={[0, 0, -1.15]} castShadow>
        <cylinderGeometry args={[0.035, 0.045, 0.3, 8]} />
        <meshStandardMaterial color="#332e27" metalness={0.72} roughness={0.58} />
      </mesh>
      <mesh position={[-0.22, 1.28, 0]} rotation={[0, 0, 0.42]} castShadow>
        <boxGeometry args={[0.62, 0.05, 0.06]} />
        <meshStandardMaterial color="#38322a" metalness={0.72} roughness={0.55} />
      </mesh>
      <mesh position={[0.3, 0.16, 0.05]} castShadow>
        <sphereGeometry args={[0.15, 10, 8]} />
        <meshStandardMaterial color="#5f5a4c" metalness={0.75} roughness={0.4} />
      </mesh>
    </group>
  )
}

/** A charpai stood on its end against the wall for the night. */
function Charpai({ position, side }: { position: [number, number, number]; side: 1 | -1 }) {
  const wood = useSurface('wood', 3)
  const cloth = useSurface('cloth', 3)
  return (
    <group position={position} rotation={[0, wallYaw(side), 0]}>
      {/* leans back into the wall whichever side of the lane it stands on */}
      <group rotation={[-0.14, 0, 0]}>
        {[-0.42, 0.42].map((x) => (
          <mesh key={x} position={[x, 0.95, 0]} castShadow>
            <boxGeometry args={[0.08, 1.9, 0.08]} />
            <meshStandardMaterial map={wood.map} normalMap={wood.normalMap} color="#42331d" roughness={0.92} />
          </mesh>
        ))}
        {[0.08, 1.86].map((y) => (
          <mesh key={y} position={[0, y, 0]} castShadow>
            <boxGeometry args={[0.92, 0.08, 0.08]} />
            <meshStandardMaterial map={wood.map} normalMap={wood.normalMap} color="#42331d" roughness={0.92} />
          </mesh>
        ))}
        <mesh position={[0, 0.97, -0.01]}>
          <planeGeometry args={[0.82, 1.74]} />
          <meshStandardMaterial
            map={cloth.map}
            normalMap={cloth.normalMap}
            normalScale={N_MED}
            color="#6b5f45"
            roughness={0.98}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>
    </group>
  )
}

/** A niche shrine cut into the godown wall, one diya still alight. */
function Shrine({ position, side }: { position: [number, number, number]; side: 1 | -1 }) {
  const flame = useRef<THREE.PointLight>(null)
  const marigolds = useMemo(() => {
    const r = rand(3)
    return Array.from({ length: 22 }, (_, i) => ({
      p: [0, 1.42 - Math.sin((i / 21) * Math.PI) * 0.16, -0.28 + (i / 21) * 0.56] as [number, number, number],
      s: 0.8 + r() * 0.5,
      c: r() < 0.35 ? '#8a3a10' : '#a85c14',
    }))
  }, [])
  useFrame((state) => {
    if (flame.current) flame.current.intensity = 1.5 + Math.sin(state.clock.elapsedTime * 7.3) * 0.35
  })
  return (
    <group position={position} rotation={[0, wallYaw(side), 0]}>
      <mesh position={[0, 0.95, -0.16]}>
        <boxGeometry args={[0.72, 1.1, 0.34]} />
        <meshStandardMaterial color="#0a0908" roughness={1} />
      </mesh>
      <mesh position={[0, 1.5, -0.12]} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[0.36, 0.07, 5, 12, Math.PI]} />
        <meshStandardMaterial color="#4b4133" roughness={0.94} />
      </mesh>
      <mesh position={[0, 0.4, 0.02]} receiveShadow>
        <boxGeometry args={[0.86, 0.12, 0.4]} />
        <meshStandardMaterial color="#4b4133" roughness={0.94} />
      </mesh>
      <mesh position={[0, 1.92, 0.06]} castShadow>
        <boxGeometry args={[0.96, 0.1, 0.5]} />
        <meshStandardMaterial color="#453b2e" roughness={0.94} />
      </mesh>
      <mesh position={[0, 0.74, -0.16]} castShadow>
        <cylinderGeometry args={[0.1, 0.13, 0.42, 8]} />
        <meshStandardMaterial color="#5c4a2a" roughness={0.85} metalness={0.3} />
      </mesh>
      <mesh position={[0, 0.53, 0.09]}>
        <cylinderGeometry args={[0.055, 0.04, 0.035, 8]} />
        <meshStandardMaterial color="#8a5a22" emissive="#ff9a3a" emissiveIntensity={2.6} roughness={0.8} />
      </mesh>
      <pointLight ref={flame} position={[0, 0.62, 0.12]} color="#ff9436" intensity={1.5} distance={2.8} decay={2} />
      <Instances limit={marigolds.length} range={marigolds.length}>
        <sphereGeometry args={[0.028, 6, 5]} />
        <meshStandardMaterial roughness={0.95} />
        {marigolds.map((m, i) => (
          <Instance key={i} position={m.p} scale={[m.s, m.s, m.s]} color={m.c} />
        ))}
      </Instances>
    </group>
  )
}

/** Cycle rickshaw parked with its hood up against the rain. */
function CycleRickshaw({ position, rotation = 0 }: { position: [number, number, number]; rotation?: number }) {
  const metal = useSurface('metal', 2)
  const cloth = useSurface('cloth', 3)
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      {[[-0.44, 0.62] as const, [0.44, 0.62] as const, [0, -0.95] as const].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.34, z]} rotation={[0, Math.PI / 2, 0]} castShadow>
          <torusGeometry args={[0.33, 0.026, 6, 20]} />
          <meshStandardMaterial color="#1a1712" metalness={0.55} roughness={0.65} />
        </mesh>
      ))}
      <mesh position={[0, 0.62, 0.55]} castShadow receiveShadow>
        <boxGeometry args={[0.92, 0.1, 0.8]} />
        <meshStandardMaterial map={cloth.map} normalMap={cloth.normalMap} color="#3d2a1c" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.95, 0.94]} castShadow>
        <boxGeometry args={[0.9, 0.6, 0.09]} />
        <meshStandardMaterial map={cloth.map} normalMap={cloth.normalMap} color="#38271a" roughness={0.96} />
      </mesh>
      <mesh position={[0, 1.12, 0.7]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.52, 0.52, 0.92, 10, 1, true, 0, Math.PI * 0.62]} />
        <meshStandardMaterial
          map={cloth.map}
          normalMap={cloth.normalMap}
          color="#23201a"
          roughness={0.97}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[0, 0.66, -0.3]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.022, 0.022, 1.4, 6]} />
        <meshStandardMaterial map={metal.map} color="#2c2822" metalness={0.7} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.78, -0.85]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.018, 0.018, 0.5, 6]} />
        <meshStandardMaterial color="#2c2822" metalness={0.7} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.68, -0.55]} castShadow>
        <boxGeometry args={[0.1, 0.05, 0.2]} />
        <meshStandardMaterial color="#1c1811" roughness={0.9} />
      </mesh>
      <mesh position={[0.2, 0.72, -0.82]}>
        <sphereGeometry args={[0.05, 8, 8]} />
        <meshStandardMaterial color="#6a5c3c" metalness={0.85} roughness={0.35} />
      </mesh>
    </group>
  )
}

function Postbox({ position }: { position: [number, number, number] }) {
  const metal = useSurface('metal', 2)
  return (
    <group position={position}>
      <mesh position={[0, 0.06, 0]} receiveShadow>
        <cylinderGeometry args={[0.32, 0.34, 0.12, 12]} />
        <meshStandardMaterial color="#3a352c" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.66, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.26, 0.28, 1.1, 14]} />
        <meshStandardMaterial map={metal.map} normalMap={metal.normalMap} color="#5c2018" metalness={0.4} roughness={0.72} />
      </mesh>
      <mesh position={[0, 1.24, 0]} castShadow>
        <sphereGeometry args={[0.27, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#4e1c14" metalness={0.4} roughness={0.7} />
      </mesh>
      <mesh position={[-0.26, 0.98, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[0.28, 0.05]} />
        <meshStandardMaterial color="#0a0806" roughness={1} />
      </mesh>
      <mesh position={[-0.25, 0.5, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[0.22, 0.16]} />
        <meshStandardMaterial color="#8a8168" roughness={0.96} />
      </mesh>
    </group>
  )
}

function Bicycle({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation={[0, -0.12, 0.14]}>
      {[-0.5, 0.5].map((z) => (
        <mesh key={z} position={[0, 0.34, z]} rotation={[0, Math.PI / 2, 0]} castShadow>
          <torusGeometry args={[0.33, 0.022, 6, 20]} />
          <meshStandardMaterial color="#1a1712" metalness={0.55} roughness={0.65} />
        </mesh>
      ))}
      <mesh position={[0, 0.5, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.02, 0.02, 0.95, 6]} />
        <meshStandardMaterial color="#2f2921" metalness={0.7} roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.62, -0.4]} castShadow>
        <boxGeometry args={[0.1, 0.05, 0.22]} />
        <meshStandardMaterial color="#1e1811" roughness={0.88} />
      </mesh>
      <mesh position={[0, 0.72, 0.42]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.017, 0.017, 0.44, 6]} />
        <meshStandardMaterial color="#2f2921" metalness={0.7} roughness={0.55} />
      </mesh>
    </group>
  )
}

function Crate({
  position,
  rotation = 0,
  scale = 1,
}: {
  position: [number, number, number]
  rotation?: number
  scale?: number
}) {
  const wood = useSurface('wood', 1)
  return (
    <mesh position={position} rotation={[0, rotation, 0]} scale={scale} castShadow receiveShadow>
      <boxGeometry args={[0.64, 0.62, 0.64]} />
      <meshStandardMaterial
        map={wood.map}
        normalMap={wood.normalMap}
        roughnessMap={wood.roughnessMap}
        color="#4b3a22"
      />
    </mesh>
  )
}

function Barrel({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const metal = useSurface('metal', 2)
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.44, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.3, 0.3, 0.88, 14]} />
        <meshStandardMaterial map={metal.map} normalMap={metal.normalMap} color="#3d3a30" metalness={0.6} roughness={0.68} />
      </mesh>
      {[0.24, 0.64].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <cylinderGeometry args={[0.315, 0.315, 0.05, 14]} />
          <meshStandardMaterial color="#332f27" metalness={0.65} roughness={0.6} />
        </mesh>
      ))}
    </group>
  )
}

function Sack({
  position,
  rotation = 0,
  scale = 1,
}: {
  position: [number, number, number]
  rotation?: number
  scale?: number
}) {
  const cloth = useSurface('cloth', 3)
  return (
    <group position={position} rotation={[0, rotation, 0]} scale={scale}>
      <mesh castShadow receiveShadow scale={[1, 0.85, 1]}>
        <sphereGeometry args={[0.3, 10, 8]} />
        <meshStandardMaterial map={cloth.map} normalMap={cloth.normalMap} normalScale={N_MED} color="#5e5540" roughness={0.98} />
      </mesh>
      <mesh position={[0, 0.28, 0]} rotation={[0.2, 0.4, 0.3]} castShadow>
        <cylinderGeometry args={[0.06, 0.11, 0.18, 7]} />
        <meshStandardMaterial map={cloth.map} color="#544c3a" roughness={0.98} />
      </mesh>
    </group>
  )
}

/** Brass and steel water vessels left by the tap. */
function Vessels({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.16, 0]} castShadow receiveShadow scale={[1, 0.86, 1]}>
        <sphereGeometry args={[0.18, 12, 10]} />
        <meshStandardMaterial color="#6b5326" metalness={0.85} roughness={0.38} />
      </mesh>
      <mesh position={[0, 0.3, 0]}>
        <cylinderGeometry args={[0.075, 0.1, 0.07, 10]} />
        <meshStandardMaterial color="#6b5326" metalness={0.85} roughness={0.36} />
      </mesh>
      <mesh position={[0.34, 0.13, 0.14]} castShadow receiveShadow>
        <cylinderGeometry args={[0.13, 0.11, 0.26, 12]} />
        <meshStandardMaterial color="#4e4b45" metalness={0.8} roughness={0.34} />
      </mesh>
      <mesh position={[-0.3, 0.07, 0.2]} rotation={[Math.PI / 2, 0, 0.4]} castShadow>
        <cylinderGeometry args={[0.15, 0.15, 0.07, 12]} />
        <meshStandardMaterial color="#514c42" metalness={0.78} roughness={0.4} />
      </mesh>
    </group>
  )
}

function RopeCoil({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation={[Math.PI / 2, 0, 0]}>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[0, 0, -i * 0.055]} castShadow>
          <torusGeometry args={[0.22 - i * 0.03, 0.028, 5, 14]} />
          <meshStandardMaterial color="#5a4f36" roughness={0.99} />
        </mesh>
      ))}
    </group>
  )
}

function BananaBundle({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation={[0, 0.5, -0.26]}>
      {[-0.09, 0, 0.09].map((x, i) => (
        <mesh key={x} position={[x, 0, i * 0.03]} rotation={[0, 0, i * 0.06 - 0.06]} castShadow>
          <boxGeometry args={[0.16, 0.9, 0.02]} />
          <meshStandardMaterial color="#26361f" roughness={0.9} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <mesh position={[0, 0.1, 0.04]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.15, 0.018, 4, 10]} />
        <meshStandardMaterial color="#4f452e" roughness={0.98} />
      </mesh>
    </group>
  )
}

function PotStack({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[i * 0.02, 0.18 + i * 0.3, 0]} castShadow receiveShadow scale={[1, 0.9, 1]}>
          <sphereGeometry args={[0.21 - i * 0.02, 12, 9]} />
          <meshStandardMaterial color="#5e3520" roughness={0.96} />
        </mesh>
      ))}
    </group>
  )
}

/** Hurricane lantern hung off a hook, swinging a little. */
function HangingLantern({ position, withLight = false }: { position: [number, number, number]; withLight?: boolean }) {
  const glass = useRef<THREE.MeshStandardMaterial>(null)
  const seed = useMemo(() => Math.random() * 5, [])
  useFrame((state) => {
    if (glass.current) glass.current.emissiveIntensity = 2.6 + Math.sin(state.clock.elapsedTime * 5.4 + seed) * 0.4
  })
  return (
    <group position={position}>
      <mesh position={[0, 0.14, 0]}>
        <cylinderGeometry args={[0.008, 0.008, 0.28, 5]} />
        <meshStandardMaterial color="#241f18" metalness={0.6} roughness={0.6} />
      </mesh>
      <Sway amount={0.05} speed={0.72}>
        <mesh position={[0, -0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.045, 0.008, 4, 9]} />
          <meshStandardMaterial color="#2b251c" metalness={0.7} roughness={0.55} />
        </mesh>
        <mesh position={[0, -0.14, 0]}>
          <cylinderGeometry args={[0.075, 0.065, 0.16, 9]} />
          <meshStandardMaterial
            ref={glass}
            color="#5a3d18"
            emissive="#ff9c3c"
            emissiveIntensity={2.6}
            transparent
            opacity={0.88}
          />
        </mesh>
        <mesh position={[0, -0.25, 0]}>
          <cylinderGeometry args={[0.085, 0.07, 0.07, 9]} />
          <meshStandardMaterial color="#2b251c" metalness={0.65} roughness={0.6} />
        </mesh>
        {withLight && <pointLight position={[0, -0.16, 0]} color="#ff9c46" intensity={1.6} distance={3.4} decay={2} />}
      </Sway>
    </group>
  )
}

/* ================= incidental detail ================= */

/** Loose setts and broken brick kicked to the edges of the lane. */
function Rubble() {
  const items = useMemo(() => {
    const r = rand(101)
    return Array.from({ length: 46 }, () => {
      const side = r() < 0.5 ? -1 : 1
      const s = 0.05 + r() * 0.09
      return {
        p: [side * (2.85 + r() * 0.9), s * 0.4, -13 + r() * 27] as [number, number, number],
        rot: [r() * 3, r() * 3, r() * 3] as [number, number, number],
        s: [s, s * 0.6, s * (0.7 + r() * 0.6)] as [number, number, number],
        c: r() < 0.35 ? '#3a2c22' : '#3f3c36',
      }
    })
  }, [])
  const stone = useSurface('cobble', 4)
  return (
    <Instances limit={items.length} range={items.length} castShadow receiveShadow>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial map={stone.map} normalMap={stone.normalMap} roughness={0.95} />
      {items.map((it, i) => (
        <Instance key={i} position={it.p} rotation={it.rot} scale={it.s} color={it.c} />
      ))}
    </Instances>
  )
}

function Pole({ position, mirrored = false }: { position: [number, number, number]; mirrored?: boolean }) {
  const wood = useSurface('wood', 3)
  const s = mirrored ? -1 : 1
  return (
    <group position={position}>
      <mesh position={[0, 3, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.14, 6, 8]} />
        <meshStandardMaterial map={wood.map} normalMap={wood.normalMap} color="#332818" roughness={0.94} />
      </mesh>
      <mesh position={[0.1 * s, 5.3, 0]} castShadow>
        <boxGeometry args={[0.7, 0.07, 0.07]} />
        <meshStandardMaterial color="#2c2418" roughness={0.92} />
      </mesh>
      <mesh position={[0.1 * s, 4.85, 0]} castShadow>
        <boxGeometry args={[0.5, 0.06, 0.06]} />
        <meshStandardMaterial color="#2c2418" roughness={0.92} />
      </mesh>
      {[-0.2, 0.2].map((o) => (
        <mesh key={o} position={[0.1 * s + o, 5.38, 0]}>
          <cylinderGeometry args={[0.028, 0.028, 0.085, 6]} />
          <meshStandardMaterial color="#6b7a86" roughness={0.4} />
        </mesh>
      ))}
    </group>
  )
}

function Wire({
  from,
  to,
  sag = 0.85,
}: {
  from: [number, number, number]
  to: [number, number, number]
  sag?: number
}) {
  const curve = useMemo(() => {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    const pts = Array.from({ length: 16 }, (_, i) => {
      const t = i / 15
      const p = a.clone().lerp(b, t)
      p.y -= Math.sin(t * Math.PI) * sag
      return p
    })
    return new THREE.CatmullRomCurve3(pts)
  }, [from, to, sag])
  return (
    <mesh raycast={() => null}>
      <tubeGeometry args={[curve, 18, 0.011, 4, false]} />
      <meshStandardMaterial color="#14120e" roughness={0.95} />
    </mesh>
  )
}

function Laundry({ y, z, cloth }: { y: number; z: number; cloth: ReturnType<typeof useSurface> }) {
  const group = useRef<THREE.Group>(null)
  const items = useMemo(
    () =>
      Array.from({ length: 6 }, (_, i) => ({
        x: -2.8 + i * 1.15,
        w: 0.5 + (i % 3) * 0.12,
        h: 0.7 + (i % 2) * 0.28,
        color: ['#6b6759', '#5d6a5c', '#6e6252', '#5b544a'][i % 4],
      })),
    [],
  )
  useFrame((state) => {
    const t = state.clock.elapsedTime
    group.current?.children.forEach((c, i) => {
      c.rotation.z = Math.sin(t * 1.1 + i * 0.7) * 0.09
    })
  })
  return (
    <group position={[0, y, z]}>
      <mesh raycast={() => null}>
        <boxGeometry args={[8.6, 0.012, 0.012]} />
        <meshStandardMaterial color="#1d1a13" />
      </mesh>
      <group ref={group}>
        {items.map((it, i) => (
          <mesh key={i} position={[it.x, -it.h / 2, 0]} castShadow>
            <planeGeometry args={[it.w, it.h]} />
            <meshStandardMaterial
              color={it.color}
              map={cloth.map}
              normalMap={cloth.normalMap}
              roughness={0.97}
              side={THREE.DoubleSide}
            />
          </mesh>
        ))}
      </group>
    </group>
  )
}

/** A person standing still in the dark. Read as presence, not as a character. */
function Figure({
  position,
  rotation = 0,
  scale = 1,
}: {
  position: [number, number, number]
  rotation?: number
  scale?: number
}) {
  return (
    <group position={position} rotation={[0, rotation, 0]} scale={scale}>
      <mesh position={[0, 0.55, 0]} castShadow>
        <capsuleGeometry args={[0.16, 0.6, 3, 8]} />
        <meshStandardMaterial color="#100e0b" roughness={0.96} />
      </mesh>
      <mesh position={[0, 1.12, 0]} castShadow>
        <capsuleGeometry args={[0.19, 0.42, 3, 8]} />
        <meshStandardMaterial color="#14110d" roughness={0.96} />
      </mesh>
      <mesh position={[0, 1.5, 0]} castShadow>
        <sphereGeometry args={[0.115, 10, 8]} />
        <meshStandardMaterial color="#1b150f" roughness={0.96} />
      </mesh>
      <mesh position={[0, 1.59, 0]} rotation={[0.1, 0, 0]} castShadow>
        <cylinderGeometry args={[0.125, 0.125, 0.05, 10]} />
        <meshStandardMaterial color="#221a12" roughness={0.96} />
      </mesh>
    </group>
  )
}

function StrayDog({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation={[0, 0.7, 0]} scale={0.62}>
      <mesh position={[0, 0.42, 0]} castShadow>
        <capsuleGeometry args={[0.16, 0.44, 3, 7]} />
        <meshStandardMaterial color="#1e1811" roughness={0.96} />
      </mesh>
      <mesh position={[0, 0.62, 0.34]} castShadow>
        <sphereGeometry args={[0.14, 8, 7]} />
        <meshStandardMaterial color="#221a12" roughness={0.96} />
      </mesh>
      {[-0.12, 0.12].map((x) =>
        [-0.2, 0.22].map((z) => (
          <mesh key={`${x}-${z}`} position={[x, 0.16, z]} castShadow>
            <cylinderGeometry args={[0.035, 0.03, 0.34, 5]} />
            <meshStandardMaterial color="#1b150f" roughness={0.96} />
          </mesh>
        )),
      )}
      <mesh position={[0, 0.56, -0.32]} rotation={[0.7, 0, 0]} castShadow>
        <cylinderGeometry args={[0.02, 0.03, 0.3, 5]} />
        <meshStandardMaterial color="#1b150f" roughness={0.96} />
      </mesh>
    </group>
  )
}

/** Someone's kite, stuck on the telephone wire since the last festival. */
function Kite({ position }: { position: [number, number, number] }) {
  const g = useRef<THREE.Group>(null)
  useFrame((state) => {
    if (g.current) g.current.rotation.z = Math.sin(state.clock.elapsedTime * 1.6) * 0.22
  })
  return (
    <group ref={g} position={position}>
      <mesh rotation={[0, 0, Math.PI / 4]}>
        <planeGeometry args={[0.32, 0.32]} />
        <meshStandardMaterial color="#8d5218" roughness={0.92} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, -0.32, 0]}>
        <cylinderGeometry args={[0.004, 0.004, 0.46, 4]} />
        <meshStandardMaterial color="#6f6754" roughness={0.98} />
      </mesh>
    </group>
  )
}

/** Chalk squares a child drew before the curfew. */
function Hopscotch({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation={[-Math.PI / 2, 0, 0.3]}>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} position={[i % 2 === 0 ? 0 : 0.02, i * 0.46, 0]} raycast={() => null}>
          <ringGeometry args={[0.2, 0.215, 4]} />
          <meshBasicMaterial color="#8f8a7a" transparent opacity={0.09} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  )
}

function Puddle({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const cobble = useSurface('cobble', 4)
  const normal = useMemo(() => {
    const t = cobble.normalMap.clone()
    t.needsUpdate = true
    return t
  }, [cobble])
  const offset = useMemo(() => Math.random() * 10, [])
  useFrame((state) => {
    const t = state.clock.elapsedTime + offset
    normal.offset.set(Math.sin(t * 0.22) * 0.02, t * 0.012)
  })
  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]} scale={[scale, scale * 0.7, scale]} receiveShadow>
      <circleGeometry args={[0.95, 24]} />
      <meshStandardMaterial
        color="#1d242e"
        roughness={0.1}
        metalness={0.55}
        envMapIntensity={1.4}
        normalMap={normal}
        normalScale={N_WET}
        transparent
        opacity={0.92}
      />
    </mesh>
  )
}
