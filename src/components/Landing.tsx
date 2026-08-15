import { TITLE } from '../game/data'
import { useGame } from '../game/GameContext'
import { PLATES } from '../media'
import { beginScore } from './AudioLayer'
import { ArchivePhoto } from './ArchivePhoto'
import { NewsPhoto } from './NewsPhoto'

export function Landing() {
  const { state, dispatch } = useGame()

  function enter() {
    beginScore()
    dispatch({ type: 'GOTO', screen: 'intro' })
  }

  function demo() {
    beginScore()
    dispatch({ type: 'START_DEMO' })
  }

  return (
    <main className="paper-bg min-h-dvh">
      <div className="relative z-10 mx-auto max-w-6xl px-4 py-7 sm:px-10 sm:py-10">
        <div className="rule-thin" />
        <div className="flex items-end justify-between gap-3 pt-2 pb-1">
          <p className="mono text-[9px] uppercase tracking-[0.24em] text-[color:var(--ink-faint)] leading-tight">
            Vol. I<br />
            No. 1942
          </p>
          <p className="eyebrow text-center">An Independence Day build · Playable history</p>
          <p className="mono text-[9px] uppercase tracking-[0.24em] text-[color:var(--ink-faint)] text-right leading-tight">
            Price<br />
            One Anna
          </p>
        </div>
        <h1 className="masthead text-center">{TITLE}</h1>
        <div className="rule-thick mt-3" />
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 py-1.5 mono text-[10px] uppercase tracking-[0.24em] text-[color:var(--ink-soft)]">
          <span>Bombay · August 1942</span>
          <span className="tri-dot" />
          <span>First person · Three rooms</span>
          <span className="tri-dot" />
          <span>Four endings</span>
        </div>
        <div className="rule-thin" />

        <div className="mt-6 grid gap-8 lg:grid-cols-[1.35fr_1fr] items-start">
          <div>
            <h2 className="headline text-center text-[clamp(2.2rem,7vw,4.4rem)]">Quit India</h2>
            <p className="text-center mono text-[10px] tracking-[0.3em] uppercase text-[color:var(--ink-faint)] mt-1.5">
              The leaders are arrested · The news goes quiet · One boy keeps walking
            </p>
            <span className="tri-rule mt-4" />

            <div className="mt-5 grid gap-5 sm:grid-cols-[1.1fr_0.9fr] items-start">
              <ArchivePhoto
                src={PLATES.gowalia.src}
                caption={PLATES.gowalia.caption}
                credit={PLATES.gowalia.credit}
                ratio="5 / 4"
                fallback={<NewsPhoto className="w-full h-full" />}
              />
              <div>
                <h3 className="display text-xl leading-snug">
                  You are not a leader. You are the boy who happened to be passing.
                </h3>
                <p className="mt-2.5 text-[15px] dropcap">
                  August 1942. On the ninth, the Congress leadership is arrested before dawn and the papers go silent.
                  You walk one lane in first person and pick up what other people dropped — a folded note, a wet proof
                  sheet, a decision you cannot take back.
                </p>
              </div>
            </div>

            <div className="rule-thin mt-6" />
            <div className="news-columns mt-4">
              <p>
                <strong className="headline text-[15px] block mb-1">Walk it, don’t scroll it</strong>
                Three rooms are built in real 3D — a rain-soaked lane, a cellar press, a records vault. Click to look,
                walk with W A S D, hold Shift to hurry, and press E at anything that glows.
              </p>
              <p>
                <strong className="headline text-[15px] block mb-1">Choices that cost something</strong>
                Courage, trust, knowledge and reputation move with every decision. One late choice is deliberately
                unfair: a friend in a raid, or a packet that has to reach the next hand.
              </p>
              <p>
                <strong className="headline text-[15px] block mb-1">History kept honest</strong>
                The boy is invented. The resolution of 8 August 1942, the arrests that followed, and the underground
                Congress Radio are not. Every card says which is which.
              </p>
            </div>
          </div>

          <aside className="sheet p-5 sm:p-6 dock-cta">
            <p className="eyebrow">File 1942</p>
            <h2 className="display text-3xl mt-1 leading-none">Enter the lane</h2>
            <div className="rule-thin mt-3 mb-4" />
            <div className="flex flex-col gap-3">
              <button type="button" className="ink-btn solid" onClick={enter}>
                Enter
              </button>
              <button type="button" className="ink-btn" onClick={demo}>
                Demo · 3 min
              </button>
            </div>

            <div className="settings-row">
              <button type="button" className="quiet-btn" onClick={() => dispatch({ type: 'TOGGLE_SOUND' })}>
                Sound {state.sound ? 'on' : 'off'}
              </button>
              <button type="button" className="quiet-btn" onClick={() => dispatch({ type: 'TOGGLE_GUIDE' })}>
                Guide {state.guide ? 'on' : 'off'}
              </button>
              <button type="button" className="quiet-btn" onClick={() => dispatch({ type: 'TOGGLE_PRESENTATION' })}>
                {state.presentation ? 'Presenting' : 'Present'}
              </button>
            </div>

            <div className="rule-thin mt-5 mb-3" />
            <ArchivePhoto
              src={PLATES.aicc.src}
              caption={PLATES.aicc.caption}
              credit={PLATES.aicc.credit}
              ratio="4 / 3"
            />
            <div className="mt-4">
              <ArchivePhoto
                src={PLATES.teargas.src}
                caption={PLATES.teargas.caption}
                credit={PLATES.teargas.credit}
                ratio="4 / 3"
              />
            </div>
            <p className="mono text-[9px] uppercase tracking-[0.16em] text-[color:var(--ink-faint)] mt-4 leading-relaxed">
              Photographs are public-domain archive material. Paper and newsprint scans by D Sharon Pruitt, Pink Sherbet
              Photography, used under CC BY 2.0. Full sources and licences: public/assets/CREDITS.md. The story, the lane
              and every character in it are fiction.
            </p>
          </aside>
        </div>

        <span className="tri-rule mt-8" />
      </div>
    </main>
  )
}
