export type Sym = 'wild' | 'scatter' | 'crown' | 'gem' | 'comet' | 'orbit' | 'moon' | 'lantern';
export interface SlotsConfig {
  reels: Sym[][];                                 // 5 strips, outcome = random stop on each strip, 3 visible rows
  lines: number[][];                              // row index per reel for each payline
  paytable: Partial<Record<Sym, Record<3 | 4 | 5, number>>>; // multiple of the LINE bet (bet / lines.length)
  scatterPay: Record<3 | 4 | 5, number>;          // multiple of the TOTAL bet, scatters pay anywhere
}
const strip = (counts: Partial<Record<Sym, number>>, seed: number): Sym[] => {
  const items = Object.entries(counts).flatMap(([s, n]) => Array<Sym>(n!).fill(s as Sym));
  let x = seed; const next = () => (x = (x * 1103515245 + 12345) & 0x7fffffff); // fixed seed: strips are stable, auditable config
  for (let i = items.length - 1; i > 0; i--) { const j = next() % (i + 1); [items[i], items[j]] = [items[j], items[i]]; }
  return items;
};
const outer = { scatter: 2, crown: 2, gem: 3, comet: 4, orbit: 4, moon: 4, lantern: 5 };
const inner = { wild: 2, scatter: 2, crown: 2, gem: 2, comet: 4, orbit: 4, moon: 4, lantern: 4 };
export const slotsDefaults = {
  enabled: true, minBet: 100, maxBet: 50000,
  config: {
    reels: [strip(outer, 11), strip(inner, 23), strip(inner, 37), strip(inner, 41), strip(outer, 59)],
    lines: [[1,1,1,1,1],[0,0,0,0,0],[2,2,2,2,2],[0,1,2,1,0],[2,1,0,1,2],[0,0,1,2,2],[2,2,1,0,0],[1,0,0,0,1],[1,2,2,2,1],[0,1,1,1,0]],
    paytable: {
      wild: { 3: 13, 4: 40, 5: 130 }, crown: { 3: 13, 4: 40, 5: 130 }, gem: { 3: 10, 4: 26, 5: 80 },
      comet: { 3: 6, 4: 16, 5: 50 }, orbit: { 3: 4, 4: 10, 5: 26 }, moon: { 3: 3.5, 4: 7, 5: 18 }, lantern: { 3: 1.5, 4: 4, 5: 10 },
    },
    scatterPay: { 3: 1.5, 4: 6, 5: 32 },
  } as SlotsConfig,
};
