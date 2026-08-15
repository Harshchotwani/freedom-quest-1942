import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Billboard, Html } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { input } from './input'
import { register, updateNearest } from './interaction'
import { startPickup } from './pickup'

type Props = {
  position: [number, number, number]
  label: string
  hint?: string
  done?: boolean
  color?: string
  /** Lifts the object towards the camera before the reading view opens. */
  pickup?: boolean
  focus?: boolean
  onSelect: () => void
}

export function Hotspot({
  position,
  label,
  hint = 'Examine',
  done = false,
  color = '#f0c46a',
  pickup = false,
  focus = false,
  onSelect,
}: Props) {
  const ring = useRef<THREE.Mesh>(null)
  const core = useRef<THREE.Mesh>(null)
  const light = useRef<THREE.PointLight>(null)
  const [hover, setHover] = useState(false)
  const world = useMemo(() => new THREE.Vector3(...position), [position])

  const fire = useCallback(() => {
    if (pickup) startPickup(world, onSelect)
    else onSelect()
  }, [pickup, world, onSelect])

  useEffect(() => {
    return register({
      id: `${label}-${position.join(',')}`,
      label,
      hint,
      done,
      getPosition: () => world,
      select: fire,
    })
  }, [label, hint, done, position, world, fire])

  useFrame((state) => {
    const t = state.clock.elapsedTime
    const pulse = (Math.sin(t * 2.1) * 0.5 + 0.5) * (done ? 0.25 : 1)
    if (ring.current) {
      ring.current.scale.setScalar(0.9 + pulse * 0.3 + (hover ? 0.2 : 0))
      const m = ring.current.material as THREE.MeshBasicMaterial
      m.opacity = done ? 0.16 : 0.34 + pulse * 0.46
    }
    if (core.current) {
      const m = core.current.material as THREE.MeshBasicMaterial
      m.opacity = done ? 0.25 : 0.7 + pulse * 0.3
    }
    if (light.current) light.current.intensity = done ? 0.12 : (focus ? 1.05 : 0.45) + pulse * 0.75
  })

  return (
    <group position={position}>
      <pointLight ref={light} color={color} distance={focus ? 3.2 : 1.9} decay={2} intensity={focus ? 1.4 : 0.6} />
      {focus && !done && (
        <mesh position={[0, 0.85, 0]} rotation={[0, 0, 0]} raycast={() => null}>
          <cylinderGeometry args={[0.04, 0.22, 1.7, 12, 1, true]} />
          <meshBasicMaterial color={color} transparent opacity={0.28} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
      <Billboard>
        {focus && !done && (
          <Html center position={[0, 0.48, 0]} zIndexRange={[30, 0]} style={{ pointerEvents: 'none' }}>
            <span className="hotspot-label">{hint} · {label}</span>
          </Html>
        )}
        <mesh
          ref={ring}
          onPointerOver={(e) => {
            e.stopPropagation()
            setHover(true)
            document.body.style.cursor = 'pointer'
          }}
          onPointerOut={() => {
            setHover(false)
            document.body.style.cursor = 'auto'
          }}
          onClick={(e) => {
            e.stopPropagation()
            if (input.dragMoved) return
            fire()
          }}
        >
          <ringGeometry args={[focus ? 0.12 : 0.085, focus ? 0.17 : 0.12, 48]} />
          <meshBasicMaterial color={color} transparent opacity={0.6} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        <mesh ref={core} raycast={() => null}>
          <circleGeometry args={[0.052, 32]} />
          <meshBasicMaterial color={color} transparent opacity={0.8} depthWrite={false} />
        </mesh>
        <mesh raycast={() => null} scale={hover ? 1.2 : 1}>
          <circleGeometry args={[0.21, 32]} />
          <meshBasicMaterial color={color} transparent opacity={0.06} depthWrite={false} />
        </mesh>
      </Billboard>
    </group>
  )
}

/** Runs once per frame to decide which interactable the player is standing near. */
export function NearestTracker() {
  const { camera } = useThree()
  useFrame(() => updateNearest(camera.position))
  return null
}
