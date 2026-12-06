/** Original slot symbols (SVG). */
export const SYMBOLS = ['wild', 'scatter', 'crown', 'gem', 'comet', 'orbit', 'moon', 'lantern'] as const;
export type SymId = (typeof SYMBOLS)[number];
export const SYMBOL_NAMES: Record<string, string> = { wild: 'Wild', scatter: 'Scatter', crown: 'Crown', gem: 'Gem', comet: 'Comet', orbit: 'Orbit', moon: 'Moon', lantern: 'Lantern' };

export function SlotSymbol({ id, size = 56 }: { id: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-32 -32 64 64" role="img" aria-label={SYMBOL_NAMES[id] ?? id}>
      {id === 'crown' && <><path d="M-22 16V-10l11 11 11-20 11 20 11-11V16z" fill="#ffc247" /><rect x="-22" y="16" width="44" height="6" rx="2" fill="#e09a1a" /><circle cx="0" cy="-2" r="3.5" fill="#ff5c7a" /></>}
      {id === 'gem' && <><path d="M-22 -8L-12 -22H12L22 -8L0 22z" fill="#35e0d0" /><path d="M-22 -8H22M-6 -8L0 22L6 -8M-12 -22L-6 -8M12 -22L6 -8" stroke="#0c0a1d" strokeOpacity=".35" strokeWidth="2" fill="none" /></>}
      {id === 'comet' && <><path d="M-6 6L-26 26" stroke="#ff5c7a" strokeWidth="9" strokeLinecap="round" opacity=".55" /><circle cx="6" cy="-6" r="15" fill="#ff5c7a" /><circle cx="1" cy="-11" r="4" fill="#fff" opacity=".6" /></>}
      {id === 'orbit' && <><circle r="20" fill="none" stroke="#8b5cf6" strokeWidth="8" /><circle cx="14" cy="-14" r="5" fill="#fff" /></>}
      {id === 'moon' && <path d="M12 -24A26 26 0 1 0 12 24A20 20 0 1 1 12 -24z" fill="#f2f0ff" />}
      {id === 'lantern' && <><rect x="-5" y="-26" width="10" height="7" rx="2" fill="#9d97c9" /><rect x="-16" y="-20" width="32" height="38" rx="12" fill="#ff8a3d" /><path d="M-6 -20V18M6 -20V18" stroke="#0c0a1d" strokeOpacity=".3" strokeWidth="2" /><rect x="-7" y="18" width="14" height="6" rx="2" fill="#9d97c9" /></>}
      {id === 'wild' && <><circle r="26" fill="#8b5cf6" /><path d="M0 -17l5 12 12 5-12 5-5 12-5-12-12-5 12-5z" fill="#fff" /><text y="30" textAnchor="middle" fontSize="0">wild</text></>}
      {id === 'scatter' && <><circle r="26" fill="#1d1938" stroke="#ffc247" strokeWidth="4" /><path d="M0 -18l4.6 9.6 10.4 1.4-7.6 7.3 1.9 10.4L0 5.6l-9.3 5.1 1.9-10.4L-15 -7z" fill="#ffc247" transform="translate(0 4)" /></>}
    </svg>
  );
}
