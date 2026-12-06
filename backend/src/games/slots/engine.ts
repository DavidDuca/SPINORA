import { randInt } from '../rng';
import { SlotsConfig, Sym } from './config';

export type Grid = Sym[][]; // grid[reel][row]
export const windowAt = (cfg: SlotsConfig, stops: number[]): Grid =>
  cfg.reels.map((strip, r) => [0, 1, 2].map((row) => strip[(stops[r] + row) % strip.length]));

/** Win multiplier in "line-bet units" per line plus scatter in "total-bet" units. */
export function evaluateGrid(cfg: SlotsConfig, grid: Grid) {
  const lineWins: { line: number; symbol: Sym; count: number; multiplier: number }[] = [];
  cfg.lines.forEach((rows, li) => {
    const syms = rows.map((row, reel) => grid[reel][row]);
    if (syms[0] === 'scatter') return;
    const target = syms.find((s) => s !== 'wild') ?? 'wild';
    let run = 0;
    for (const s of syms) { if (s === target || s === 'wild') run++; else break; }
    let best = 0, bestSym: Sym = target;
    if (run >= 3 && cfg.paytable[target]) { best = cfg.paytable[target]![Math.min(run, 5) as 3 | 4 | 5]; }
    let wildRun = 0; for (const s of syms) { if (s === 'wild') wildRun++; else break; }
    if (wildRun >= 3 && cfg.paytable.wild) { const w = cfg.paytable.wild[Math.min(wildRun, 5) as 3 | 4 | 5]; if (w > best) { best = w; bestSym = 'wild'; run = wildRun; } }
    if (best > 0) lineWins.push({ line: li + 1, symbol: bestSym, count: Math.min(run, 5), multiplier: best });
  });
  const scatters = grid.flat().filter((s) => s === 'scatter').length;
  const scatterMultiplier = scatters >= 3 ? cfg.scatterPay[Math.min(scatters, 5) as 3 | 4 | 5] : 0;
  return { lineWins, scatters, scatterMultiplier };
}
export function payoutFor(cfg: SlotsConfig, bet: number, ev: ReturnType<typeof evaluateGrid>): number {
  const lineTotal = ev.lineWins.reduce((s, w) => s + w.multiplier, 0);
  return Math.floor((bet * lineTotal) / cfg.lines.length) + Math.floor(bet * ev.scatterMultiplier);
}
export function play(cfg: SlotsConfig, bet: number) {
  const stops = cfg.reels.map((s) => randInt(s.length));
  const grid = windowAt(cfg, stops);
  const ev = evaluateGrid(cfg, grid);
  return { payout: payoutFor(cfg, bet, ev), outcome: { stops, grid, ...ev } };
}
/** Exact RTP by enumerating every reel-stop combination. */
export function exactRtp(cfg: SlotsConfig): number {
  const n = cfg.reels.map((r) => r.length); const BET = cfg.lines.length * 1000;
  let total = 0, count = 0;
  for (let a = 0; a < n[0]; a++) for (let b = 0; b < n[1]; b++) for (let c = 0; c < n[2]; c++) for (let d = 0; d < n[3]; d++) for (let e = 0; e < n[4]; e++) {
    const grid = windowAt(cfg, [a, b, c, d, e]);
    total += payoutFor(cfg, BET, evaluateGrid(cfg, grid)); count++;
  }
  return total / (count * BET);
}
