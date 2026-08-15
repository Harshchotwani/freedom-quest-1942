import { useState, type ReactNode } from 'react'

type Props = {
  src: string
  caption: string
  credit?: string
  fallback?: ReactNode
  className?: string
  ratio?: string
}

/**
 * A halftone-styled plate for a real archive photograph. If the file has not
 * been placed in public/assets/images the fallback illustration is shown
 * instead, so the page never renders a broken frame.
 */
export function ArchivePhoto({ src, caption, credit, fallback, className = '', ratio = '4 / 3' }: Props) {
  const [failed, setFailed] = useState(false)

  // Nothing is better than an empty frame if the plate has not been added.
  if (failed && !fallback) return null

  return (
    <figure className={`plate ${className}`}>
      <div className="plate-frame" style={{ aspectRatio: ratio }}>
        {failed ? (
          fallback ?? <div className="plate-empty" />
        ) : (
          <img src={src} alt={caption} loading="lazy" onError={() => setFailed(true)} />
        )}
        <span className="plate-halftone" aria-hidden />
      </div>
      <figcaption className="plate-caption">
        {caption}
        {credit && !failed ? <span className="plate-credit"> — {credit}</span> : null}
      </figcaption>
    </figure>
  )
}
