import { Server } from 'socket.io';
import { GameRound } from '../models/GameRound';
import { effective, resolveRound } from '../services/game.service';
import { rollDice } from '../games/colorGame/engine';

export const recentResults = async (n = 15) =>
  (await GameRound.find({ gameId: 'color-game', status: { $in: ['closed', 'resolved'] } }).sort({ roundNumber: -1 }).limit(n)).map((r) => ({ roundNumber: r.roundNumber, result: r.result }));
export const roundView = (r: any) => ({ roundNumber: r.roundNumber, status: r.status, closesAt: r.closesAt, serverNow: Date.now(), colors: r.configSnapshot?.colors });

/** Drives shared Color Game rounds. Results are generated exactly once, when betting closes. Single-instance by design. */
export class ColorGameManager {
  private timer?: NodeJS.Timeout; private stopped = false;
  constructor(private io: Server | null) {}

  async start() {
    for (const r of await GameRound.find({ gameId: 'color-game', status: 'closed' })) await resolveRound(r._id); // crash recovery
    const open = await GameRound.findOne({ gameId: 'color-game', status: 'betting' }).sort({ roundNumber: -1 });
    if (open) { this.io?.emit('color:round', roundView(open)); return this.schedule(open); }
    await this.openRound();
  }
  stop() { this.stopped = true; if (this.timer) clearTimeout(this.timer); }
  private schedule(round: any) {
    if (this.stopped) return;
    this.timer = setTimeout(() => void this.closeRound(round._id).catch((e) => console.error('closeRound', e)), Math.max(0, round.closesAt.getTime() - Date.now()));
  }
  async openRound() {
    if (this.stopped) return null;
    const e = await effective('color-game');
    if (!e.enabled) { this.io?.emit('color:round', { status: 'unavailable', serverNow: Date.now() }); this.timer = setTimeout(() => void this.openRound(), 10000); return null; }
    const last = await GameRound.findOne({ gameId: 'color-game' }).sort({ roundNumber: -1 });
    const now = Date.now();
    const round = await GameRound.create({ gameId: 'color-game', roundNumber: (last?.roundNumber ?? 0) + 1, status: 'betting', opensAt: new Date(now),
      closesAt: new Date(now + e.config.roundSeconds * 1000), configSnapshot: e.config });
    this.io?.emit('color:round', roundView(round)); this.schedule(round);
    return round;
  }
  /** Closes betting, draws the result with the CSPRNG, settles bets. Idempotent. */
  async closeRound(roundId: unknown) {
    const r0 = await GameRound.findById(roundId); if (!r0) return null;
    const result = rollDice(r0.configSnapshot as any);
    const closed = await GameRound.findOneAndUpdate({ _id: roundId, status: 'betting' }, { $set: { status: 'closed', result } }, { new: true });
    if (closed) {
      await resolveRound(closed._id);
      this.io?.emit('color:result', { roundNumber: closed.roundNumber, result: closed.result, recent: await recentResults() });
    }
    if (!this.stopped) { const e = await effective('color-game'); this.timer = setTimeout(() => void this.openRound().catch((x) => console.error('openRound', x)), e.config.resultSeconds * 1000); }
    return closed;
  }
}
export let colorGame: ColorGameManager | null = null;
export const setColorGame = (m: ColorGameManager | null) => { colorGame = m; };
