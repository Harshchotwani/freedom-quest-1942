import { PLEDGES } from '../game/data'
import { useGame } from '../game/GameContext'
import { paperDataUrl } from '../three/textures'

export function FreedomScreen() {
  const { state, dispatch } = useGame()

  function download() {
    const canvas = document.createElement('canvas')
    const W = 1080
    const H = 1350
    canvas.width = W
    canvas.height = H
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const paper = new Image()
    paper.onload = () => {
      const pattern = ctx.createPattern(paper, 'repeat')
      ctx.fillStyle = pattern ?? '#ded0ac'
      ctx.fillRect(0, 0, W, H)

      ctx.fillStyle = 'rgba(120, 92, 48, 0.14)'
      ctx.fillRect(0, 0, W, H)

      ctx.strokeStyle = '#241d15'
      ctx.lineWidth = 3
      ctx.strokeRect(46, 46, W - 92, H - 92)

      const barY = 150
      const barW = (W - 160) / 3
      ctx.fillStyle = '#c9701f'
      ctx.fillRect(80, barY, barW, 12)
      ctx.fillStyle = '#efe6cd'
      ctx.fillRect(80 + barW, barY, barW, 12)
      ctx.fillStyle = '#14663a'
      ctx.fillRect(80 + barW * 2, barY, barW, 12)

      ctx.fillStyle = '#4b3f2e'
      ctx.font = '22px "IBM Plex Mono", monospace'
      ctx.fillText('M Y   F R E E D O M', 80, 122)

      ctx.fillStyle = '#241d15'
      ctx.font = '900 78px "Playfair Display", serif'
      ctx.fillText(state.playerName.slice(0, 22), 80, 268)

      ctx.font = 'italic 44px "Playfair Display", serif'
      wrap(ctx, `“My freedom means the freedom to ${state.freedomPledge ?? 'remember'}.”`, 80, 400, W - 180, 62)

      ctx.strokeStyle = 'rgba(36,29,21,0.35)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(80, H - 300)
      ctx.lineTo(W - 80, H - 300)
      ctx.stroke()

      ctx.fillStyle = '#4b3f2e'
      ctx.font = '26px "Newsreader", Georgia, serif'
      ctx.fillText('They fought for the freedom we inherited.', 80, H - 240)
      ctx.fillText('This is what I will build with it.', 80, H - 200)

      ctx.fillStyle = '#241d15'
      ctx.font = '20px "IBM Plex Mono", monospace'
      ctx.fillText('FREEDOM QUEST 1942   ·   INDIA 1947 → 2026', 80, H - 120)

      const a = document.createElement('a')
      a.download = `my-freedom-${state.playerName.toLowerCase().replace(/\s+/g, '-')}.png`
      a.href = canvas.toDataURL('image/png')
      a.click()
    }
    paper.src = paperDataUrl()
  }

  return (
    <main className="paper-bg min-h-dvh flex items-center">
      <div className="relative z-10 mx-auto max-w-2xl w-full px-5 py-12">
        <p className="eyebrow">2026</p>
        <h1 className="display text-4xl sm:text-5xl mt-2">
          India’s freedom journey changed a nation. What will you do with the freedom you have today?
        </h1>
        <span className="tri-rule mt-4" />

        {!state.freedomPledge ? (
          <>
            <p className="mt-5">Pick the word you would sign your name under.</p>
            <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {PLEDGES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="ink-btn"
                  onClick={() => dispatch({ type: 'PLEDGE', pledge: p.verb })}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </>
        ) : (
          <article className="sheet sheet-in mt-7 p-7 sm:p-9">
            <p className="eyebrow">My freedom</p>
            <span className="tri-rule mt-3" />
            <p className="display text-4xl mt-5">{state.playerName}</p>
            <p className="display italic text-2xl mt-5">
              “My freedom means the freedom to {state.freedomPledge}.”
            </p>
            <p className="mt-7 text-[color:var(--ink-soft)]">
              They fought for the freedom we inherited. This is what I will build with it.
            </p>
            <p className="mono text-[10px] uppercase tracking-[0.3em] mt-6">India · 1947 → 2026</p>

            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <button type="button" className="ink-btn solid" onClick={download}>
                Download card
              </button>
              <button type="button" className="ink-btn" onClick={() => dispatch({ type: 'RESET' })}>
                Walk it again
              </button>
            </div>
          </article>
        )}
      </div>
    </main>
  )
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number) {
  const words = text.split(' ')
  let line = ''
  let yy = y
  for (const w of words) {
    const test = `${line}${w} `
    if (ctx.measureText(test).width > max && line) {
      ctx.fillText(line.trim(), x, yy)
      line = `${w} `
      yy += lh
    } else line = test
  }
  ctx.fillText(line.trim(), x, yy)
}
