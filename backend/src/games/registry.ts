import { GameId, InstantResult } from './types';
import { colorGameDefaults } from './colorGame/config';
import { superAceDefaults } from './superAce/config';
import { slotsDefaults } from './slots/config';
import { play as acePlay, SUPER_ACE_WHEEL } from './superAce/engine';
import { play as slotsPlay } from './slots/engine';

export interface GameDef {
  id: GameId; name: string; description: string; kind: 'instant' | 'rounds';
  defaults: { enabled: boolean; minBet: number; maxBet: number; config: any };
  play?: (cfg: any, bet: number) => InstantResult;
  publicConfig: (cfg: any) => unknown;
}
export const GAMES: Record<GameId, GameDef> = {
  'color-game': { id: 'color-game', name: 'Color Game', kind: 'rounds', defaults: colorGameDefaults,
    description: 'Pick a colour before the round closes. Three dice are rolled; matching dice pay.',
    publicConfig: (c) => ({ colors: c.colors, diceCount: c.diceCount, perMatchMultiplier: c.perMatchMultiplier, returnStake: c.returnStake, roundSeconds: c.roundSeconds }) },
  'super-ace': { id: 'super-ace', name: 'Super Ace', kind: 'instant', defaults: superAceDefaults, play: acePlay,
    description: 'Three-card showdown against the dealer. Wins spin the eight-slot prize wheel.',
    publicConfig: (c) => ({ rules: 'Player and dealer each receive 3 cards from a freshly shuffled 52-card deck. Hand ranks high to low: Straight Flush, Three of a Kind, Straight, Flush, Pair, High Card. A-2-3 is a straight. Ties on rank are broken by card values; suits never break ties; an exact tie returns the configured push amount. Every win spins an eight-slot wheel: three 1× returns, two 2× returns, and one each of 3×, 5× and 10× the bet.', pushReturn: c.pushReturnBp / 10000, wheelMultipliers: SUPER_ACE_WHEEL }) },
  'scatter-slots': { id: 'scatter-slots', name: 'Scatter Slots', kind: 'instant', defaults: slotsDefaults, play: slotsPlay,
    description: 'Five reels, ten paylines, wilds and scatters.',
    publicConfig: (c) => ({ reels: c.reels.length, rows: 3, lines: c.lines, paytable: c.paytable, scatterPay: c.scatterPay, wild: 'wild substitutes for every symbol except scatter' }) },
};
export const isGameId = (x: string): x is GameId => x in GAMES;
