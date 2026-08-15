import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { surface, type SurfaceId } from './textures'

export const TRICOLOR = {
  saffron: '#e8811f',
  white: '#f2ece0',
  green: '#0f6b3c',
  navy: '#153a7a',
  brass: '#c8a24a',
}

export function useSurface(id: SurfaceId, repeat = 1) {
  return useMemo(() => surface(id, repeat), [id, repeat])
}

/**
 * Loads a real photograph if it has been placed in public/assets, otherwise
 * returns null so callers can fall back to a printed-paper stand-in.
 */
export function useOptionalTexture(url: string) {
  const [tex, setTex] = useState<THREE.Texture | null>(null)
  useEffect(() => {
    let alive = true
    const loader = new THREE.TextureLoader()
    loader.load(
      url,
      (t) => {
        if (!alive) {
          t.dispose()
          return
        }
        t.colorSpace = THREE.SRGBColorSpace
        t.anisotropy = 8
        setTex(t)
      },
      undefined,
      () => undefined,
    )
    return () => {
      alive = false
    }
  }, [url])
  return tex
}

/** A framed print on a wall. Uses a real archive photo when one is available. */
export function PhotoPlate({
  position,
  rotation = [0, 0, 0],
  width = 0.8,
  height = 0.62,
  src,
  tint = '#cabb98',
}: {
  position: [number, number, number]
  rotation?: [number, number, number]
  width?: number
  height?: number
  src: string
  tint?: string
}) {
  const photo = useOptionalTexture(src)
  const paper = useSurface('paper', 1)
  return (
    <group position={position} rotation={rotation}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[width + 0.07, height + 0.07, 0.03]} />
        <meshStandardMaterial color="#3a2c1a" roughness={0.8} />
      </mesh>
      <mesh position={[0, 0, 0.021]}>
        <planeGeometry args={[width, height]} />
        {photo ? (
          <meshStandardMaterial map={photo} roughness={0.85} />
        ) : (
          <meshStandardMaterial map={paper.map} normalMap={paper.normalMap} color={tint} roughness={0.95} />
        )}
      </mesh>
    </group>
  )
}

/** Falling rain as instanced streaks, recycled through a column above the player. */
export function Rain({ count = 900, area = 14, height = 10 }: { count?: number; area?: number; height?: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const seeds = useMemo(
    () =>
      Array.from({ length: count }, () => ({
        x: (Math.random() - 0.5) * area,
        z: (Math.random() - 0.5) * area,
        y: Math.random() * height,
        speed: 6 + Math.random() * 7,
        len: 0.18 + Math.random() * 0.4,
      })),
    [count, area, height],
  )
  const dummy = useMemo(() => new THREE.Object3D(), [])

  useFrame((_, delta) => {
    const m = mesh.current
    if (!m) return
    const d = Math.min(delta, 0.05)
    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i]
      s.y -= s.speed * d
      if (s.y < -0.3) {
        s.y = height
        s.x = (Math.random() - 0.5) * area
        s.z = (Math.random() - 0.5) * area
      }
      dummy.position.set(s.x, s.y, s.z)
      dummy.scale.set(1, s.len * 2.4, 1)
      dummy.rotation.set(0.06, 0, 0.04)
      dummy.updateMatrix()
      m.setMatrixAt(i, dummy.matrix)
    }
    m.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, count]} frustumCulled={false} raycast={() => null}>
      <boxGeometry args={[0.015, 1, 0.015]} />
      <meshBasicMaterial color="#8ea2bb" transparent opacity={0.17} depthWrite={false} />
    </instancedMesh>
  )
}

/** Slow drifting dust caught in the lamplight. */
export function DustMotes({ count = 220, radius = 7, color = '#e9d6a8' }: { count?: number; radius?: number; color?: string }) {
  const points = useRef<THREE.Points>(null)
  const { positions, drift } = useMemo(() => {
    const p = new Float32Array(count * 3)
    const d = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      p[i * 3] = (Math.random() - 0.5) * radius * 2
      p[i * 3 + 1] = Math.random() * 4
      p[i * 3 + 2] = (Math.random() - 0.5) * radius * 2
      d[i] = 0.1 + Math.random() * 0.25
    }
    return { positions: p, drift: d }
  }, [count, radius])

  useFrame((state, delta) => {
    const geo = points.current?.geometry
    if (!geo) return
    const arr = geo.attributes.position.array as Float32Array
    const t = state.clock.elapsedTime
    for (let i = 0; i < count; i++) {
      arr[i * 3 + 1] += drift[i] * delta * 0.35
      arr[i * 3] += Math.sin(t * 0.3 + i) * 0.0016
      if (arr[i * 3 + 1] > 4.4) arr[i * 3 + 1] = 0.1
    }
    geo.attributes.position.needsUpdate = true
  })

  return (
    <points ref={points} raycast={() => null} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.028}
        color={color}
        transparent
        opacity={0.55}
        sizeAttenuation
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  )
}

/** Soft cone of light under a lamp. Cheap stand-in for volumetrics. */
export function LightShaft({
  position,
  radius = 1.1,
  height = 3.2,
  color = '#ffc978',
  opacity = 0.09,
}: {
  position: [number, number, number]
  radius?: number
  height?: number
  color?: string
  opacity?: number
}) {
  return (
    <mesh position={position} raycast={() => null}>
      <coneGeometry args={[radius, height, 24, 1, true]} />
      <meshBasicMaterial
        color={color}
        transparent
        opacity={opacity}
        side={THREE.DoubleSide}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  )
}

/** Tricolour bunting strung across a street. Cloth, not clip-art. */
export function Bunting({
  from,
  to,
  count = 13,
  sag = 0.55,
}: {
  from: [number, number, number]
  to: [number, number, number]
  count?: number
  sag?: number
}) {
  const group = useRef<THREE.Group>(null)
  const cloth = useSurface('cloth', 2)
  const flags = useMemo(() => {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    return Array.from({ length: count }, (_, i) => {
      const t = (i + 0.5) / count
      const p = a.clone().lerp(b, t)
      p.y -= Math.sin(t * Math.PI) * sag
      const colors = [TRICOLOR.saffron, TRICOLOR.white, TRICOLOR.green]
      return { pos: p.toArray() as [number, number, number], color: colors[i % 3], phase: i * 0.6 }
    })
  }, [from, to, count, sag])

  useFrame((state) => {
    const t = state.clock.elapsedTime
    group.current?.children.forEach((child, i) => {
      child.rotation.z = Math.sin(t * 1.3 + i * 0.6) * 0.14
      child.rotation.x = Math.sin(t * 0.9 + i) * 0.1
    })
  })

  const rope = useMemo(() => {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    const pts = Array.from({ length: 24 }, (_, i) => {
      const t = i / 23
      const p = a.clone().lerp(b, t)
      p.y -= Math.sin(t * Math.PI) * sag
      return p
    })
    return new THREE.CatmullRomCurve3(pts)
  }, [from, to, sag])

  return (
    <group>
      <mesh raycast={() => null}>
        <tubeGeometry args={[rope, 24, 0.012, 6, false]} />
        <meshStandardMaterial color="#3a3026" roughness={0.9} />
      </mesh>
      <group ref={group}>
        {flags.map((f, i) => (
          <mesh key={i} position={f.pos} raycast={() => null} castShadow>
            <planeGeometry args={[0.16, 0.22, 1, 1]} />
            <meshStandardMaterial
              color={f.color}
              map={cloth.map}
              normalMap={cloth.normalMap}
              roughness={0.95}
              side={THREE.DoubleSide}
            />
          </mesh>
        ))}
      </group>
    </group>
  )
}

/** Gentle pendulum for hanging lamps. */
export function Sway({
  children,
  amount = 0.05,
  speed = 0.8,
}: {
  children: React.ReactNode
  amount?: number
  speed?: number
}) {
  const g = useRef<THREE.Group>(null)
  useFrame((state) => {
    const t = state.clock.elapsedTime
    if (!g.current) return
    g.current.rotation.z = Math.sin(t * speed) * amount
    g.current.rotation.x = Math.cos(t * speed * 0.73) * amount * 0.6
  })
  return <group ref={g}>{children}</group>
}

export function Wall({
  position,
  rotation = [0, 0, 0],
  size,
  surfaceId = 'plaster',
  repeat = 3,
  color = '#ffffff',
}: {
  position: [number, number, number]
  rotation?: [number, number, number]
  size: [number, number]
  surfaceId?: SurfaceId
  repeat?: number
  color?: string
}) {
  const s = useSurface(surfaceId, repeat)
  return (
    <mesh position={position} rotation={rotation} receiveShadow castShadow>
      <planeGeometry args={size} />
      <meshStandardMaterial
        color={color}
        map={s.map}
        normalMap={s.normalMap}
        roughnessMap={s.roughnessMap}
        normalScale={new THREE.Vector2(1.1, 1.1)}
        side={THREE.DoubleSide}
      />
    </mesh>
  )
}
