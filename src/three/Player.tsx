import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { resolve } from './collision'
import { input, resetInput } from './input'
import { triggerCurrent } from './interaction'

export type Bounds = { minX: number; maxX: number; minZ: number; maxZ: number }

export type DemoStep = { pos: [number, number, number]; look: [number, number, number]; hold: number }

type Props = {
  spawn: [number, number, number]
  yaw?: number
  bounds: Bounds
  demo?: boolean
  demoPath?: DemoStep[]
  speed?: number
  /** Held still while a document is open. */
  frozen?: boolean
}

const KEY_FORWARD = new Set(['w', 'W', 'ArrowUp'])
const KEY_BACK = new Set(['s', 'S', 'ArrowDown'])
const KEY_LEFT = new Set(['a', 'A', 'ArrowLeft'])
const KEY_RIGHT = new Set(['d', 'D', 'ArrowRight'])

export function Player({ spawn, yaw = 0, bounds, demo = false, demoPath, speed = 2.1, frozen = false }: Props) {
  const { camera, gl } = useThree()
  const pos = useRef(new THREE.Vector3(...spawn))
  const vel = useRef(new THREE.Vector3())
  const bob = useRef(0)
  const held = useRef({ f: false, b: false, l: false, r: false, run: false })
  const demoT = useRef(0)
  const demoI = useRef(0)
  const tmp = useRef(new THREE.Vector3())

  useEffect(() => {
    pos.current.set(...spawn)
    resetInput(yaw, -0.02)
    camera.position.set(...spawn)
    demoT.current = 0
    demoI.current = 0
  }, [spawn, yaw, camera])

  useEffect(() => {
    const el = gl.domElement
    let lastX = 0
    let lastY = 0
    let downX = 0
    let downY = 0

    function down(e: PointerEvent) {
      input.dragging = true
      input.dragMoved = false
      lastX = e.clientX
      lastY = e.clientY
      downX = e.clientX
      downY = e.clientY
    }
    function move(e: PointerEvent) {
      // While the pointer is locked the browser reports relative movement and
      // there is no drag to track.
      if (document.pointerLockElement === el) {
        input.yaw -= e.movementX * 0.0022
        input.pitch = THREE.MathUtils.clamp(input.pitch - e.movementY * 0.0019, -0.62, 0.5)
        return
      }
      if (!input.dragging) return
      const dx = e.clientX - lastX
      const dy = e.clientY - lastY
      lastX = e.clientX
      lastY = e.clientY
      input.yaw -= dx * 0.0032
      input.pitch = THREE.MathUtils.clamp(input.pitch - dy * 0.0028, -0.62, 0.5)
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 8) input.dragMoved = true
    }
    function up() {
      input.dragging = false
      window.setTimeout(() => {
        input.dragMoved = false
      }, 60)
    }
    /** Mouse-look like any other first-person game, on demand. */
    function lock() {
      if (document.pointerLockElement === el) {
        triggerCurrent()
        return
      }
      void el.requestPointerLock?.()
    }
    function lockChanged() {
      input.locked = document.pointerLockElement === el
      if (!input.locked) {
        input.dragging = false
      }
    }
    function key(e: KeyboardEvent, on: boolean) {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      if (KEY_FORWARD.has(e.key)) held.current.f = on
      else if (KEY_BACK.has(e.key)) held.current.b = on
      else if (KEY_LEFT.has(e.key)) held.current.l = on
      else if (KEY_RIGHT.has(e.key)) held.current.r = on
      else if (e.key === 'Shift') held.current.run = on
      else return
      if (e.key.startsWith('Arrow')) e.preventDefault()
    }
    const kd = (e: KeyboardEvent) => key(e, true)
    const ku = (e: KeyboardEvent) => key(e, false)

    el.addEventListener('pointerdown', down)
    el.addEventListener('dblclick', lock)
    document.addEventListener('pointerlockchange', lockChanged)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('keydown', kd)
    window.addEventListener('keyup', ku)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('dblclick', lock)
      document.removeEventListener('pointerlockchange', lockChanged)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('keydown', kd)
      window.removeEventListener('keyup', ku)
      if (document.pointerLockElement === el) document.exitPointerLock()
    }
  }, [gl])

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05)

    if (demo && demoPath && demoPath.length > 0) {
      const step = demoPath[demoI.current % demoPath.length]
      demoT.current += delta
      tmp.current.set(...step.pos)
      camera.position.lerp(tmp.current, 1 - Math.pow(0.0015, delta))
      const look = new THREE.Vector3(...step.look)
      const m = new THREE.Matrix4().lookAt(camera.position, look, camera.up)
      const q = new THREE.Quaternion().setFromRotationMatrix(m)
      camera.quaternion.slerp(q, 1 - Math.pow(0.002, delta))
      if (demoT.current > step.hold) {
        demoT.current = 0
        demoI.current += 1
      }
      return
    }

    const keyF = frozen ? 0 : (held.current.f ? 1 : 0) - (held.current.b ? 1 : 0)
    const keyR = frozen ? 0 : (held.current.r ? 1 : 0) - (held.current.l ? 1 : 0)
    const wantF = THREE.MathUtils.clamp(keyF + input.forward, -1, 1)
    const wantR = THREE.MathUtils.clamp(keyR + input.strafe, -1, 1)

    input.yaw -= input.touchLook.x * delta * 1.6
    input.pitch = THREE.MathUtils.clamp(input.pitch - input.touchLook.y * delta * 1.2, -0.62, 0.5)

    const sin = Math.sin(input.yaw)
    const cos = Math.cos(input.yaw)
    const pace = speed * (held.current.run ? 1.7 : 1)
    // Diagonals should not be faster than a straight line.
    const mag = Math.min(1, Math.hypot(wantF, wantR))
    const dirF = mag > 0 ? (wantF / Math.max(1e-4, Math.hypot(wantF, wantR))) * mag : 0
    const dirR = mag > 0 ? (wantR / Math.max(1e-4, Math.hypot(wantF, wantR))) * mag : 0
    const target = tmp.current.set(
      (-sin * dirF + cos * dirR) * pace,
      0,
      (-cos * dirF - sin * dirR) * pace,
    )
    // Weight: takes a moment to get going, and to stop.
    const accel = mag > 0 ? 0.0016 : 0.00004
    vel.current.lerp(target, 1 - Math.pow(accel, delta))

    const wantX = THREE.MathUtils.clamp(pos.current.x + vel.current.x * delta, bounds.minX, bounds.maxX)
    const wantZ = THREE.MathUtils.clamp(pos.current.z + vel.current.z * delta, bounds.minZ, bounds.maxZ)
    const [nx, nz] = resolve(pos.current.x, pos.current.z, wantX, wantZ, 0.38)
    if (nx === pos.current.x) vel.current.x *= 0.2
    if (nz === pos.current.z) vel.current.z *= 0.2
    pos.current.x = nx
    pos.current.z = nz

    const speedNow = Math.hypot(vel.current.x, vel.current.z)
    const moving = speedNow > 0.22
    bob.current += delta * (moving ? 5.4 + speedNow * 0.9 : 1.4)
    const swing = moving ? Math.min(1, speedNow / speed) : 0
    const bobY = Math.sin(bob.current * 2) * (0.006 + swing * 0.026)
    const bobX = Math.cos(bob.current) * (0.004 + swing * 0.018)

    camera.position.set(pos.current.x + bobX, spawn[1] + bobY, pos.current.z)
    camera.rotation.order = 'YXZ'
    camera.rotation.y = input.yaw
    camera.rotation.x = input.pitch + (moving ? Math.sin(bob.current * 2) * 0.003 : 0)
    camera.rotation.z = moving ? Math.sin(bob.current) * 0.0045 * swing : 0
  })

  return null
}
