import { useEffect, useState } from 'react'
import { useGame } from '../game/GameContext'

export function ChoiceScreen() {
  const { state, dispatch } = useGame()
  const [left, setLeft] = useState(20)
  const canAnother = state.stats.knowledge >= 55 || state.stats.trust >= 55

  useEffect(() => {
    const t = window.setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000)
    return () => window.clearInterval(t)
  }, [])

  return (
    <main className="paper-bg min-h-dvh flex items-center">
      <div className="relative z-10 mx-auto max-w-2xl w-full px-5 py-12">
        <div className="flex items-start justify-between gap-4">
          <p className="eyebrow">Chapter 04 · The choice</p>
          <span className="stamp">Fictional</span>
        </div>
        <h1 className="display text-4xl sm:text-5xl mt-2">A friend in the raid. A packet that must move.</h1>
        <span className="tri-rule mt-4" />

        <p className="mono text-[11px] uppercase tracking-[0.28em] mt-4 text-[color:var(--saffron)]">
          {left > 0 ? `${left} seconds of nerve` : 'Time is gone — choose anyway'}
        </p>

        <p className="mt-4">
          You cannot be in both places. Nothing here is free; the story simply wants to know what you protect when both
          answers cost something.
        </p>

        <div className="mt-7 grid gap-3">
          <button type="button" className="choice" onClick={() => dispatch({ type: 'MORAL', choice: 'friend' })}>
            <span className="lead">Courage +16 · Reputation +8 · Knowledge −4</span>
            Turn back for your friend
          </button>
          <button type="button" className="choice" onClick={() => dispatch({ type: 'MORAL', choice: 'message' })}>
            <span className="lead">Knowledge +10 · Trust +6 · Courage −8</span>
            Deliver the packet and live with it
          </button>
          <button
            type="button"
            className="choice"
            disabled={!canAnother}
            onClick={() => dispatch({ type: 'MORAL', choice: 'another' })}
          >
            <span className="lead">
              {canAnother ? 'Knowledge +12 · Trust +12 · Reputation +6' : 'Locked — needs knowledge 55 or trust 55'}
            </span>
            Find a third way through the back lanes
          </button>
        </div>
      </div>
    </main>
  )
}
