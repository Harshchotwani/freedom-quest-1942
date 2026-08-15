export type Screen =
  | 'landing'
  | 'intro'
  | 'character'
  | 'alley'
  | 'press'
  | 'map'
  | 'choice'
  | 'vault'
  | 'ending'
  | 'freedom'

export type Stats = {
  courage: number
  trust: number
  knowledge: number
  reputation: number
}

export type StatKey = keyof Stats

export type Overlay =
  | 'none'
  | 'letter'
  | 'dialogue'
  | 'history-networks'
  | 'newspaper'
  | 'history-press'
  | 'choice'
  | 'archive-quit'
  | 'archive-voices'
  | 'archive-locked'
  | 'stamp'

export type LetterChoice = 'attend' | 'destroy' | 'tell'
export type MeetingChoice = 'will' | 'why' | 'time'
export type MoralChoice = 'friend' | 'message' | 'another'

export type EndingId = 'courage' | 'silent' | 'community' | 'knowledge'

export type GameState = {
  screen: Screen
  overlay: Overlay
  playerName: string
  stats: Stats
  letterChoice: LetterChoice | null
  meetingChoice: MeetingChoice | null
  moralChoice: MoralChoice | null
  clues: string[]
  newspaperSolved: boolean
  stampFound: boolean
  meetingReady: boolean
  pressReady: boolean
  vaultUnlocked: boolean
  archives: string[]
  demo: boolean
  presentation: boolean
  sound: boolean
  guide: boolean
  toast: { text: string; id: number } | null
  freedomPledge: string | null
}

export type Action =
  | { type: 'GOTO'; screen: Screen }
  | { type: 'OVERLAY'; overlay: Overlay }
  | { type: 'NAME'; name: string }
  | { type: 'STATS'; delta: Partial<Stats>; toast: string }
  | { type: 'LETTER'; choice: LetterChoice }
  | { type: 'MEETING'; choice: MeetingChoice }
  | { type: 'MORAL'; choice: MoralChoice }
  | { type: 'CLUE'; id: string }
  | { type: 'NEWSPAPER_SOLVED' }
  | { type: 'STAMP' }
  | { type: 'UNLOCK_ARCHIVE'; id: string }
  | { type: 'TOGGLE_DEMO'; on: boolean }
  | { type: 'TOGGLE_PRESENTATION' }
  | { type: 'TOGGLE_SOUND' }
  | { type: 'TOGGLE_GUIDE' }
  | { type: 'SKIP_GUIDE' }
  | { type: 'CLEAR_TOAST' }
  | { type: 'PLEDGE'; pledge: string }
  | { type: 'RESET' }
  | { type: 'START_DEMO' }
