import { randInt } from '../rng';
import { ColorGameConfig } from './config';

export const rollDice = (cfg: ColorGameConfig): string[] =>
  Array.from({ length: cfg.diceCount }, () => cfg.colors[randInt(cfg.colors.length)]);

/** Total returned to the player for a bet on `color`. 0 when no die matches. */
export function payoutFor(bet: number, color: string, result: string[], cfg: ColorGameConfig): number {
  const matches = result.filter((c) => c === color).length;
  if (matches === 0) return 0;
  return (cfg.returnStake ? bet : 0) + Math.floor(bet * cfg.perMatchMultiplier * matches);
}

/** Exact theoretical return-to-player (binomial). */
export function theoreticalRtp(cfg: ColorGameConfig): number {
  const n = cfg.diceCount, p = 1 / cfg.colors.length;
  const C = (n: number, k: number): number => (k === 0 ? 1 : (C(n - 1, k - 1) * n) / k);
  let rtp = 0;
  for (let k = 1; k <= n; k++) rtp += C(n, k) * p ** k * (1 - p) ** (n - k) * ((cfg.returnStake ? 1 : 0) + cfg.perMatchMultiplier * k);
  return rtp;
}
