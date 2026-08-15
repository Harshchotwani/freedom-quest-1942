import { useEffect } from 'react'
import { useGame } from '../game/GameContext'

export function MapTransition() {
  const { dispatch } = useGame()
  useEffect(() => {
    const t = window.setTimeout(() => dispatch({ type: 'GOTO', screen: 'press' }), 3400)
    return () => window.clearTimeout(t)
  }, [dispatch])

  return (
    <main className="paper-bg min-h-dvh flex items-center">
      <div className="relative z-10 mx-auto max-w-2xl w-full px-5 py-10 text-center">
        <p className="eyebrow">Between chapters</p>
        <h1 className="display text-4xl sm:text-5xl mt-2">Across the city, after curfew</h1>
        <span className="tri-rule mt-4" />

        <svg viewBox="0 0 300 360" className="w-52 sm:w-60 mx-auto mt-7" role="img" aria-label="Stylised route across western India">
          <path
            d="M150 26 L96 78 L74 148 L92 216 L134 316 L168 286 L214 196 L206 108 Z"
            fill="rgba(36,29,21,0.07)"
            stroke="#241d15"
            strokeWidth="1.6"
            strokeDasharray="3 3"
          />
          <path d="M104 214 C 128 186, 158 170, 182 148" fill="none" stroke="#c9701f" strokeWidth="2.4" strokeDasharray="6 5">
            <animate attributeName="stroke-dashoffset" values="22;0" dur="1.1s" repeatCount="indefinite" />
          </path>
          <circle cx="104" cy="214" r="5.5" fill="#c9701f">
            <animate attributeName="r" values="5;8.5;5" dur="1.8s" repeatCount="indefinite" />
          </circle>
          <circle cx="182" cy="148" r="5" fill="#14663a" />
          <text x="60" y="234" fontFamily="IBM Plex Mono, monospace" fontSize="11" fill="#241d15">
            Bombay
          </text>
          <text x="190" y="144" fontFamily="IBM Plex Mono, monospace" fontSize="11" fill="#241d15">
            Inland
          </text>
        </svg>

        <p className="mt-5 text-[color:var(--ink-soft)] max-w-md mx-auto">
          These places are the setting for an invented walk, not a claim that this boy was documented at any of them.
        </p>

        <button type="button" className="ink-btn solid mt-7" onClick={() => dispatch({ type: 'GOTO', screen: 'press' })}>
          Go down to the press
        </button>
      </div>
    </main>
  )
}
