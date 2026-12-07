/** Rule set: "Super Ace Showdown" (three-card showdown vs. the dealer). */
export interface SuperAceConfig {
  pushReturnBp: number; // returned on a tie (10000 = stake back)
}
export const superAceDefaults = {
  enabled: true, minBet: 100, maxBet: 50000,
  config: { pushReturnBp: 10000 } as SuperAceConfig,
};
