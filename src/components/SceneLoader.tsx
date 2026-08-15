import { useEffect, useState } from 'react'
import { useProgress } from '@react-three/drei'

const LINES = [
  'Setting the type',
  'Wetting the cobbles',
  'Lighting the lamps',
  'Hanging the bunting',
  'Opening the lane',
]

const MIN_MS = 1100

/**
 * Covers the canvas while the room builds itself. Rooms are mostly procedural,
 * so this cannot wait on a download count alone: it shows for a moment, then
 * leaves as soon as nothing is still loading.
 */
export function SceneLoader() {
  const { active, progress, total } = useProgress()
  const [visible, setVisible] = useState(true)
  const [ready, setReady] = useState(false)
  const [line, setLine] = useState(0)

  useEffect(() => {
    const t = window.setInterval(() => setLine((n) => (n + 1) % LINES.length), 900)
    const min = window.setTimeout(() => setReady(true), MIN_MS)
    return () => {
      window.clearInterval(t)
      window.clearTimeout(min)
    }
  }, [])

  const settled = !active && (total === 0 || progress >= 100)

  useEffect(() => {
    if (!ready || !settled) return
    const t = window.setTimeout(() => setVisible(false), 380)
    return () => window.clearTimeout(t)
  }, [ready, settled])

  if (!visible) return null

  const shown = total === 0 ? (ready ? 100 : 60) : progress

  return (
    <div className="loader" style={{ opacity: ready && settled ? 0 : 1 }}>
      <div className="loader-inner">
        <p className="eyebrow" style={{ color: '#9d8a63' }}>
          Bombay · August 1942
        </p>
        <p key={line} className="display title-hit text-2xl mt-3">
          {LINES[line]}
        </p>
        <div className="loader-bar">
          <span className="loader-fill" style={{ width: `${Math.max(8, shown)}%` }} />
        </div>
        <p className="loader-pct">{Math.round(shown)}%</p>
      </div>
    </div>
  )
}
