export interface ColorGameConfig {
  colors: string[];          // faces of each die
  diceCount: number;         // dice rolled per round
  perMatchMultiplier: number; // bonus (in bets) paid per die matching the chosen colour
  returnStake: boolean;      // stake is returned when at least one die matches
  roundSeconds: number;      // betting window
  resultSeconds: number;     // pause showing the result before the next round
}
export const colorGameDefaults = {
  enabled: true, minBet: 100, maxBet: 100000, // 1 - 1,000 virtual credits (minor units)
  config: { colors: ['red', 'blue', 'green', 'yellow', 'pink', 'white'], diceCount: 3, perMatchMultiplier: 1, returnStake: true, roundSeconds: 30, resultSeconds: 8 } as ColorGameConfig,
};
