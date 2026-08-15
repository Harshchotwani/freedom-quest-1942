import { createContext, useContext, useEffect, useMemo, useReducer, type Dispatch, type ReactNode } from 'react'
import { EXPLORER, clampStat } from './data'
import { primeSfx, setSfxEnabled } from './sfx'
import type { Action, GameState } from './types'

const initial: GameState = {
  screen: 'landing',
  overlay: 'none',
  playerName: EXPLORER.name,
  stats: { ...EXPLORER.stats },
  letterChoice: null,
  meetingChoice: null,
  moralChoice: null,
  clues: [],
  newspaperSolved: false,
  stampFound: false,
  meetingReady: false,
  pressReady: false,
  vaultUnlocked: false,
  archives: [],
  demo: false,
  presentation: false,
  sound: true,
  guide: true,
  toast: null,
  freedomPledge: null,
}

function mergeStats(s: GameState['stats'], delta: Partial<GameState['stats']>) {
  return {
    courage: clampStat(s.courage + (delta.courage ?? 0)),
    trust: clampStat(s.trust + (delta.trust ?? 0)),
    knowledge: clampStat(s.knowledge + (delta.knowledge ?? 0)),
    reputation: clampStat(s.reputation + (delta.reputation ?? 0)),
  }
}

function reducer(state: GameState, action: Action): GameState {
  switch (action.type) {
    case 'GOTO':
      return { ...state, screen: action.screen, overlay: 'none' }
    case 'OVERLAY':
      return { ...state, overlay: action.overlay }
    case 'NAME':
      return { ...state, playerName: action.name.slice(0, 28) }
    case 'STATS':
      return {
        ...state,
        stats: mergeStats(state.stats, action.delta),
        toast: { text: action.toast, id: Date.now() },
      }
    case 'LETTER': {
      const map = {
        attend: { delta: { courage: 10, trust: 6 }, toast: '+10 Courage  +6 Trust' },
        destroy: { delta: { courage: -6, knowledge: 8 }, toast: '-6 Courage  +8 Knowledge' },
        tell: { delta: { trust: 12, reputation: 6 }, toast: '+12 Trust  +6 Reputation' },
      }[action.choice]
      return {
        ...state,
        letterChoice: action.choice,
        meetingReady: action.choice !== 'destroy',
        pressReady: true,
        stats: mergeStats(state.stats, map.delta),
        toast: { text: map.toast, id: Date.now() },
        overlay: 'none',
      }
    }
    case 'MEETING': {
      const map = {
        will: { delta: { courage: 12, reputation: 4 }, toast: '+12 Courage' },
        why: { delta: { knowledge: 10, trust: -4 }, toast: '+10 Knowledge  -4 Trust' },
        time: { delta: { trust: 8, courage: -5 }, toast: '+8 Trust  -5 Courage' },
      }[action.choice]
      return {
        ...state,
        meetingChoice: action.choice,
        stats: mergeStats(state.stats, map.delta),
        toast: { text: map.toast, id: Date.now() },
        overlay: 'history-networks',
        archives: state.archives.includes('networks') ? state.archives : [...state.archives, 'networks'],
      }
    }
    case 'MORAL': {
      const map = {
        friend: { delta: { courage: 16, reputation: 8, knowledge: -4 }, toast: '+16 Courage  +8 Reputation' },
        message: { delta: { knowledge: 10, trust: 6, courage: -8 }, toast: '+10 Knowledge  -8 Courage' },
        another: { delta: { knowledge: 12, trust: 12, reputation: 6 }, toast: '+12 Knowledge  +12 Trust' },
      }[action.choice]
      return {
        ...state,
        moralChoice: action.choice,
        vaultUnlocked: true,
        stats: mergeStats(state.stats, map.delta),
        toast: { text: map.toast, id: Date.now() },
        overlay: 'none',
        screen: 'vault',
      }
    }
    case 'CLUE': {
      if (state.clues.includes(action.id)) return state
      const clues = [...state.clues, action.id]
      const solved = clues.length >= 3
      return {
        ...state,
        clues,
        newspaperSolved: solved,
        overlay: solved ? 'history-press' : state.overlay,
        archives: solved && !state.archives.includes('press') ? [...state.archives, 'press'] : state.archives,
        toast: solved ? { text: 'Message decoded', id: Date.now() } : { text: `Mark ${clues.length} of 3`, id: Date.now() },
        stats: solved ? mergeStats(state.stats, { knowledge: 10 }) : state.stats,
      }
    }
    case 'NEWSPAPER_SOLVED':
      return {
        ...state,
        newspaperSolved: true,
        clues: ['lotus', 'press', 'year'],
        overlay: 'history-press',
        archives: state.archives.includes('press') ? state.archives : [...state.archives, 'press'],
        stats: mergeStats(state.stats, { knowledge: 10 }),
        toast: { text: 'Message decoded', id: Date.now() },
      }
    case 'STAMP':
      return {
        ...state,
        stampFound: true,
        overlay: 'stamp',
        stats: mergeStats(state.stats, { knowledge: 4 }),
        toast: { text: '+4 Knowledge  Secret mark', id: Date.now() },
      }
    case 'UNLOCK_ARCHIVE':
      return {
        ...state,
        archives: state.archives.includes(action.id) ? state.archives : [...state.archives, action.id],
      }
    case 'TOGGLE_DEMO':
      return { ...state, demo: action.on }
    case 'TOGGLE_PRESENTATION':
      return { ...state, presentation: !state.presentation }
    case 'TOGGLE_SOUND':
      return { ...state, sound: !state.sound }
    case 'TOGGLE_GUIDE':
      return { ...state, guide: !state.guide }
    case 'SKIP_GUIDE':
      return { ...state, guide: false }
    case 'CLEAR_TOAST':
      return { ...state, toast: null }
    case 'PLEDGE':
      return { ...state, freedomPledge: action.pledge, screen: 'freedom' }
    case 'RESET':
      return { ...initial, presentation: state.presentation, sound: state.sound, guide: state.guide }
    case 'START_DEMO':
      return {
        ...initial,
        demo: true,
        presentation: state.presentation,
        sound: state.sound,
        guide: false,
        screen: 'intro',
        playerName: EXPLORER.name,
      }
    default:
      return state
  }
}

const Ctx = createContext<{ state: GameState; dispatch: Dispatch<Action> } | null>(null)

export function GameProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initial)

  useEffect(() => {
    if (state.screen === 'landing') return
    primeSfx()
  }, [state.screen])

  useEffect(() => {
    setSfxEnabled(state.sound)
  }, [state.sound])

  const value = useMemo(() => ({ state, dispatch }), [state])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useGame() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useGame outside provider')
  return ctx
}
