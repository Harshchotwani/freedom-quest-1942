import { ExplorerPortrait } from './ExplorerPortrait'
import { EXPLORER, TITLE } from '../game/data'
import { useGame } from '../game/GameContext'

export function CharacterSelect() {
  const { state, dispatch } = useGame()

  return (
    <main className="paper-bg min-h-dvh flex items-center">
      <div className="relative z-10 mx-auto max-w-4xl w-full px-4 py-10 sm:px-8">
        <p className="eyebrow">{TITLE} · personal file · opened once</p>
        <h1 className="display text-4xl sm:text-5xl mt-2">One boy. One night. One lane.</h1>
        <span className="tri-rule mt-4" />

        <div className="mt-7 grid gap-6 md:grid-cols-[260px_1fr] items-start">
          <div className="sheet p-2">
            <ExplorerPortrait className="w-full h-auto" />
          </div>

          <article className="sheet p-5 sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow">Name on the file</p>
                <input
                  className="mt-1 w-full bg-transparent border-b-2 border-[color:var(--rule)] display text-3xl py-1 outline-none"
                  value={state.playerName}
                  onChange={(e) => dispatch({ type: 'NAME', name: e.target.value })}
                  aria-label="Explorer name"
                />
              </div>
              <span className="stamp shrink-0">Fictional</span>
            </div>

            <p className="mt-4">{EXPLORER.blurb}</p>

            <dl className="mt-5 grid sm:grid-cols-2 gap-4">
              <div>
                <dt className="eyebrow">Strength</dt>
                <dd className="mt-1">{EXPLORER.strength}</dd>
              </div>
              <div>
                <dt className="eyebrow">Weakness</dt>
                <dd className="mt-1">{EXPLORER.weakness}</dd>
              </div>
            </dl>

            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(
                [
                  ['Courage', EXPLORER.stats.courage, 'saffron'],
                  ['Trust', EXPLORER.stats.trust, ''],
                  ['Knowledge', EXPLORER.stats.knowledge, 'navy'],
                  ['Reputation', EXPLORER.stats.reputation, 'green'],
                ] as const
              ).map(([label, value, tone]) => (
                <div key={label} className="hud-stat">
                  <div className="flex justify-between">
                    <span>{label}</span>
                    <span>{value}</span>
                  </div>
                  <div className={`hud-track ${tone}`}>
                    <i style={{ width: `${value}%` }} />
                  </div>
                </div>
              ))}
            </div>

            <p className="mt-5 text-sm text-[color:var(--ink-soft)]">{EXPLORER.ageNote}</p>

            <button
              type="button"
              className="ink-btn solid mt-7"
              onClick={() => dispatch({ type: 'GOTO', screen: 'alley' })}
            >
              Step into the lane
            </button>
          </article>
        </div>
      </div>
    </main>
  )
}
