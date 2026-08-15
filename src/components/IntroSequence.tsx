import { useEffect, useState } from 'react'
import { TITLE } from '../game/data'
import { useGame } from '../game/GameContext'
import { playSfx } from '../game/sfx'

const BEATS = [
  { text: 'INDIA', big: true, hold: 1250 },
  { text: '1942', big: true, hold: 1250 },
  { text: 'The war is on. The Raj will not leave.', big: false, hold: 2000 },
  { text: '8 August — Bombay votes to demand it leave anyway.', big: false, hold: 2200 },
  { text: '9 August — before dawn, the leaders are arrested.', big: false, hold: 2200 },
  { text: 'The newspapers go quiet. The lanes do not.', big: false, hold: 2200 },
]

export function IntroSequence() {
  const { dispatch } = useGame()
  const [i, setI] = useState(0)
  const [lockup, setLockup] = useState(false)
  const [leaving, setLeaving] = useState(false)

  // The stinger belongs to these title cards and nowhere else in the game.
  useEffect(() => {
    if (lockup) return
    playSfx('impact', BEATS[i].big ? 1 : 0.45)
  }, [i, lockup])

  useEffect(() => {
    if (lockup) return
    const t = window.setTimeout(() => {
      if (i < BEATS.length - 1) setI((n) => n + 1)
      else setLockup(true)
    }, BEATS[i].hold)
    return () => window.clearTimeout(t)
  }, [i, lockup])

  useEffect(() => {
    if (lockup) playSfx('impact', 1)
  }, [lockup])

  function begin() {
    setLeaving(true)
    window.setTimeout(() => dispatch({ type: 'GOTO', screen: 'character' }), 620)
  }

  const beat = BEATS[i]

  return (
    <main
      className="fixed inset-0 flex flex-col items-center justify-center px-6 text-center transition-opacity duration-500"
      style={{ background: '#0a0806', opacity: leaving ? 0 : 1 }}
    >
      <button type="button" className="quiet-btn absolute top-4 right-4 z-10" onClick={begin}>
        Skip
      </button>

      {!lockup ? (
        <p
          key={beat.text}
          className={
            beat.big
              ? 'display title-hit text-[clamp(3.5rem,18vw,9rem)] text-[#e8dab7]'
              : 'title-hit typed text-[clamp(1.05rem,4.2vw,1.8rem)] max-w-2xl text-[#cdbd97]'
          }
        >
          {beat.text}
        </p>
      ) : (
        <div className="title-hit">
          <p className="eyebrow" style={{ color: '#b39a68' }}>
            The archive opens
          </p>
          <h1 className="masthead mt-4 text-[#efe2c0]">{TITLE}</h1>
          <p className="display text-4xl mt-1" style={{ color: '#c9701f' }}>
            1942
          </p>
          <div className="tri-rule mt-5 max-w-xs mx-auto" />
          <p className="typed mt-5" style={{ color: '#c9b58a' }}>
            You are a boy in a lane. Nobody is coming to tell you what to do.
          </p>
          <button type="button" className="ink-btn mt-9" style={{ color: '#efe2c0', borderColor: '#c9701f' }} onClick={begin}>
            Begin the journey
          </button>
        </div>
      )}
    </main>
  )
}
