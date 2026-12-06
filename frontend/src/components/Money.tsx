import { credits } from '../utils/format';
export const Money = ({ minor, signed = false, className = '' }: { minor: number; signed?: boolean; className?: string }) => (
  <span className={`tabular-nums ${signed ? (minor > 0 ? 'text-ok' : minor < 0 ? 'text-coral' : '') : ''} ${className}`}>
    {signed && minor > 0 ? '+' : ''}{credits(minor)}
  </span>
);
