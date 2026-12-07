import { Link } from 'react-router-dom';

export function LogoMark({ size = 36, spin = false }: { size?: number; spin?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs><linearGradient id="spin-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8b5cf6" /><stop offset=".55" stopColor="#ff5c7a" /><stop offset="1" stopColor="#ffc247" /></linearGradient></defs>
      <g className={spin ? 'origin-center animate-orbit' : ''} style={{ transformOrigin: '32px 32px' }}>
        <path d="M32 8a24 24 0 1 1-23.6 19.6" fill="none" stroke="url(#spin-g)" strokeWidth="7" strokeLinecap="round" />
      </g>
      <path d="M32 20l3.2 8.8L44 32l-8.8 3.2L32 44l-3.2-8.8L20 32l8.8-3.2z" fill="#fff" />
    </svg>
  );
}
export function Logo({ to = '/', size = 34 }: { to?: string; size?: number }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5" aria-label="SPINORA home">
      <LogoMark size={size} />
      <span className="spinora-logo-word font-display text-xl font-extrabold tracking-[-0.04em]">SPINORA</span>
    </Link>
  );
}
