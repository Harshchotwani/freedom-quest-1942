import { useEffect } from 'react'
import { useGame } from '../game/GameContext'
import type { GameState } from '../game/types'

const LABELS = [
  { key: 'courage', label: 'Courage', tone: 'saffron' },
  { key: 'trust', label: 'Trust', tone: '' },
  { key: 'knowledge', label: 'Knowledge', tone: 'navy' },
  { key: 'reputation', label: 'Reputation', tone: 'green' },
] as const

const ROOMS = ['alley', 'press', 'vault', 'choice', 'map']

/** One plain sentence telling the player what to do next. */
function objective(state: GameState): string {
  switch (state.screen) {
    case 'alley':
      if (!state.letterChoice) return 'Find the folded note lying in the lane'
      if (state.meetingReady && !state.meetingChoice) return 'Knock at the door under the lamp'
      return 'Follow the route out of the lane'
    case 'map':
      return 'Take the route to the cellar'
    case 'press':
      if (!state.newspaperSolved) return 'Read the press and the proof sheets to decode the message'
      return 'Leave the cellar for the choice'
    case 'choice':
      return 'Decide. The clock is running'
    case 'vault':
      return 'Open the archive drawers, then close the archive'
    default:
      return ''
  }
}

export function GameHUD() {
  const { state, dispatch } = useGame()

  useEffect(() => {
    if (!state.toast) return
    const t = window.setTimeout(() => dispatch({ type: 'CLEAR_TOAST' }), 2400)
    return () => window.clearTimeout(t)
  }, [state.toast, dispatch])

  const showHud = ROOMS.includes(state.screen) && !(state.presentation && state.overlay !== 'none')
  const task = objective(state)

  return (
    <>
      {showHud && (
        <header className="hud">
          <div className="hud-card">
            <p className="hud-name">{state.playerName}</p>
            <p className="hud-sub">PROJECT 1942 · Explorer · Bombay</p>
          </div>

          {task && (
            <div className="hud-card hud-task">
              <p className="hud-task-label">Now</p>
              <p className="hud-task-text">{task}</p>
            </div>
          )}

          <div className="hud-card hud-stats">
            {LABELS.map((s) => (
              <div key={s.key} className="hud-stat">
                <div className="flex justify-between gap-2">
                  <span>{s.label}</span>
                  <span className="hud-value">{state.stats[s.key]}</span>
                </div>
                <div className={`hud-track ${s.tone}`}>
                  <i style={{ width: `${state.stats[s.key]}%` }} />
                </div>
              </div>
            ))}
          </div>
        </header>
      )}
      {state.toast && <div className="toast">{state.toast.text}</div>}
    </>
  )
}
