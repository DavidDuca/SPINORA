import { describe, it, expect } from 'vitest';
import fs from 'fs'; import path from 'path';
import { evaluate, compare, settle, earnsFreeDeal, roulettePayout, SUPER_ACE_WHEEL } from '../src/games/superAce/engine';
import { buildDeck, freshShuffledDeck, Card } from '../src/games/superAce/cards';
import { superAceDefaults } from '../src/games/superAce/config';
import { slotsDefaults } from '../src/games/slots/config';
import { evaluateGrid, payoutFor, windowAt, exactRtp, play as slotPlay } from '../src/games/slots/engine';
import { colorGameDefaults } from '../src/games/colorGame/config';
import { payoutFor as colorPay, theoreticalRtp, rollDice } from '../src/games/colorGame/engine';

const c = (s: string): Card => { const rank = s.slice(0, -1) as Card['rank']; const suit = ({ S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' } as const)[s.slice(-1) as 'S']; 
  return { rank, suit, value: ['2','3','4','5','6','7','8','9','10','J','Q','K','A'].indexOf(rank) + 2 }; };
const h = (...x: string[]) => x.map(c);

describe('randomness source', () => {
  it('never uses Math.random inside game code', () => {
    const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
    for (const f of walk(path.join(__dirname, '../src/games'))) expect(fs.readFileSync(f, 'utf8'), f).not.toMatch(/Math\.random/);
  });
  it('shuffled deck is a full permutation of 52 unique cards', () => {
    const d = freshShuffledDeck(); expect(d).toHaveLength(52);
    expect(new Set(d.map((x) => x.rank + x.suit)).size).toBe(52); expect(buildDeck()).toHaveLength(52);
  });
});

describe('Super Ace hand evaluation', () => {
  const rk = (...x: string[]) => evaluate(h(...x)).name;
  it('ranks hands', () => {
    expect(rk('5H', '6H', '7H')).toBe('Straight Flush'); expect(rk('9S', '9H', '9D')).toBe('Three of a Kind');
    expect(rk('5S', '6H', '7D')).toBe('Straight'); expect(rk('2H', '9H', 'KH')).toBe('Flush');
    expect(rk('QS', 'QH', '3D')).toBe('Pair'); expect(rk('2S', '9H', 'KD')).toBe('High Card');
  });
  it('treats A-2-3 as the lowest straight and Q-K-A as the highest', () => {
    expect(rk('AS', '2H', '3D')).toBe('Straight');
    expect(compare(evaluate(h('AS', '2H', '3D')), evaluate(h('2S', '3H', '4D')))).toBeLessThan(0);
    expect(compare(evaluate(h('QS', 'KH', 'AD')), evaluate(h('JS', 'QH', 'KD')))).toBeGreaterThan(0);
    expect(rk('KS', 'AH', '2D')).toBe('High Card');
  });
  it('breaks ties by values, never by suit; exact tie is a push', () => {
    expect(compare(evaluate(h('9S', '9H', '4D')), evaluate(h('9D', '9C', '3D')))).toBeGreaterThan(0);
    expect(compare(evaluate(h('AS', 'KH', '2D')), evaluate(h('AD', 'KC', '2H')))).toBe(0);
  });
  it('determines card outcomes and returns the configured push amount', () => {
    const cfg = superAceDefaults.config;
    const win = settle(h('9S', '9H', '4D'), h('2S', '7H', 'KD'), 10000, cfg);
    expect(win.payout).toBe(0); expect((win.outcome as any).result).toBe('win');
    const aceWin = settle(h('AS', 'AH', '4D'), h('2S', '7H', 'KD'), 10000, cfg);
    expect(aceWin.payout).toBe(0); expect((aceWin.outcome as any).result).toBe('win');
    expect(settle(h('2S', '7H', 'KD'), h('9S', '9H', '4D'), 10000, cfg).payout).toBe(0);
    expect(settle(h('AS', 'KH', '2D'), h('AD', 'KC', '2H'), 10000, cfg).payout).toBe(10000);
    expect(settle(h('9S', '9H', '4D'), h('2S', '7H', 'KD'), 101, cfg).payout % 1).toBe(0);
  });
  it('awards free deals on qualifying wins and uses the eight configured wheel slots', () => {
    expect(earnsFreeDeal(h('5S', '6H', '7D'), 'win')).toBe(true);
    expect(earnsFreeDeal(h('AS', 'AH', '4D'), 'win')).toBe(true);
    expect(earnsFreeDeal(h('AS', 'KH', '2D'), 'win')).toBe(false);
    expect(earnsFreeDeal(h('5S', '6H', '7D'), 'lose')).toBe(false);
    expect(SUPER_ACE_WHEEL).toEqual([1, 2, 1, 2, 1, 2, 1, 2]);
    expect(SUPER_ACE_WHEEL.filter((multiplier) => multiplier === 1)).toHaveLength(4);
    expect(SUPER_ACE_WHEEL.filter((multiplier) => multiplier === 2)).toHaveLength(4);
    expect(SUPER_ACE_WHEEL.every((multiplier, index) => multiplier !== 1 || SUPER_ACE_WHEEL[(index + 1) % SUPER_ACE_WHEEL.length] !== 1)).toBe(true);
    SUPER_ACE_WHEEL.forEach((multiplier, slot) => expect(roulettePayout(100, slot)).toEqual({ payout: 100 * multiplier, multiplier }));
    expect(() => roulettePayout(Number.MAX_SAFE_INTEGER, 7)).toThrow(RangeError);
  });
});

describe('Slots', () => {
  const cfg = slotsDefaults.config;
  const grid = (rows: string[][]) => rows as any; // grid[reel][row]
  const filler = ['lantern', 'moon', 'comet'];
  it('has valid reel strips and paylines', () => {
    expect(cfg.reels).toHaveLength(5); cfg.reels.forEach((r) => expect(r.length).toBe(24));
    cfg.lines.forEach((l) => { expect(l).toHaveLength(5); l.forEach((x) => expect([0, 1, 2]).toContain(x)); });
    expect(cfg.reels[0].includes('wild')).toBe(false); expect(cfg.reels[4].includes('wild')).toBe(false);
  });
  it('pays 5-of-a-kind on a line, with wild substitution and scatter rules', () => {
    const g = grid([['moon', 'crown', 'moon'], ['lantern', 'crown', 'lantern'], ['moon', 'wild', 'moon'], ['lantern', 'crown', 'lantern'], ['moon', 'crown', 'moon']]);
    const ev = evaluateGrid(cfg, g);
    const l1 = ev.lineWins.find((w) => w.line === 1)!; expect(l1).toMatchObject({ symbol: 'crown', count: 5, multiplier: 130 });
    const sc = grid([['scatter', 'lantern', 'moon'], ['lantern', 'scatter', 'comet'], ['moon', 'comet', 'scatter'], ['lantern', 'moon', 'comet'], ['moon', 'comet', 'lantern']]);
    const e2 = evaluateGrid(cfg, sc); expect(e2.scatters).toBe(3); expect(e2.scatterMultiplier).toBe(1.5);
    expect(e2.lineWins).toHaveLength(0);
    expect(payoutFor(cfg, 10000, e2)).toBe(15000); // 3 scatters = 1.5x total bet, nothing else
  });
  it('does not let a scatter start a line, and two of a kind never pays', () => {
    const g = grid([['scatter', 'scatter', 'scatter'], ['crown', 'crown', 'crown'], ['crown', 'moon', 'comet'], ['lantern', 'moon', 'comet'], ['moon', 'comet', 'lantern']]);
    const ev = evaluateGrid(cfg, g);
    expect(ev.lineWins.filter((w) => w.line === 2 || w.line === 1)).toHaveLength(0);
  });
  it('windowAt wraps around the strip', () => {
    const w = windowAt(cfg, [23, 23, 23, 23, 23]); expect(w[0][1]).toBe(cfg.reels[0][0]); expect(w[0][2]).toBe(cfg.reels[0][1]);
  });
  it('play returns an integer payout consistent with its own outcome', () => {
    for (let i = 0; i < 300; i++) {
      const r = slotPlay(cfg, 12345); const o: any = r.outcome;
      expect(Number.isInteger(r.payout)).toBe(true);
      expect(r.payout).toBe(payoutFor(cfg, 12345, { lineWins: o.lineWins, scatters: o.scatters, scatterMultiplier: o.scatterMultiplier }));
    }
  });
  it('default configuration has an exact RTP in a sane range (prototype, uncertified)', () => {
    const rtp = exactRtp(cfg); expect(rtp).toBeGreaterThan(0.9); expect(rtp).toBeLessThan(0.99);
  }, 90000);
});

describe('Color Game', () => {
  const cfg = colorGameDefaults.config;
  it('pays per matching die and returns the stake only when at least one matches', () => {
    expect(colorPay(1000, 'red', ['blue', 'green', 'white'], cfg)).toBe(0);
    expect(colorPay(1000, 'red', ['red', 'green', 'white'], cfg)).toBe(2000);
    expect(colorPay(1000, 'red', ['red', 'red', 'white'], cfg)).toBe(3000);
    expect(colorPay(1000, 'red', ['red', 'red', 'red'], cfg)).toBe(4000);
  });
  it('exact RTP matches the closed form, and rolls only use configured colours', () => {
    expect(theoreticalRtp(cfg)).toBeCloseTo(0.9213, 3);
    for (let i = 0; i < 200; i++) rollDice(cfg).forEach((x) => expect(cfg.colors).toContain(x));
  });
});
