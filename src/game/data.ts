import type { EndingId, GameState, Stats } from './types'

export const EXPLORER = {
  id: 'explorer',
  name: 'Rohan Kapoor',
  role: 'Explorer',
  ageNote: 'Fictional youth, about seventeen.',
  blurb:
    'A map-minded boy who notices lanes others walk past. He carries a notebook, a satchel, and more questions than answers.',
  strength: 'Finds hidden paths and overlooked details.',
  weakness: 'Inexperience. Courage arrives before caution.',
  stats: { courage: 42, trust: 36, knowledge: 48, reputation: 28 } satisfies Stats,
}

export const HISTORY = {
  networks: {
    title: 'Underground networks, 1942',
    verified:
      'After senior Congress leaders were arrested on 9 August 1942, communication did not stop. Couriers, students, and local workers carried messages, sheltered activists, and kept scattered protests informed when the official press was censored.',
    fictional:
      'Rohan, the lantern meeting, and the envelope in the alley are invented for this game. They stand in for thousands of unnamed messengers — not for any one documented person.',
    sourceLabel: 'Britannica — Quit India Movement',
    sourceUrl: 'https://www.britannica.com/event/Quit-India-Movement',
  },
  press: {
    title: 'Banned news and secret print',
    verified:
      'During Quit India, many newspapers faced censorship. Activists circulated cyclostyled leaflets and underground bulletins. In Bombay, Usha Mehta and others ran Congress Radio (August–November 1942) to broadcast banned news until the station was traced and shut down.',
    fictional:
      'The cellar press, the three hidden marks, and the decoded “message” in this chapter are gameplay. They are not a reconstruction of a specific 1942 newspaper issue.',
    sourceLabel: 'Britannica — Usha Mehta',
    sourceUrl: 'https://www.britannica.com/biography/Usha-Mehta',
  },
  quit: {
    title: 'Quit India, August 1942',
    verified:
      'On 8 August 1942, the All-India Congress Committee meeting at Gowalia Tank, Bombay, adopted the Quit India resolution, demanding an end to British rule. Gandhi’s public call that day is remembered as “Do or Die.” Mass arrests began on 9 August. Strikes, demonstrations, and sabotage followed in many provinces; the colonial government responded with detention and force. The movement did not itself produce independence in 1942, but it marked a decisive mass turn against remaining under the Raj.',
    fictional:
      'Rohan never stands on the Gowalia Tank platform. The vault cards let you read the public record after a private story.',
    sourceLabel: 'Britannica — Quit India Movement',
    sourceUrl: 'https://www.britannica.com/event/Quit-India-Movement',
  },
  voices: {
    title: 'Voices of 1942 (context only)',
    figures: [
      {
        name: 'Mahatma Gandhi',
        role: 'Congress leader',
        note: 'Moved the Quit India call in Bombay, 8 August 1942. Arrested the next day. You do not play as him.',
      },
      {
        name: 'Jawaharlal Nehru',
        role: 'Congress leader',
        note: 'Supported the resolution; arrested with other Working Committee members on 9 August 1942.',
      },
      {
        name: 'Usha Mehta',
        role: 'Congress Radio',
        note: 'Helped operate an underground radio in Bombay that aired banned news until November 1942.',
      },
      {
        name: 'Aruna Asaf Ali',
        role: 'Underground organiser',
        note: 'Associated with hoisting the Congress flag at Gowalia Tank and later underground work after the arrests.',
      },
    ],
    sourceLabel: 'Britannica — Quit India Movement',
    sourceUrl: 'https://www.britannica.com/event/Quit-India-Movement',
  },
}

export function clampStat(n: number) {
  return Math.max(0, Math.min(100, n))
}

export function pickEnding(stats: Stats, moral: GameState['moralChoice']): EndingId {
  if (moral === 'friend' || (stats.courage >= stats.knowledge && stats.courage >= stats.trust && stats.courage >= stats.reputation)) {
    if (moral === 'friend') return 'courage'
  }
  if (moral === 'another' || stats.knowledge >= 70) return 'knowledge'
  if (stats.reputation >= stats.trust && stats.reputation >= stats.courage) return 'community'
  if (moral === 'message') return 'silent'
  const ranked: { id: EndingId; v: number }[] = [
    { id: 'courage', v: stats.courage },
    { id: 'silent', v: stats.trust },
    { id: 'community', v: stats.reputation },
    { id: 'knowledge', v: stats.knowledge },
  ]
  ranked.sort((a, b) => b.v - a.v)
  return ranked[0].id
}

export const ENDINGS: Record<EndingId, { title: string; lines: string[] }> = {
  courage: {
    title: 'The courageous path',
    lines: [
      'Rohan ran toward the person in danger, not the safer errand.',
      'Risk left a mark. So did the choice to stay human first.',
    ],
  },
  silent: {
    title: 'The silent resistance',
    lines: [
      'Rohan kept the paper moving when voices were watched.',
      'Quiet work does not photograph well. It still happened.',
    ],
  },
  community: {
    title: 'The community path',
    lines: [
      'Rohan stayed with ordinary people — food, shelter, a warning in time.',
      'Nations are not only led. They are also neighbours.',
    ],
  },
  knowledge: {
    title: 'The knowledge path',
    lines: [
      'Rohan copied what must not be lost: a date, a name, a route.',
      'Memory was another kind of courage.',
    ],
  },
}

export const TITLE = 'PROJECT 1942'

export const CHAPTERS: Record<'alley' | 'press' | 'vault', { kicker: string; title: string; body: string }> = {
  alley: {
    kicker: 'Chapter 01 · The lane',
    title: 'Nobody is coming to tell you what to do.',
    body: 'Rain on cobbles. A folded note someone dropped. Walk to the glow, or skip the guide and find it yourself.',
  },
  press: {
    kicker: 'Chapter 03 · The cellar',
    title: 'The type is still wet.',
    body: 'Three marks hide in the sheets. Read the press, then the proof pile, until the message comes clear.',
  },
  vault: {
    kicker: 'The archive',
    title: 'Now the public record.',
    body: 'Drawers hold what can be verified. Open them. The boy was invented. August 1942 was not.',
  },
}

export function nextGuide(state: GameState): { id: string | null; title: string; body: string } {
  if (!state.guide || state.demo) return { id: null, title: '', body: '' }
  switch (state.screen) {
    case 'alley':
      if (!state.letterChoice) {
        return { id: 'letter', title: 'The note', body: 'Look for the gold ring on the cobbles. Walk to it. Press E to pick it up.' }
      }
      if (state.meetingReady && !state.meetingChoice) {
        return { id: 'meeting', title: 'The lantern door', body: 'The doorway under the lamp. Knock. They will ask what you will do.' }
      }
      if (!state.stampFound) {
        return { id: 'stamp', title: 'Optional', body: 'A pasted notice on the wall still has a secret mark. You can skip it.' }
      }
      return { id: null, title: 'The route', body: 'You have what the lane will give. Follow the route when you are ready.' }
    case 'press':
      if (!state.newspaperSolved) {
        return { id: 'press', title: 'The press', body: 'The machine, then the fresh sheets. Three marks. Decode them.' }
      }
      return { id: null, title: 'The choice', body: 'The cellar is finished. The next screen will not wait long.' }
    case 'vault':
      if (!state.archives.includes('quit')) {
        return { id: 'quit', title: 'Quit India', body: 'The left drawer is the public record of August 1942.' }
      }
      if (!state.archives.includes('voices')) {
        return { id: 'voices', title: 'Voices', body: 'The right drawer. Names you do not play as.' }
      }
      return { id: null, title: 'Close the archive', body: 'You have read enough. Leave when you are ready.' }
    default:
      return { id: null, title: '', body: '' }
  }
}

export const PLEDGES = [
  { id: 'learn', label: 'Learn', verb: 'learn' },
  { id: 'innovate', label: 'Innovate', verb: 'innovate' },
  { id: 'protect', label: 'Protect', verb: 'protect' },
  { id: 'serve', label: 'Serve', verb: 'serve' },
  { id: 'create', label: 'Create', verb: 'create' },
  { id: 'build', label: 'Build', verb: 'build' },
  { id: 'speak', label: 'Speak', verb: 'speak' },
  { id: 'help', label: 'Help', verb: 'help' },
] as const
