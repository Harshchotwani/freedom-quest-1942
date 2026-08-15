export type InputState = {
  forward: number
  strafe: number
  yaw: number
  pitch: number
  dragging: boolean
  /** Set while a look-drag exceeds the click threshold so hotspots ignore the release. */
  dragMoved: boolean
  /** True while the browser pointer lock is held, i.e. proper mouse-look. */
  locked: boolean
  touchLook: { x: number; y: number }
}

export const input: InputState = {
  forward: 0,
  strafe: 0,
  yaw: 0,
  pitch: 0,
  dragging: false,
  dragMoved: false,
  locked: false,
  touchLook: { x: 0, y: 0 },
}

export function resetInput(yaw = 0, pitch = 0) {
  input.forward = 0
  input.strafe = 0
  input.yaw = yaw
  input.pitch = pitch
  input.dragging = false
  input.dragMoved = false
  input.touchLook = { x: 0, y: 0 }
}

export function isLocked() {
  return input.locked
}
