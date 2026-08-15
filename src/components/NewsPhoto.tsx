/** A halftone-ish engraving of the lane, used where a period newspaper would run a photo. */
export function NewsPhoto({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 400 300" role="img" aria-label="Engraving of a narrow lane at night with a hanging lantern">
      <defs>
        <linearGradient id="np-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8d7c5c" />
          <stop offset="1" stopColor="#c3b28c" />
        </linearGradient>
        <radialGradient id="np-glow" cx="50%" cy="34%" r="34%">
          <stop offset="0" stopColor="#fff3d2" stopOpacity="0.95" />
          <stop offset="1" stopColor="#fff3d2" stopOpacity="0" />
        </radialGradient>
        <pattern id="np-halftone" width="3" height="3" patternUnits="userSpaceOnUse">
          <circle cx="1.5" cy="1.5" r="0.72" fill="#2c2417" opacity="0.5" />
        </pattern>
      </defs>

      <rect width="400" height="300" fill="url(#np-sky)" />
      <rect width="400" height="300" fill="url(#np-halftone)" opacity="0.5" />

      <polygon points="0,0 130,0 116,300 0,300" fill="#3b3122" />
      <polygon points="400,0 272,0 288,300 400,300" fill="#453a28" />
      <polygon points="130,0 272,0 268,150 134,150" fill="#5d5138" />

      <rect x="20" y="46" width="42" height="58" fill="#d6c294" opacity="0.85" />
      <rect x="20" y="46" width="42" height="58" fill="none" stroke="#2c2417" strokeWidth="2" />
      <rect x="326" y="88" width="40" height="54" fill="#d6c294" opacity="0.7" />
      <rect x="326" y="88" width="40" height="54" fill="none" stroke="#2c2417" strokeWidth="2" />

      <circle cx="200" cy="104" r="86" fill="url(#np-glow)" />
      <line x1="200" y1="0" x2="200" y2="70" stroke="#2c2417" strokeWidth="3" />
      <polygon points="186,70 214,70 210,104 190,104" fill="#2c2417" />
      <rect x="191" y="76" width="18" height="22" fill="#fff0c6" />

      <ellipse cx="200" cy="268" rx="120" ry="26" fill="#efe0b8" opacity="0.35" />
      <path d="M150 300 L186 176 L214 176 L250 300 Z" fill="#2c2417" opacity="0.22" />

      <path d="M196 300 L192 214 L186 190 C184 176 200 168 206 178 L212 192 L214 214 L210 300 Z" fill="#1f1a12" />
      <circle cx="200" cy="166" r="13" fill="#1f1a12" />
      <path d="M214 196 L236 214 L232 224 L210 210 Z" fill="#1f1a12" />

      {Array.from({ length: 34 }, (_, i) => (
        <line
          key={i}
          x1={(i * 17) % 400}
          y1={-10}
          x2={((i * 17) % 400) - 26}
          y2={310}
          stroke="#e8dcbc"
          strokeWidth="0.9"
          opacity="0.28"
        />
      ))}

      <rect width="400" height="300" fill="none" stroke="#2c2417" strokeWidth="3" />
    </svg>
  )
}
