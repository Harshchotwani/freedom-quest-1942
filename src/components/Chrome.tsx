import { useEffect, useRef, useState } from 'react'
import { useGame } from '../game/GameContext'
import type { Screen } from '../game/types'

const ORDER: Screen[] = ['landing', 'intro', 'character', 'alley', 'map', 'press', 'choice', 'vault', 'ending', 'freedom']

export function Chrome() {
  const { state, dispatch } = useGame()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return
      if (e.key === 'p' || e.key === 'P') dispatch({ type: 'TOGGLE_PRESENTATION' })
      if (e.key === 'Escape') {
        dispatch({ type: 'OVERLAY', overlay: 'none' })
        setOpen(false)
      }
      if (!state.presentation) return
      const i = ORDER.indexOf(state.screen)
      if (e.key === 'ArrowRight' && !e.repeat) dispatch({ type: 'GOTO', screen: ORDER[Math.min(ORDER.length - 1, i + 1)] })
      if (e.key === 'ArrowLeft' && !e.repeat) dispatch({ type: 'GOTO', screen: ORDER[Math.max(0, i - 1)] })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dispatch, state.presentation, state.screen])

  useAmbient(state.sound, state.screen)

  if (state.screen === 'landing') return null

  return (
    <div className="corner-tools">
      <button type="button" className="quiet-btn" onClick={() => setOpen((v) => !v)}>
        {open ? 'Close' : 'Settings'}
      </button>
      {open && (
        <div className="settings-pop">
          <button type="button" className="quiet-btn" onClick={() => dispatch({ type: 'TOGGLE_SOUND' })}>
            Sound {state.sound ? 'on' : 'off'}
          </button>
          <button type="button" className="quiet-btn" onClick={() => dispatch({ type: 'TOGGLE_GUIDE' })}>
            Guide {state.guide ? 'on' : 'off'}
          </button>
          <button type="button" className="quiet-btn" onClick={() => dispatch({ type: 'TOGGLE_PRESENTATION' })}>
            {state.presentation ? 'Presenting' : 'Present'}
          </button>
          <button type="button" className="quiet-btn" onClick={() => dispatch({ type: 'RESET' })}>
            Restart
          </button>
        </div>
      )}
    </div>
  )
}

function useAmbient(on: boolean, screen: Screen) {
  const ctxRef = useRef<AudioContext | null>(null)
  const nodes = useRef<{ src: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode } | null>(null)

  useEffect(() => {
    if (!on || screen === 'landing') {
      nodes.current?.gain.gain.setTargetAtTime(0, ctxRef.current?.currentTime ?? 0, 0.25)
      return
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = ctxRef.current ?? new AC()
    ctxRef.current = ctx
    void ctx.resume()

    const buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    let last = 0
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1
      last = (last + 0.02 * white) / 1.02
      data[i] = last * 3.2
    }

    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = screen === 'alley' ? 'highpass' : 'lowpass'
    filter.frequency.value = screen === 'alley' ? 900 : 420
    const gain = ctx.createGain()
    gain.gain.value = 0
    src.connect(filter)
    filter.connect(gain)
    gain.connect(ctx.destination)
    src.start()
    gain.gain.setTargetAtTime(screen === 'alley' ? 0.045 : 0.028, ctx.currentTime, 0.6)
    nodes.current = { src, gain, filter }

    return () => {
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.15)
      window.setTimeout(() => {
        try {
          src.stop()
          src.disconnect()
        } catch {
          /* already stopped */
        }
      }, 400)
    }
  }, [on, screen])
}
