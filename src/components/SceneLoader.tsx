import { useEffect, useState } from 'react'
import { useProgress } from '@react-three/drei'

const LINES = [
  'Setting the type',
  'Wetting the cobbles',
  'Lighting the lamps',
  'Hanging the bunting',
  'Opening the lane',
]

const MIN_MS = 1600

type Props = {
  /** True after the first WebGL frame has actually been drawn. */
  painted?: boolean
}

export function SceneLoader({ painted = false }: Props) {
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

  const settled = painted && !active && (total === 0 || progress >= 99)

  useEffect(() => {
    if (!ready || !settled) return
    const t = window.setTimeout(() => setVisible(false), 420)
    return () => window.clearTimeout(t)
  }, [ready, settled])

  if (!visible) return null

  const shown = !painted ? Math.min(88, 18 + (ready ? 40 : line * 12)) : total === 0 ? 100 : progress

  return (
    <div className="loader" style={{ opacity: ready && settled ? 0 : 1 }}>
      <div className="loader-inner">
        <p className="eyebrow" style={{ color: '#9d8a63' }}>
          PROJECT 1942
        </p>
        <p key={line} className="display title-hit text-2xl mt-3">
          {LINES[line]}
        </p>
        <div className="loader-bar">
          <span className="loader-fill" style={{ width: `${Math.max(8, shown)}%` }} />
        </div>
        <p className="loader-pct">{painted ? 'Entering the lane' : 'Building the scene'} · {Math.round(shown)}%</p>
      </div>
    </div>
  )
}
