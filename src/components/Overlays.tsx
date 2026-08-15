import type { ReactNode } from 'react'
import { useGame } from '../game/GameContext'
import { HISTORY } from '../game/data'
import { PLATES } from '../media'
import { ArchivePhoto } from './ArchivePhoto'

function Scrim({ children, wide }: { children: ReactNode; wide?: boolean }) {
  const { dispatch } = useGame()
  return (
    <div
      className="scrim"
      onClick={(e) => {
        if (e.target === e.currentTarget) dispatch({ type: 'OVERLAY', overlay: 'none' })
      }}
    >
      <div className={`${wide ? 'max-w-3xl' : 'max-w-xl'} w-full my-auto`}>{children}</div>
    </div>
  )
}

function CloseRow() {
  const { dispatch } = useGame()
  return (
    <div className="flex justify-end mt-5">
      <button type="button" className="quiet-btn" onClick={() => dispatch({ type: 'OVERLAY', overlay: 'none' })}>
        Put it back
      </button>
    </div>
  )
}

export function LetterOverlay() {
  const { state, dispatch } = useGame()
  return (
    <Scrim>
      <article className="sheet sheet-in creased torn p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <p className="eyebrow">Chapter 01 · The message</p>
          <span className="stamp">Fictional</span>
        </div>
        <h2 className="display text-3xl sm:text-4xl mt-2">A folded note in the wet lane</h2>
        <span className="tri-rule mt-3" />
        <p className="typed mt-5 leading-relaxed">
          If you still walk these streets after dark, come to the lantern. Bring no one. The meeting is not for heroes.
          It is for hands that can carry paper.
        </p>
        <p className="typed mt-4 text-[color:var(--ink-soft)]">Someone is watching.</p>

        {state.letterChoice ? (
          <p className="mt-6 text-[color:var(--ink-soft)]">The note is creased in your satchel now.</p>
        ) : (
          <div className="mt-7 grid gap-2.5">
            <button type="button" className="choice" onClick={() => dispatch({ type: 'LETTER', choice: 'attend' })}>
              <span className="lead">Courage +10 · Trust +6</span>
              Go to the lantern tonight
            </button>
            <button type="button" className="choice" onClick={() => dispatch({ type: 'LETTER', choice: 'destroy' })}>
              <span className="lead">Courage −6 · Knowledge +8</span>
              Tear it up and remember the words
            </button>
            <button type="button" className="choice" onClick={() => dispatch({ type: 'LETTER', choice: 'tell' })}>
              <span className="lead">Trust +12 · Reputation +6</span>
              Show it to someone you trust
            </button>
          </div>
        )}
        {state.letterChoice && <CloseRow />}
      </article>
    </Scrim>
  )
}

export function DialogueOverlay() {
  const { state, dispatch } = useGame()
  return (
    <Scrim>
      <article className="sheet sheet-in p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <p className="eyebrow">Chapter 02 · The lantern</p>
          <span className="stamp">Fictional</span>
        </div>
        <p className="mono text-[10px] tracking-[0.3em] uppercase mt-5 text-[color:var(--ink-faint)]">Meera</p>
        <p className="display text-2xl sm:text-3xl mt-1">“We need someone who can carry this message.”</p>
        <span className="tri-rule mt-4" />
        {state.meetingChoice ? (
          <>
            <p className="mt-5 text-[color:var(--ink-soft)]">The lantern holds. The work moves on.</p>
            <CloseRow />
          </>
        ) : (
          <div className="mt-6 grid gap-2.5">
            <button type="button" className="choice" onClick={() => dispatch({ type: 'MEETING', choice: 'will' })}>
              <span className="lead">Courage +12</span>
              I will do it
            </button>
            <button type="button" className="choice" onClick={() => dispatch({ type: 'MEETING', choice: 'why' })}>
              <span className="lead">Knowledge +10 · Trust −4</span>
              Why me?
            </button>
            <button type="button" className="choice" onClick={() => dispatch({ type: 'MEETING', choice: 'time' })}>
              <span className="lead">Trust +8 · Courage −5</span>
              I need time
            </button>
          </div>
        )}
      </article>
    </Scrim>
  )
}

export function HistoryOverlay({ kind }: { kind: 'networks' | 'press' }) {
  const { dispatch } = useGame()
  const card = HISTORY[kind]
  return (
    <Scrim>
      <article className="sheet sheet-in p-6 sm:p-8">
        <p className="eyebrow">History unlocked</p>
        <h2 className="display text-3xl sm:text-4xl mt-2">{card.title}</h2>
        <span className="tri-rule mt-3" />

        <div className="mt-5 grid gap-5 sm:grid-cols-[1fr_0.75fr] items-start">
          <div>
            <span className="stamp verified">Verified history</span>
            <p className="mt-3">{card.verified}</p>
          </div>
          <ArchivePhoto
            src={kind === 'press' ? PLATES.discussion.src : PLATES.aruna.src}
            caption={kind === 'press' ? PLATES.discussion.caption : PLATES.aruna.caption}
            credit={kind === 'press' ? PLATES.discussion.credit : PLATES.aruna.credit}
            ratio={kind === 'press' ? '4 / 3' : '3 / 4'}
          />
        </div>
        <div className="mt-5 pt-4 border-t border-[color:var(--rule)]/40">
          <span className="stamp">Fictional story</span>
          <p className="mt-3 text-[color:var(--ink-soft)]">{card.fictional}</p>
        </div>

        <a
          className="mono text-[10px] uppercase tracking-[0.18em] underline mt-5 inline-block"
          href={card.sourceUrl}
          target="_blank"
          rel="noreferrer"
        >
          Source · {card.sourceLabel}
        </a>

        <div className="flex justify-end mt-6">
          <button
            type="button"
            className="ink-btn"
            onClick={() => {
              dispatch({ type: 'OVERLAY', overlay: 'none' })
              if (kind === 'press') dispatch({ type: 'GOTO', screen: 'choice' })
            }}
          >
            Continue
          </button>
        </div>
      </article>
    </Scrim>
  )
}

export function NewspaperOverlay() {
  const { state, dispatch } = useGame()
  const found = (id: string) => state.clues.includes(id)
  return (
    <Scrim wide>
      <article className="sheet sheet-in p-4 sm:p-7 max-h-[86dvh] overflow-auto">
        <p className="eyebrow text-center">Cyclostyled · pass hand to hand · do not keep</p>
        <h2 className="masthead text-center mt-2" style={{ fontSize: 'clamp(2rem,7vw,3.6rem)' }}>
          The Street Still Speaks
        </h2>
        <span className="tri-rule mt-3" />
        <div className="flex flex-wrap items-center justify-center gap-x-3 py-1.5 mono text-[9px] uppercase tracking-[0.2em] text-[color:var(--ink-soft)]">
          <span>Bombay</span>
          <span className="tri-dot" />
          <span>August 1942</span>
          <span className="tri-dot" />
          <span>Fictional broadsheet</span>
        </div>
        <div className="rule-thick" />

        <div className="news-columns mt-4">
          <p className="dropcap">
            Rain on the tramlines, and a boy with a satchel who is in none of the official papers. Three marks were set
            into this sheet by the compositor. Find them and the courier line reads plainly.{' '}
            <button type="button" className={`mark ${found('lotus') ? 'found' : ''}`} onClick={() => dispatch({ type: 'CLUE', id: 'lotus' })}>
              ✿
            </button>{' '}
            Look again at the ornaments.
          </p>
          <p>
            When presses are watched, ink still travels. A cellar is not a parliament; it is only how news outlives a
            raid.{' '}
            <button type="button" className={`mark ${found('press') ? 'found' : ''}`} onClick={() => dispatch({ type: 'CLUE', id: 'press' })}>
              ¶
            </button>{' '}
            The paragraph mark sits where no paragraph begins.
          </p>
          <p>
            The year is printed twice on this sheet if you know where to look.{' '}
            <button type="button" className={`mark ${found('year') ? 'found' : ''}`} onClick={() => dispatch({ type: 'CLUE', id: 'year' })}>
              1942
            </button>{' '}
            Set once by the printer, once by someone else.
          </p>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--rule)]/40 pt-4">
          <p className="mono text-[10px] uppercase tracking-[0.22em]">
            Marks {state.clues.length} of 3{state.newspaperSolved ? ' · message decoded' : ''}
          </p>
          {state.demo && !state.newspaperSolved && (
            <button type="button" className="ink-btn" onClick={() => dispatch({ type: 'NEWSPAPER_SOLVED' })}>
              Reveal the marks
            </button>
          )}
          {!state.demo && <CloseRow />}
        </div>
      </article>
    </Scrim>
  )
}

export function StampOverlay() {
  return (
    <Scrim>
      <article className="sheet sheet-in p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <p className="eyebrow">Found · pasted notice</p>
          <span className="stamp">Fictional</span>
        </div>
        <h2 className="display text-3xl mt-2">A postal mark, half washed away</h2>
        <span className="tri-rule mt-3" />
        <p className="mt-5">
          Someone passed here before you. The mark itself is invented for this story. The habit behind it is not:
          couriers left signs for each other in ways a passing glance would miss.
        </p>
        <CloseRow />
      </article>
    </Scrim>
  )
}

export function ArchiveOverlays() {
  const { state } = useGame()

  if (state.overlay === 'archive-locked') {
    return (
      <Scrim>
        <article className="sheet sheet-in p-6 sm:p-8">
          <p className="eyebrow">Sealed</p>
          <h2 className="display text-3xl mt-2">This drawer opens after the choice.</h2>
          <span className="tri-rule mt-3" />
          <p className="mt-5">Finish the decision that follows the press cellar, then come back to it.</p>
          <CloseRow />
        </article>
      </Scrim>
    )
  }

  if (state.overlay === 'archive-quit') {
    const card = HISTORY.quit
    return (
      <Scrim wide>
        <article className="sheet sheet-in p-6 sm:p-8 max-h-[86dvh] overflow-auto">
          <p className="eyebrow">Freedom archive · drawer one</p>
          <h2 className="display text-3xl sm:text-4xl mt-2">{card.title}</h2>
          <span className="tri-rule mt-3" />

          <ol className="mt-5 space-y-3">
            {[
              ['1942', 'The war continues; the Raj refuses a wartime transfer of power.'],
              ['8 August', 'The AICC at Gowalia Tank, Bombay, adopts the Quit India resolution.'],
              ['9 August', 'Gandhi and the Congress leadership are arrested.'],
              ['After', 'Strikes, marches and disruption spread; repression is severe.'],
              ['Consequence', 'The demand becomes mass and irreversible — independence still arrives in 1947, not 1942.'],
            ].map(([when, what]) => (
              <li key={when} className="grid grid-cols-[86px_1fr] gap-3 border-b border-[color:var(--rule)]/25 pb-3">
                <span className="mono text-[10px] uppercase tracking-[0.18em] pt-1 text-[color:var(--saffron)]">{when}</span>
                <span>{what}</span>
              </li>
            ))}
          </ol>

          <div className="mt-5">
            <span className="stamp verified">Verified history</span>
            <p className="mt-3">{card.verified}</p>
          </div>
          <div className="mt-4">
            <span className="stamp">Fictional story</span>
            <p className="mt-3 text-[color:var(--ink-soft)]">{card.fictional}</p>
          </div>
          <a
            className="mono text-[10px] uppercase tracking-[0.18em] underline mt-4 inline-block"
            href={card.sourceUrl}
            target="_blank"
            rel="noreferrer"
          >
            Source · {card.sourceLabel}
          </a>
          <CloseRow />
        </article>
      </Scrim>
    )
  }

  if (state.overlay === 'archive-voices') {
    return (
      <Scrim wide>
        <article className="sheet sheet-in p-6 sm:p-8 max-h-[86dvh] overflow-auto">
          <p className="eyebrow">Freedom archive · drawer two</p>
          <h2 className="display text-3xl sm:text-4xl mt-2">Voices of 1942</h2>
          <span className="tri-rule mt-3" />
          <p className="mt-4 text-[color:var(--ink-soft)]">
            You never play as these people. They are the public record standing around an invented walk.
          </p>
          <ul className="mt-5 grid sm:grid-cols-2 gap-4">
            {HISTORY.voices.figures.map((f) => (
              <li key={f.name} className="border-t-2 border-[color:var(--ink)] pt-3">
                <p className="display text-2xl">{f.name}</p>
                <p className="mono text-[9px] uppercase tracking-[0.2em] text-[color:var(--saffron)] mt-1">{f.role}</p>
                <p className="mt-2 text-[0.95rem]">{f.note}</p>
              </li>
            ))}
          </ul>
          <a
            className="mono text-[10px] uppercase tracking-[0.18em] underline mt-5 inline-block"
            href={HISTORY.voices.sourceUrl}
            target="_blank"
            rel="noreferrer"
          >
            Source · {HISTORY.voices.sourceLabel}
          </a>
          <CloseRow />
        </article>
      </Scrim>
    )
  }

  return null
}
