import { Card, freshShuffledDeck } from './cards';
import { SuperAceConfig } from './config';

export const HAND_NAMES = ['', 'High Card', 'Pair', 'Flush', 'Straight', 'Three of a Kind', 'Straight Flush'] as const;
export interface Eval { rank: number; name: string; tiebreak: number[] }

export function evaluate(hand: Card[]): Eval {
  const v = hand.map((c) => c.value).sort((a, b) => b - a);
  const flush = hand.every((c) => c.suit === hand[0].suit);
  const distinct = new Set(v).size === 3;
  const wheel = v[0] === 14 && v[1] === 3 && v[2] === 2; // A-2-3 is a straight (ace low)
  const straight = distinct && (v[0] - v[2] === 2 || wheel);
  const high = wheel ? 3 : v[0];
  let rank: number, tiebreak: number[];
  if (straight && flush) { rank = 6; tiebreak = [high]; }
  else if (v[0] === v[2]) { rank = 5; tiebreak = [v[0]]; }
  else if (straight) { rank = 4; tiebreak = [high]; }
  else if (flush) { rank = 3; tiebreak = v; }
  else if (v[0] === v[1] || v[1] === v[2]) { const pair = v[1]; rank = 2; tiebreak = [pair, v.find((x) => x !== pair)!]; }
  else { rank = 1; tiebreak = v; }
  return { rank, name: HAND_NAMES[rank], tiebreak };
}
/** >0 if a beats b, <0 if b beats a, 0 tie. Suits never break ties. */
export function compare(a: Eval, b: Eval): number {
  if (a.rank !== b.rank) return a.rank - b.rank;
  for (let i = 0; i < a.tiebreak.length; i++) if (a.tiebreak[i] !== b.tiebreak[i]) return a.tiebreak[i] - b.tiebreak[i];
  return 0;
}
export function settle(player: Card[], dealer: Card[], bet: number, cfg: SuperAceConfig) {
  const pe = evaluate(player), de = evaluate(dealer), c = compare(pe, de);
  const aces = player.filter((x) => x.rank === 'A').length;
  let result: 'win' | 'lose' | 'push', payout = 0, aceBonus = 0;
  if (c > 0) {
    result = 'win'; payout = Math.floor((bet * cfg.winReturnBp) / 10000);
    if (aces >= cfg.aceBonusMinAces) { aceBonus = Math.floor((bet * cfg.aceBonusBp) / 10000); payout += aceBonus; }
  } else if (c < 0) result = 'lose';
  else { result = 'push'; payout = Math.floor((bet * cfg.pushReturnBp) / 10000); }
  return { payout, outcome: { playerHand: player, dealerHand: dealer, playerRank: pe.name, dealerRank: de.name, result, aceBonus } };
}

export function earnsFreeDeal(player: Card[], result: string) {
  return result === 'win' && (evaluate(player).rank >= 4 || player.filter((card) => card.rank === 'A').length >= 2);
}

export type MultiplierChoice = 'keep' | 'double' | 'ten';
export function multiplierPayout(bet: number, basePayout: number, choice: MultiplierChoice, hit: boolean) {
  if (choice === 'keep') return { payout: basePayout, multiplier: 1 };
  const multiplier = choice === 'double' ? 2 : 10;
  const profit = Math.max(0, basePayout - bet);
  return { payout: bet + (hit ? profit * multiplier : 0), multiplier };
}

export function play(cfg: SuperAceConfig, bet: number) {
  const d = freshShuffledDeck();
  return settle(d.slice(0, 3), d.slice(3, 6), bet, cfg);
}
