/** Original illustrations for the three games (no third-party artwork). */
export function ColorGameArt({ className = '' }: { className?: string }) {
  const faces = ['#ff5c7a', '#6aa8ff', '#3ddc97', '#ffc247', '#ff8fd1', '#f2f0ff'];
  const pips = [[1, 1], [0, 0, 2, 2], [0, 0, 1, 1, 2, 2]];
  return (
    <svg viewBox="0 0 240 150" className={className} role="img" aria-label="Three colour dice">
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(${14 + i * 76} ${i === 1 ? 26 : 44}) rotate(${[-8, 6, -4][i]} 32 32)`}>
          <rect width="64" height="64" rx="14" fill={faces[[0, 3, 1][i]]} />
          <rect x="4" y="4" width="56" height="56" rx="11" fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="2" />
          {pips[i].reduce<number[][]>((a, _, k, arr) => (k % 2 === 0 ? [...a, [arr[k], arr[k + 1] ?? arr[k]]] : a), []).map(([x, y], k) => (
            <circle key={k} cx={16 + x * 16} cy={16 + y * 16} r="4.5" fill="rgba(12,10,29,.55)" />
          ))}
        </g>
      ))}
    </svg>
  );
}
export function SuperAceArt({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 150" className={className} role="img" aria-label="Fanned playing cards">
      {[-18, 0, 18].map((r, i) => (
        <g key={i} transform={`translate(120 150) rotate(${r}) translate(-36 -118)`}>
          <rect width="72" height="104" rx="10" fill={i === 1 ? '#f2f0ff' : '#e5e0ff'} stroke="#2c2750" strokeWidth="2" />
          {i === 1 ? (<>
            <text x="10" y="26" fontFamily="Figtree, sans-serif" fontWeight="800" fontSize="20" fill="#ff5c7a">A</text>
            <path d="M36 38c10 14 24 20 0 44-24-24-10-30 0-44z" fill="#ff5c7a" />
            <path d="M36 44l2.4 6.6 6.6 2.4-6.6 2.4L36 62l-2.4-6.6L27 53l6.6-2.4z" fill="#fff" />
          </>) : (<rect x="10" y="10" width="52" height="84" rx="6" fill="none" stroke="#8b5cf6" strokeWidth="2" strokeDasharray="4 5" />)}
        </g>
      ))}
    </svg>
  );
}
export function SlotsArt({ className = '' }: { className?: string }) {
  const sym = (k: number, x: number, y: number) => {
    const c = [['#ffc247', 'crown'], ['#35e0d0', 'gem'], ['#ff5c7a', 'comet'], ['#8b5cf6', 'orbit']][k % 4];
    return (<g key={`${x}${y}`} transform={`translate(${x} ${y})`}>
      {c[1] === 'crown' && <path d="M-11 8V-6l6 6 5-10 5 10 6-6V8z" fill={c[0]} />}
      {c[1] === 'gem' && <path d="M-10 -4L-5 -10H5L10 -4L0 10z" fill={c[0]} />}
      {c[1] === 'comet' && <><circle r="6" fill={c[0]} /><path d="M-4 4L-14 14" stroke={c[0]} strokeWidth="4" strokeLinecap="round" /></>}
      {c[1] === 'orbit' && <><circle r="8" fill="none" stroke={c[0]} strokeWidth="4" /><circle r="2.5" fill="#fff" /></>}
    </g>);
  };
  return (
    <svg viewBox="0 0 240 150" className={className} role="img" aria-label="Five-reel slot machine">
      <rect x="10" y="22" width="220" height="106" rx="16" fill="#1d1938" stroke="#2c2750" strokeWidth="3" />
      {[0, 1, 2, 3, 4].map((r) => (
        <g key={r}>
          <rect x={20 + r * 41} y="32" width="36" height="86" rx="8" fill="#0c0a1d" />
          {[0, 1, 2].map((row) => sym(r + row * 2 + (r > 2 ? 1 : 0), 38 + r * 41, 52 + row * 28))}
        </g>
      ))}
      <rect x="14" y="68" width="212" height="3" fill="#ff5c7a" opacity=".55" />
    </svg>
  );
}
export const GAME_ART = { 'color-game': ColorGameArt, 'super-ace': SuperAceArt, 'scatter-slots': SlotsArt } as const;
export const GAME_ACCENT: Record<string, string> = { 'color-game': 'from-coral/30', 'super-ace': 'from-violet/40', 'scatter-slots': 'from-aqua/25' };
