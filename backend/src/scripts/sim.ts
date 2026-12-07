import { randomInt } from 'node:crypto';
import { colorGameDefaults } from '../games/colorGame/config';
import { theoreticalRtp } from '../games/colorGame/engine';
import { superAceDefaults } from '../games/superAce/config';
import { play as aceRound, roulettePayout, SUPER_ACE_WHEEL } from '../games/superAce/engine';
import { slotsDefaults } from '../games/slots/config';
import { exactRtp } from '../games/slots/engine';

const pct = (x: number) => (x * 100).toFixed(2) + '%';
console.log('Color Game  exact RTP :', pct(theoreticalRtp(colorGameDefaults.config)));
const N = Number(process.argv[2] ?? 1_000_000); let ret = 0, w = 0, l = 0, p = 0;
for (let i = 0; i < N; i++) {
  const r = aceRound(superAceDefaults.config, 10000);
  ret += r.outcome.result === 'win' ? roulettePayout(10000, randomInt(SUPER_ACE_WHEEL.length)).payout : r.payout;
  r.outcome.result === 'win' ? w++ : r.outcome.result === 'lose' ? l++ : p++;
}
console.log(`Super Ace   simulated RTP (${N} rounds, CSPRNG): ${pct(ret / (N * 10000))}  win ${pct(w / N)} lose ${pct(l / N)} push ${pct(p / N)}`);
const t = Date.now(); console.log('Slots       exact RTP :', pct(exactRtp(slotsDefaults.config)), `(all ${slotsDefaults.config.reels.map((r) => r.length).join('x')} stop combinations, ${Date.now() - t}ms)`);
