import { useEffect, useState } from 'react'
import { CHAPTERS, nextGuide } from '../game/data'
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
  const [beat, setBeat] = useState(true)
  const guide = nextGuide(state)
  const chapter = CHAPTERS[room]

  useEffect(() => {
    setBeat(true)
  }, [room])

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

  const showBeat = beat && !state.demo && state.overlay === 'none'
  const frozen = state.overlay !== 'none' || showBeat

  return (
    <>
      <World
        room={room}
        demo={state.demo}
        locked={frozen}
        focus={(guide.id as HotspotId | null) ?? null}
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
          <span>Click to look</span>
          <span className="tri-dot" />
          <span>Shift run</span>
          <span className="tri-dot" />
          <span>E to take</span>
        </p>
      )}

      {showBeat && (
        <div className="chapter-beat">
          <p className="eyebrow">{chapter.kicker}</p>
          <h2 className="display text-3xl sm:text-4xl mt-2">{chapter.title}</h2>
          <p className="mt-3 max-w-lg">{chapter.body}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" className="ink-btn solid" onClick={() => setBeat(false)}>
              Continue
            </button>
            <button
              type="button"
              className="ink-btn"
              onClick={() => {
                setBeat(false)
                dispatch({ type: 'SKIP_GUIDE' })
              }}
            >
              Skip guide
            </button>
          </div>
        </div>
      )}

      {!showBeat && state.guide && !state.demo && guide.body && (
        <aside className="guide-card">
          <p className="eyebrow">What to do</p>
          <p className="guide-title">{guide.title}</p>
          <p className="guide-body">{guide.body}</p>
          <button type="button" className="quiet-btn mt-3" onClick={() => dispatch({ type: 'SKIP_GUIDE' })}>
            Skip guide
          </button>
        </aside>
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
