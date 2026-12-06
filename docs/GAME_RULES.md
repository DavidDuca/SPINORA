# SPINORA game rules, payouts and configuration

> **Prototype figures.** Everything below is original prototype mathematics for virtual-credit play. It has **not** been independently tested or certified and must not be quoted to players as an approved return-to-player (RTP) before certification. Reproduce the figures with `cd backend && npm run sim`.

All outcomes are generated on the server with Node's `crypto.randomInt` (OS CSPRNG) in `backend/src/games/rng.ts`. No game code reads a player's identity, balance, history, deposits or any administrator setting other than the published game configuration. A test fails the build if `Math.random` appears anywhere under `src/games`. Game logic lives in `backend/src/games/<game>/{config,engine}.ts`, separate from the API and the UI.

Bets are in credits (max 2 decimals), stored as integer minor units (1 credit = 100). Payouts are rounded **down** to a whole minor unit.

## Color Game (shared timed rounds)
- A round opens for `roundSeconds` (default 30). Players bet on one colour (default: red, blue, green, yellow, pink, white); several bets per round are allowed. The bet is debited immediately.
- When betting closes the server rolls `diceCount` (default 3) dice, each uniformly one of the colours, **once**. The result is stored and can never be redrawn.
- Each die matching your colour pays `perMatchMultiplier` × bet (default 1×). If at least one die matches, your stake is also returned (`returnStake`). No match: the bet is lost. Example (default): 10 credits on red, one red die → you receive 20; two red dice → 30; three → 40.
- **RTP (default config): 92.13%**, exact (binomial calculation).
- A round freezes the rules it opened with, so a configuration change affects only later rounds.
- Settings (Admin → Games): bet limits, betting window, result display time, pay per match, return stake, colours.

## Super Ace (original prototype rules)
Not affiliated with, or a copy of, any existing game. Rules are deliberately simple and configurable.
- Player and dealer each get 3 cards from a freshly shuffled 52-card deck (unbiased Fisher-Yates over the CSPRNG).
- Hand ranks, high to low: Straight Flush, Three of a Kind, Straight, Flush, Pair, High Card. A-2-3 is a straight (ace low); Q-K-A is the highest straight. Equal ranks are decided by card values (highest first; for a pair, the pair then the kicker). Suits never break ties.
- Player higher: **win**, total return `winReturnBp` = 19000 → 1.9× bet. Dealer higher: lose. Exactly equal: **push**, `pushReturnBp` = 10000 → bet returned.
- **Ace bonus:** a *winning* hand containing at least `aceBonusMinAces` (2) aces adds `aceBonusBp` (5000) → +0.5× bet.
- **RTP (default config): about 95.7%**, from a 1,000,000-round simulation (win 49.99%, lose 49.89%, push 0.11%). It is simulated, not exact.
- Settings: bet limits, win return, push return, ace bonus, aces needed.

## Scatter Slots (5 reels × 3 rows, 10 paylines)
- Each reel has a 24-stop strip. The server picks one random stop per reel; the grid is the 3 consecutive symbols from each stop (wrapping). Strips (fixed in `slots/config.ts`):
  - Reels 1 and 5: scatter 2, crown 2, gem 3, comet 4, orbit 4, moon 4, lantern 5
  - Reels 2, 3, 4: wild 2, scatter 2, crown 2, gem 2, comet 4, orbit 4, moon 4, lantern 4
- Paylines (row index per reel, 0 = top): `11111`, `00000`, `22222`, `01210`, `21012`, `00122`, `22100`, `10001`, `12221`, `01110`.
- A line pays for 3, 4 or 5 matching symbols **from the left**. Wild substitutes for every symbol except scatter, and also pays on its own. A scatter cannot start a line. Only the best result per line counts.
- Paytable, in multiples of the **line bet** (bet ÷ 10):

| Symbol | 3 | 4 | 5 |
|---|---|---|---|
| Wild / Crown | 13 | 40 | 130 |
| Gem | 10 | 26 | 80 |
| Comet | 6 | 16 | 50 |
| Orbit | 4 | 10 | 26 |
| Moon | 3.5 | 7 | 18 |
| Lantern | 1.5 | 4 | 10 |

- Scatters pay anywhere on the grid, in multiples of the **total bet**: 3 → 1.5×, 4 → 6×, 5 → 32×.
- **RTP (default config): 94.72%**, exact, by enumerating all 24⁵ = 7,962,624 reel-stop combinations (`exactRtp`).
- Settings (Admin → Games): bet limits, paytable, scatter pay. Reel strips and paylines are code-level configuration on purpose: they define the maths.

## Changing the maths
Any change to a payout table, strip, rule or RNG must be re-simulated (`npm run sim`), re-tested and, before real-money operation, independently certified. The admin screens validate ranges (for example payouts cannot decrease with more matching symbols), but they do not know what is *fair*; that is a certification question. There is no control that changes an already-drawn result or targets a player.
