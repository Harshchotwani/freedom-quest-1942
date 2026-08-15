import { useEffect, useRef } from 'react'
import { useGame } from '../game/GameContext'

export function DemoRunner() {
  const { state, dispatch } = useGame()
  const last = useRef('')
  const {
    demo,
    screen,
    overlay,
    letterChoice,
    meetingChoice,
    newspaperSolved,
    moralChoice,
    freedomPledge,
  } = state

  useEffect(() => {
    if (!demo) return
    const key = `${screen}:${overlay}:${letterChoice}:${meetingChoice}:${newspaperSolved}:${moralChoice}:${freedomPledge}`
    if (last.current === key) return
    last.current = key

    const timers: number[] = []
    const later = (ms: number, fn: () => void) => {
      timers.push(window.setTimeout(fn, ms))
    }

    if (screen === 'intro') later(8200, () => dispatch({ type: 'GOTO', screen: 'character' }))
    if (screen === 'character') later(2200, () => dispatch({ type: 'GOTO', screen: 'alley' }))
    if (screen === 'alley' && overlay === 'none' && !letterChoice) {
      later(1400, () => dispatch({ type: 'OVERLAY', overlay: 'letter' }))
    }
    if (overlay === 'letter' && !letterChoice) {
      later(2200, () => dispatch({ type: 'LETTER', choice: 'attend' }))
    }
    if (screen === 'alley' && letterChoice && !meetingChoice && overlay === 'none') {
      later(1200, () => dispatch({ type: 'OVERLAY', overlay: 'dialogue' }))
    }
    if (overlay === 'dialogue' && !meetingChoice) {
      later(2000, () => dispatch({ type: 'MEETING', choice: 'will' }))
    }
    if (overlay === 'history-networks') {
      later(3200, () => dispatch({ type: 'GOTO', screen: 'map' }))
    }
    if (screen === 'press' && overlay === 'none' && !newspaperSolved) {
      later(1200, () => dispatch({ type: 'OVERLAY', overlay: 'newspaper' }))
    }
    if (overlay === 'newspaper' && !newspaperSolved) {
      later(1600, () => dispatch({ type: 'NEWSPAPER_SOLVED' }))
    }
    if (overlay === 'history-press') {
      later(3200, () => dispatch({ type: 'GOTO', screen: 'ending' }))
    }
    if (screen === 'choice' && !moralChoice) {
      later(1800, () => dispatch({ type: 'MORAL', choice: 'another' }))
    }
    if (screen === 'vault') later(3500, () => dispatch({ type: 'GOTO', screen: 'ending' }))
    if (screen === 'freedom' && !freedomPledge) {
      later(1600, () => dispatch({ type: 'PLEDGE', pledge: 'build' }))
    }

    return () => {
      timers.forEach((id) => window.clearTimeout(id))
    }
  }, [
    demo,
    screen,
    overlay,
    letterChoice,
    meetingChoice,
    newspaperSolved,
    moralChoice,
    freedomPledge,
    dispatch,
  ])

  if (!state.demo) return null
  return (
    <p className="fixed top-3 right-3 z-[85] mono text-[10px] tracking-[0.3em] text-[#c4a35a] bg-[#0a0908]/80 px-2 py-1 border border-[#c4a35a]/30">
      DEMO
    </p>
  )
}
