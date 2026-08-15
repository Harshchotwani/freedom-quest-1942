/** Sepia plate of the fictional explorer, drawn to sit inside a paper file. */
export function ExplorerPortrait({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 280 360" role="img" aria-label="Portrait plate of a fictional explorer boy with a satchel">
      <defs>
        <linearGradient id="fp-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b9a67e" />
          <stop offset="1" stopColor="#8d7b57" />
        </linearGradient>
        <radialGradient id="fp-lamp" cx="72%" cy="22%" r="62%">
          <stop offset="0" stopColor="#f6e3b4" stopOpacity="0.85" />
          <stop offset="1" stopColor="#f6e3b4" stopOpacity="0" />
        </radialGradient>
        <pattern id="fp-tone" width="3" height="3" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="1.5" r="0.7" fill="#2c2417" opacity="0.35" />
        </pattern>
      </defs>

      <rect width="280" height="360" fill="url(#fp-bg)" />
      <rect width="280" height="360" fill="url(#fp-lamp)" />
      <rect width="280" height="360" fill="url(#fp-tone)" opacity="0.55" />

      <ellipse cx="140" cy="322" rx="76" ry="15" fill="#3a2f1e" opacity="0.4" />

      <path d="M104 300c16-8 74-8 96 0 4 16-20 26-48 26s-52-10-48-26z" fill="#2f2718" />
      <path d="M110 176c-16 30-14 78 8 116h48c20-34 22-86 4-116z" fill="#5f4c2c" />
      <path d="M120 192h42l5 92h-52z" fill="#2f4632" opacity="0.9" />
      <path d="M98 178c20-8 68-8 88 4l-8 22c-22-9-56-9-78 1z" fill="#7d6844" />

      <circle cx="140" cy="128" r="37" fill="#c2a075" />
      <path d="M105 128c3-34 23-51 39-53 21-2 39 16 43 47 2 10-8 16-18 10-12 17-35 21-53 8-8 6-13 2-11-12z" fill="#231a12" />
      <path d="M124 130c5 2 7 6 5 10" stroke="#3a2a1c" strokeWidth="2" fill="none" />
      <path d="M154 130c-5 2-7 6-5 10" stroke="#3a2a1c" strokeWidth="2" fill="none" />
      <path d="M130 148c7 5 15 5 22 0" stroke="#7a4a32" strokeWidth="1.6" fill="none" />

      <rect x="166" y="198" width="48" height="38" rx="3" fill="#4e3d22" transform="rotate(-16 190 217)" />
      <rect x="172" y="204" width="36" height="24" fill="#e2d5b2" transform="rotate(-16 190 216)" />

      <circle cx="92" cy="228" r="11" fill="#e8c274" opacity="0.95" />
      <circle cx="92" cy="228" r="20" fill="#f2d89a" opacity="0.22" />
      <line x1="92" y1="239" x2="92" y2="270" stroke="#6a5836" strokeWidth="3" />

      <rect x="10" y="10" width="260" height="340" fill="none" stroke="#2c2417" strokeWidth="3" />
      <rect x="18" y="18" width="244" height="324" fill="none" stroke="#2c2417" strokeWidth="1" opacity="0.4" />
    </svg>
  )
}
