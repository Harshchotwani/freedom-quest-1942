import { useEffect } from 'react'
import { useGame } from '../game/GameContext'
import { World, type HotspotId, type RoomId } from '../three/World'

const TITLES: Record<RoomId, { chapter: string; place: string; note: string }> = {
  alley: {
    chapter: 'Chapter 01',
    place: 'A lane off the main road — Bombay, August 1942',
    note: 'Fictional setting',
  },
  press: {
    chapter: 'Chapter 03',
    place: 'A cellar with a hand press',
    note: 'Fictional setting',
  },
  vault: {
    chapter: 'The archive',
    place: 'Records room',
    note: 'Verified history inside',
  },
}

export function RoomStage({ room }: { room: RoomId }) {
  const { state, dispatch } = useGame()

  // Reading a document means letting go of mouse-look.
  useEffect(() => {
    if (state.overlay !== 'none' && document.pointerLockElement) document.exitPointerLock()
  }, [state.overlay])

  function onHotspot(id: HotspotId) {
    switch (id) {
      case 'letter':
        dispatch({ type: 'OVERLAY', overlay: 'letter' })
        break
      case 'meeting':
        if (!state.letterChoice) {
          dispatch({ type: 'STATS', delta: {}, toast: 'Read the note in the lane first' })
          break
        }
        dispatch({ type: 'OVERLAY', overlay: 'dialogue' })
        break
      case 'stamp':
        dispatch({ type: 'STAMP' })
        break
      case 'press':
      case 'stack':
        dispatch({ type: 'OVERLAY', overlay: 'newspaper' })
        break
      case 'quit':
        dispatch({ type: 'UNLOCK_ARCHIVE', id: 'quit' })
        dispatch({ type: 'OVERLAY', overlay: 'archive-quit' })
        break
      case 'voices':
        dispatch({ type: 'UNLOCK_ARCHIVE', id: 'voices' })
        dispatch({ type: 'OVERLAY', overlay: 'archive-voices' })
        break
      case 'locked':
        dispatch({ type: 'OVERLAY', overlay: state.vaultUnlocked ? 'archive-quit' : 'archive-locked' })
        break
    }
  }

  const t = TITLES[room]
  const alleyDone = Boolean(state.letterChoice) && (Boolean(state.meetingChoice) || state.letterChoice === 'destroy')
  const advance =
    room === 'alley' && alleyDone
      ? { label: 'Follow the route', to: 'map' as const }
      : room === 'press' && state.newspaperSolved
        ? { label: 'The choice', to: 'choice' as const }
        : room === 'vault'
          ? { label: 'Close the archive', to: 'ending' as const }
          : null

  return (
    <>
      <World
        room={room}
        demo={state.demo}
        locked={state.overlay !== 'none'}
        onHotspot={onHotspot}
        flags={{
          letterDone: Boolean(state.letterChoice),
          meetingDone: Boolean(state.meetingChoice),
          stampDone: state.stampFound,
          solved: state.newspaperSolved,
          unlocked: state.vaultUnlocked,
          opened: state.archives,
        }}
      />

      <div className="scene-slate">
        <p className="eyebrow">{t.chapter}</p>
        <p className="scene-place">{t.place}</p>
        <p className="scene-note">{t.note}</p>
      </div>

      {!state.demo && (
        <p className="scene-help">
          <span>W A S D walk</span>
          <span className="tri-dot" />
          <span>Drag or double-click for mouse look</span>
          <span className="tri-dot" />
          <span>Shift run</span>
          <span className="tri-dot" />
          <span>E to take / open</span>
        </p>
      )}

      {advance && (
        <button
          type="button"
          className="ink-btn scene-advance"
          onClick={() => dispatch({ type: 'GOTO', screen: advance.to })}
        >
          {advance.label}
        </button>
      )}
    </>
  )
}
