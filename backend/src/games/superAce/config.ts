/** Original prototype rule set: "Super Ace Showdown" (three-card showdown vs. the dealer). */
export interface SuperAceConfig {
  winReturnBp: number;  // total returned on a win, in basis points of the bet (19000 = 1.9x, i.e. pays 0.9 to 1)
  pushReturnBp: number; // returned on a tie (10000 = stake back)
  aceBonusBp: number;   // extra paid on a WIN when the player's hand holds >= aceBonusMinAces aces
  aceBonusMinAces: number;
}
export const superAceDefaults = {
  enabled: true, minBet: 100, maxBet: 50000,
  config: { winReturnBp: 19000, pushReturnBp: 10000, aceBonusBp: 5000, aceBonusMinAces: 2 } as SuperAceConfig,
};
