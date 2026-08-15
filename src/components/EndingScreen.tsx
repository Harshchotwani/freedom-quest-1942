import { useEffect, useState } from 'react'
import { ENDINGS, pickEnding } from '../game/data'
import { useGame } from '../game/GameContext'
import { playSfx, startSfx, stopSfx } from '../game/sfx'

const YEARS = [1942, 1943, 1944, 1945, 1946, 1947]

export function EndingScreen() {
  const { state, dispatch } = useGame()
  const [yi, setYi] = useState(0)
  const [phase, setPhase] = useState<'years' | 'day' | 'words'>('years')
  const ending = pickEnding(state.stats, state.moralChoice)
  const copy = ENDINGS[ending]

  // The counter ticks under the years, then lands on a single hit at 1947.
  useEffect(() => {
    startSfx('counter', 0.9)
    return () => stopSfx('counter')
  }, [])

  useEffect(() => {
    if (phase !== 'years') return
    if (yi < YEARS.length - 1) {
      const t = window.setTimeout(() => setYi((n) => n + 1), 430)
      return () => window.clearTimeout(t)
    }
    stopSfx('counter')
    playSfx('impact', 1)
    const t = window.setTimeout(() => setPhase('day'), 780)
    return () => window.clearTimeout(t)
  }, [yi, phase])

  if (phase === 'years') {
    return (
      <main className="fixed inset-0 grid place-items-center" style={{ background: '#0d0b08' }}>
        <p key={YEARS[yi]} className="display fade-in text-[clamp(4rem,20vw,10rem)] text-[#e6d7b4]">
          {YEARS[yi]}
        </p>
      </main>
    )
  }

  if (phase === 'day') {
    return (
      <main className="paper-bg min-h-dvh grid place-items-center px-6">
        <div className="relative z-10 text-center fade-in">
          <p className="eyebrow">Delhi · dawn</p>
          <h1 className="masthead mt-3">15 August 1947</h1>
          <span className="tri-rule mt-5 max-w-md mx-auto" />
          <p className="mt-5 typed text-[color:var(--ink-soft)]">The lane in this story is fiction. The date is not.</p>
          <button type="button" className="ink-btn solid mt-9" onClick={() => setPhase('words')}>
            Continue
          </button>
        </div>
      </main>
    )
  }

  return (
    <main className="paper-bg min-h-dvh flex items-center">
      <div className="relative z-10 mx-auto max-w-2xl w-full px-5 py-12">
        <p className="eyebrow">Your ending</p>
        <h1 className="display text-4xl sm:text-5xl mt-2">{copy.title}</h1>
        <span className="tri-rule mt-4" />

        {copy.lines.map((l) => (
          <p key={l} className="mt-4 text-lg">
            {l}
          </p>
        ))}

        <div className="sheet mt-8 p-6">
          <p className="display text-2xl">Your fictional journey ends here.</p>
          <p className="mt-2 text-[color:var(--ink-soft)]">
            The real struggle continued through the actions of millions. History never belonged to one hero.
          </p>
        </div>

        <p className="display text-3xl mt-9">Freedom was never a single choice. It was millions of them.</p>

        <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="mono text-[11px] uppercase tracking-[0.3em]">1947</span>
          <span className="tri-dot" />
          <span className="mono text-[11px] uppercase tracking-[0.3em]">2026</span>
        </div>
        <p className="mt-2 display text-2xl">Now it is your turn.</p>

        <button type="button" className="ink-btn solid mt-7" onClick={() => dispatch({ type: 'GOTO', screen: 'freedom' })}>
          Define your freedom
        </button>
      </div>
    </main>
  )
}
