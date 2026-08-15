import { useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { advancePickup, getPickup, pickupProgress } from './pickup'
import { useSurface } from './props'

/**
 * The sheet the player has just picked up, flying from where it lay to a
 * held position in front of the camera. It stays lit by a small light of its
 * own so it reads against a dark street.
 */
export function HeldPage() {
  const { camera } = useThree()
  const group = useRef<THREE.Group>(null)
  const paper = useSurface('paper', 1)

  const target = useMemo(() => new THREE.Vector3(), [])
  const offset = useMemo(() => new THREE.Vector3(0.06, -0.1, -0.46), [])

  useFrame((_, rawDelta) => {
    const g = group.current
    if (!g) return
    advancePickup(Math.min(rawDelta, 0.05))

    const p = getPickup()
    if (!p) {
      g.visible = false
      return
    }

    const t = pickupProgress()
    target.copy(offset).applyQuaternion(camera.quaternion).add(camera.position)

    g.visible = true
    g.position.lerpVectors(p.from, target, t)
    g.quaternion.slerp(camera.quaternion, Math.min(1, t * 1.4))
    g.rotation.z += (1 - t) * 0.02
    g.scale.setScalar(0.55 + t * 0.75)
  })

  return (
    <group ref={group} visible={false} raycast={() => null}>
      <mesh castShadow>
        <planeGeometry args={[0.3, 0.21, 6, 4]} />
        <meshStandardMaterial
          map={paper.map}
          normalMap={paper.normalMap}
          roughnessMap={paper.roughnessMap}
          color="#cabb96"
          roughness={0.95}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* Ink blocks so it reads as a written note even in motion */}
      {[0.06, 0.028, -0.004, -0.036, -0.068].map((y, i) => (
        <mesh key={y} position={[i % 2 === 0 ? -0.01 : 0.005, y, 0.002]} raycast={() => null}>
          <planeGeometry args={[0.2 - (i % 3) * 0.04, 0.008]} />
          <meshBasicMaterial color="#3a2e1e" transparent opacity={0.7} />
        </mesh>
      ))}
      <pointLight color="#ffd7a0" intensity={1.4} distance={1.1} decay={2} position={[0, 0, 0.25]} />
    </group>
  )
}
