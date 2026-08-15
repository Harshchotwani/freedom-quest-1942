import { Suspense, useEffect, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Environment, Lightformer, PerformanceMonitor, Preload } from '@react-three/drei'
import { Bloom, ChromaticAberration, EffectComposer, Noise, ToneMapping, Vignette } from '@react-three/postprocessing'
import { BlendFunction, ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { AlleyScene } from './AlleyScene'
import { PressScene } from './PressScene'
import { VaultScene } from './VaultScene'
import { SceneLoader } from '../components/SceneLoader'
import { HeldPage } from './HeldPage'
import { NearestTracker } from './Hotspot'
import { Player, type Bounds, type DemoStep } from './Player'
import { input } from './input'
import { clearAll, subscribe, triggerCurrent } from './interaction'
import { clearColliders } from './collision'
import { cancelPickup } from './pickup'

export type RoomId = 'alley' | 'press' | 'vault'

export type HotspotId = 'letter' | 'meeting' | 'stamp' | 'press' | 'stack' | 'quit' | 'voices' | 'locked'

type Props = {
  room: RoomId
  demo: boolean
  /** True while a document is open, so the world stops taking input. */
  locked?: boolean
  focus?: HotspotId | null
  onHotspot: (id: HotspotId) => void
  flags: {
    letterDone: boolean
    meetingDone: boolean
    stampDone: boolean
    solved: boolean
    unlocked: boolean
    opened: string[]
  }
}

const SETUP: Record<RoomId, { spawn: [number, number, number]; yaw: number; bounds: Bounds; demoPath: DemoStep[] }> = {
  alley: {
    spawn: [0.6, 1.62, 11],
    yaw: 0,
    bounds: { minX: -3.2, maxX: 3.2, minZ: -13, maxZ: 13 },
    demoPath: [
      { pos: [0.6, 1.62, 9.4], look: [-3.4, 1.4, 3.4], hold: 4 },
      { pos: [-0.4, 1.6, 4.6], look: [-1.05, 0.3, 2.1], hold: 4 },
      { pos: [0.2, 1.6, 0.8], look: [3.5, 1.6, -2.2], hold: 4.5 },
      { pos: [1.4, 1.62, -1.6], look: [-3.95, 2, 4.2], hold: 4 },
      { pos: [0.4, 1.62, -5], look: [0, 3, -20], hold: 4 },
    ],
  },
  press: {
    spawn: [2.2, 1.6, 4.4],
    yaw: 0.3,
    // The room's own colliders stop the player at the walls; these bounds only
    // need to cover the cellar's full footprint.
    bounds: { minX: -7.9, maxX: 7.9, minZ: -5.85, maxZ: 5.85 },
    demoPath: [
      { pos: [1.8, 1.6, 3.6], look: [-1.4, 1.3, -0.4], hold: 4.5 },
      { pos: [0.4, 1.55, 1.4], look: [2.7, 0.8, -1.2], hold: 4 },
      { pos: [2.4, 1.6, 1.8], look: [4.2, 1, 1.8], hold: 4 },
    ],
  },
  vault: {
    spawn: [0, 1.6, 5],
    yaw: 0,
    // The hall runs from z 6.4 to −11.4; the far end used to be fenced off.
    bounds: { minX: -5.3, maxX: 5.3, minZ: -10.8, maxZ: 6.1 },
    demoPath: [
      { pos: [0, 1.6, 3.6], look: [0, 1.8, -6], hold: 4.5 },
      { pos: [-1.4, 1.58, 1.4], look: [-5, 2.2, 0.6], hold: 4 },
      { pos: [0.9, 1.6, 1.2], look: [1.0, 1.1, -1], hold: 4 },
      { pos: [0.2, 1.6, -4.4], look: [-4.6, 2.1, -6.4], hold: 4 },
      { pos: [-0.6, 1.6, -8.2], look: [0, 2.6, -12], hold: 4 },
    ],
  },
}

export function World({ room, demo, locked = false, focus = null, onHotspot, flags }: Props) {
  const setup = SETUP[room]
  const [degraded, setDegraded] = useState(false)
  const [painted, setPainted] = useState(false)

  useEffect(() => {
    setPainted(false)
  }, [room])

  // Each room publishes its own colliders on mount; drop the previous set
  // first so nothing invisible is left standing in the new space.
  useEffect(
    () => () => {
      clearColliders()
      cancelPickup()
    },
    [room],
  )

  return (
    <div className="fixed inset-0 z-0">
      <Canvas
        shadows
        dpr={degraded ? 1 : [1, 1.75]}
        gl={{
          antialias: true,
          toneMapping: THREE.NoToneMapping,
          powerPreference: 'high-performance',
        }}
        camera={{ fov: 62, near: 0.05, far: 90, position: setup.spawn }}
        onCreated={({ gl }) => {
          gl.shadowMap.type = THREE.PCFSoftShadowMap
        }}
      >
        <PerformanceMonitor onDecline={() => setDegraded(true)} />
        <Suspense fallback={null}>
          {/* Night, blackout, rain. Ambient exists only to keep shadow detail
              from crushing to pure black — everything else is a practical. */}
          <ambientLight intensity={room === 'alley' ? 0.16 : 0.12} color={room === 'alley' ? '#5b6c8c' : '#8a7047'} />
          <hemisphereLight args={['#33445f', '#0d0a07', room === 'alley' ? 0.42 : 0.2]} />
          {room === 'alley' && (
            <directionalLight
              position={[-6, 14, 6]}
              intensity={0.5}
              color="#8ea4cc"
              castShadow
              shadow-mapSize={[2048, 2048]}
              shadow-camera-left={-16}
              shadow-camera-right={16}
              shadow-camera-top={16}
              shadow-camera-bottom={-16}
              shadow-camera-far={60}
              shadow-bias={-0.0014}
            />
          )}

          <Environment resolution={128} frames={1} background={false}>
            <Lightformer form="rect" intensity={room === 'alley' ? 0.35 : 0.22} color="#ffcf8f" scale={[6, 3, 1]} position={[0, 4, -6]} />
            <Lightformer form="circle" intensity={room === 'alley' ? 0.5 : 0.2} color="#7f95c4" scale={[9, 9, 1]} position={[-6, 9, 3]} />
            <Lightformer form="rect" intensity={0.2} color="#c98a45" scale={[8, 2, 1]} position={[5, 2, 4]} />
          </Environment>

          {room === 'alley' && (
            <AlleyScene
              onSelect={onHotspot}
              letterDone={flags.letterDone}
              meetingDone={flags.meetingDone}
              stampDone={flags.stampDone}
              focus={focus}
            />
          )}
          {room === 'press' && <PressScene onSelect={onHotspot} solved={flags.solved} focus={focus} />}
          {room === 'vault' && (
            <VaultScene onSelect={onHotspot} unlocked={flags.unlocked} opened={flags.opened} focus={focus} />
          )}

          <Player
            spawn={setup.spawn}
            yaw={setup.yaw}
            bounds={setup.bounds}
            demo={demo}
            demoPath={setup.demoPath}
            frozen={locked}
          />
          <NearestTracker />
          <HeldPage />
          <FirstPaint onReady={() => setPainted(true)} />
          <Preload all />
        </Suspense>

        <EffectComposer multisampling={degraded ? 0 : 4}>
          <Bloom mipmapBlur intensity={0.55} luminanceThreshold={0.72} luminanceSmoothing={0.24} radius={0.66} />
          <ChromaticAberration offset={new THREE.Vector2(0.00018, 0.00024)} />
          <Vignette offset={0.32} darkness={0.6} blendFunction={BlendFunction.NORMAL} />
          <Noise opacity={0.04} blendFunction={BlendFunction.OVERLAY} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      </Canvas>
      <SceneLoader painted={painted} />
      {!demo && !locked && painted && <LookCue />}
      {!demo && !locked && <TouchStick />}
      {!demo && !locked && <InteractPrompt />}
      {!demo && !locked && <Reticle />}
    </div>
  )
}

function FirstPaint({ onReady }: { onReady: () => void }) {
  const done = useRef(false)
  useFrame(() => {
    if (done.current) return
    done.current = true
    requestAnimationFrame(() => onReady())
  })
  return null
}

function LookCue() {
  const [locked, setLocked] = useState(false)
  useEffect(() => {
    const sync = () => setLocked(Boolean(document.pointerLockElement))
    sync()
    document.addEventListener('pointerlockchange', sync)
    return () => document.removeEventListener('pointerlockchange', sync)
  }, [])
  if (locked) return null
  return <p className="look-cue">Click the scene to look around · Esc releases the mouse</p>
}

/** A small aiming mark so the centre of the screen means something. */
function Reticle() {
  return <span className="reticle" aria-hidden />
}

/** Shows what the player is standing next to, and lets E or Enter open it. */
function InteractPrompt() {
  const [near, setNear] = useState<{ label: string; hint: string; done: boolean } | null>(null)

  useEffect(() => {
    const unsub = subscribe(setNear)
    return () => {
      unsub()
      clearAll()
    }
  }, [])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      if (e.key === 'e' || e.key === 'E' || e.key === 'Enter') triggerCurrent()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (!near) return null

  return (
    <button type="button" className="interact-prompt" onClick={() => triggerCurrent()}>
      <span className="interact-key">E</span>
      <span className="interact-text">
        {near.hint} · {near.label}
        {near.done ? ' (seen)' : ''}
      </span>
    </button>
  )
}

/** Thumb stick for phones; keyboard users never see it. */
function TouchStick() {
  const [active, setActive] = useState(false)
  const [knob, setKnob] = useState({ x: 0, y: 0 })
  const origin = useRef({ x: 0, y: 0 })
  const [isTouch, setIsTouch] = useState(false)

  useEffect(() => {
    setIsTouch(window.matchMedia('(pointer: coarse)').matches)
  }, [])

  useEffect(() => {
    return () => {
      input.forward = 0
      input.strafe = 0
    }
  }, [])

  if (!isTouch) return null

  const R = 46

  return (
    <div
      className="touch-stick"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        const rect = e.currentTarget.getBoundingClientRect()
        origin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
        setActive(true)
      }}
      onPointerMove={(e) => {
        if (!active) return
        const dx = e.clientX - origin.current.x
        const dy = e.clientY - origin.current.y
        const len = Math.hypot(dx, dy) || 1
        const clamped = Math.min(len, R) / len
        const kx = dx * clamped
        const ky = dy * clamped
        setKnob({ x: kx, y: ky })
        input.strafe = kx / R
        input.forward = -ky / R
      }}
      onPointerUp={() => {
        setActive(false)
        setKnob({ x: 0, y: 0 })
        input.forward = 0
        input.strafe = 0
      }}
      onPointerCancel={() => {
        setActive(false)
        setKnob({ x: 0, y: 0 })
        input.forward = 0
        input.strafe = 0
      }}
      aria-hidden
    >
      <span className="touch-knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  )
}
