import { shuffle } from '../rng';

export const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'] as const;
export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'] as const;
export interface Card { rank: (typeof RANKS)[number]; suit: (typeof SUITS)[number]; value: number }
export const buildDeck = (): Card[] => SUITS.flatMap((suit) => RANKS.map((rank, i) => ({ rank, suit, value: i + 2 })));
export const freshShuffledDeck = (): Card[] => shuffle(buildDeck());
