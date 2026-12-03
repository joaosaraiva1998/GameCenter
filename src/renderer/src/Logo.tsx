/**
 * Game Hub mark: a glowing green sphere with the stacked "Game / Hub" wordmark
 * (big G and H, as in the sketch). Original artwork, no third-party logos.
 */
export function LogoMark({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <radialGradient id="gh-sphere" cx="35%" cy="28%" r="75%">
          <stop offset="0%" stopColor="#7dff9e" />
          <stop offset="38%" stopColor="#27c25a" />
          <stop offset="78%" stopColor="#0f7a33" />
          <stop offset="100%" stopColor="#08471e" />
        </radialGradient>
        <radialGradient id="gh-shine" cx="35%" cy="20%" r="45%">
          <stop offset="0%" stopColor="#fff" stopOpacity=".55" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <filter id="gh-shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="1.2" stdDeviation="1" floodColor="#fff" floodOpacity=".45" />
        </filter>
      </defs>
      <circle cx="32" cy="32" r="30" fill="url(#gh-sphere)" />
      <circle cx="32" cy="32" r="30" fill="url(#gh-shine)" />
      <circle cx="32" cy="32" r="29" fill="none" stroke="#ffffff" strokeOpacity=".25" strokeWidth="1.5" />
      <g fill="#0b0c0e" filter="url(#gh-shadow)" fontFamily="'Segoe UI Variable Display','Segoe UI',system-ui,sans-serif" fontWeight="800">
        <text x="11" y="31" fontSize="21">G</text>
        <text x="26" y="30" fontSize="11" fontWeight="700">ame</text>
        <text x="21" y="50" fontSize="21">H</text>
        <text x="36" y="49" fontSize="11" fontWeight="700">ub</text>
      </g>
    </svg>
  );
}

export function LogoWordmark() {
  return (
    <span className="wordmark">
      <span><b>G</b>ame</span>
      <span className="indent"><b>H</b>ub</span>
    </span>
  );
}
