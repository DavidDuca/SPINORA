import mongoose from 'mongoose';
import { randomInt } from 'node:crypto';
import { GAMES, GameDef } from '../games/registry';
import { GameId } from '../games/types';
import { GameSession } from '../models/GameSession';
import { GameRound } from '../models/GameRound';
import { SuperAceFreeDeal } from '../models/SuperAceFreeDeal';
import { applyTransaction, getBalance } from './wallet.service';
import { getSettings } from './settings.service';
import { getIo } from './notification.service';
import { AppError } from '../utils/errors';
import { payoutFor as colorPayout } from '../games/colorGame/engine';
import { earnsFreeDeal, roulettePayout, SUPER_ACE_WHEEL } from '../games/superAce/engine';
import { Card } from '../games/superAce/cards';
import { InstantResult } from '../games/types';

type SuperAceOutcome = Record<string, unknown> & { playerHand: Card[]; result: 'win' | 'lose' | 'push' };
function outcomeRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Game engine returned an invalid outcome');
  return value as Record<string, unknown>;
}
function isSuperAceOutcome(value: Record<string, unknown>): value is SuperAceOutcome {
  return Array.isArray(value.playerHand)
    && value.playerHand.every((card) => !!card && typeof card === 'object' && 'rank' in card && 'suit' in card && 'value' in card)
    && ['win', 'lose', 'push'].includes(String(value.result));
}
function resolveSuperAcePayout(bet: number, result: InstantResult) {
  const outcome = outcomeRecord(result.outcome);
  if (!isSuperAceOutcome(outcome)) throw new Error('Super Ace engine returned an invalid outcome');
  if (outcome.result !== 'win') return { payout: result.payout, outcome };
  const rouletteSlot = randomInt(SUPER_ACE_WHEEL.length);
  const spin = roulettePayout(bet, rouletteSlot);
  return {
    payout: spin.payout,
    outcome: { ...outcome, rouletteSlot, rouletteMultiplier: spin.multiplier },
  };
}

export async function effective(gameId: GameId) {
  const def = GAMES[gameId]; const o = (await getSettings()).games?.[gameId] ?? {};
  return { def, enabled: o.enabled ?? def.defaults.enabled, minBet: o.minBet ?? def.defaults.minBet, maxBet: o.maxBet ?? def.defaults.maxBet,
    config: { ...def.defaults.config, ...(o.config ?? {}) } };
}
function checkBet(e: Awaited<ReturnType<typeof effective>>, bet: number) {
  if (!e.enabled) throw new AppError(403, `${e.def.name} is currently unavailable`, 'GAME_DISABLED');
  if (!Number.isInteger(bet) || bet < e.minBet || bet > e.maxBet) throw new AppError(400, `Bet must be between ${e.minBet / 100} and ${e.maxBet / 100}`, 'INVALID_BET');
}
const emitWallet = async (userId: string) => getIo()?.to(`user:${userId}`).emit('wallet:update', { balance: await getBalance(userId) });
const sessionView = (s: any) => ({ id: s.id, gameId: s.gameId, roundId: s.roundId, bet: s.bet, payout: s.payout, outcome: s.outcome, status: s.status, createdAt: s.createdAt });

/** Single-request games: debit, server-side outcome, credit and history are ONE atomic transaction. */
export async function playInstant(userId: string, gameId: GameId, bet: number, idemKey?: string) {
  const e = await effective(gameId); checkBet(e, bet);
  if (idemKey) {
    const prior = await GameSession.findOne({ userId, idempotencyKey: idemKey });
    if (prior) return { session: sessionView(prior), balance: await getBalance(userId), duplicate: true };
  }
  const id = new mongoose.Types.ObjectId(); const k = idemKey ? `${userId}:${idemKey}` : String(id);
  const result = e.def.play!(e.config, bet);
  const settled = gameId === 'super-ace' ? resolveSuperAcePayout(bet, result) : { payout: result.payout, outcome: outcomeRecord(result.outcome) };
  const getsFreeDeal = gameId === 'super-ace' && isSuperAceOutcome(settled.outcome)
    ? earnsFreeDeal(settled.outcome.playerHand, settled.outcome.result)
    : false;
  const outcome = {
    ...settled.outcome,
    ...(getsFreeDeal ? { freeDealAwarded: true } : {}),
  };
  const s = await mongoose.startSession();
  try {
    let doc: any;
    await s.withTransaction(async () => {
      await applyTransaction({ userId, type: 'game_debit', amount: -bet, idempotencyKey: `bet:${k}`, referenceId: String(id), description: `${e.def.name} bet` }, s);
      if (settled.payout > 0) await applyTransaction({ userId, type: 'game_credit', amount: settled.payout, idempotencyKey: `win:${k}`, referenceId: String(id), description: `${e.def.name} win` }, s);
      [doc] = await GameSession.create([{
        _id: id, userId, gameId, bet, payout: settled.payout, outcome, status: 'completed', idempotencyKey: idemKey,
      }], { session: s });
      if (getsFreeDeal) await SuperAceFreeDeal.create([{
        userId, sourceSessionId: id, bet, configSnapshot: e.config,
      }], { session: s });
    });
    void emitWallet(userId);
    return { session: sessionView(doc), balance: await getBalance(userId), duplicate: false };
  } catch (err: any) {
    if (err?.code === 11000 && idemKey) { const prior = await GameSession.findOne({ userId, idempotencyKey: idemKey }); if (prior) return { session: sessionView(prior), balance: await getBalance(userId), duplicate: true }; }
    throw err;
  } finally { await s.endSession(); }
}

export async function playSuperAceFreeDeal(userId: string, idemKey: string) {
  const prior = await GameSession.findOne({ userId, idempotencyKey: idemKey });
  if (prior) return { session: sessionView(prior), balance: await getBalance(userId), duplicate: true };
  const id = new mongoose.Types.ObjectId();
  const s = await mongoose.startSession();
  try {
    let doc: any;
    await s.withTransaction(async () => {
      const freeDeal = await SuperAceFreeDeal.findOneAndUpdate(
        { userId, status: 'available' }, { $set: { status: 'played', playedSessionId: id } },
        { sort: { createdAt: 1 }, new: true, session: s }
      );
      if (!freeDeal) throw new AppError(409, 'No Super Ace free deals are available.', 'NO_FREE_DEALS');
      const result = GAMES['super-ace'].play!(freeDeal.configSnapshot, freeDeal.bet);
      const settled = resolveSuperAcePayout(freeDeal.bet, result);
      if (!Number.isSafeInteger(settled.payout) || settled.payout < 0) throw new Error('Super Ace engine returned an invalid payout');
      const outcome = { ...settled.outcome, freeDeal: true, freeDealStake: freeDeal.bet };
      [doc] = await GameSession.create([{
        _id: id, userId, gameId: 'super-ace', bet: 0, payout: settled.payout, outcome, status: 'completed', idempotencyKey: idemKey,
      }], { session: s });
      if (settled.payout > 0) await applyTransaction({
        userId, type: 'game_credit', amount: settled.payout, idempotencyKey: `super-ace-free-win:${id}`,
        referenceId: String(id), description: 'Super Ace free deal win',
      }, s);
    });
    void emitWallet(userId);
    return { session: sessionView(doc), balance: await getBalance(userId), duplicate: false };
  } catch (err: any) {
    if (err?.code === 11000) { const prior = await GameSession.findOne({ userId, idempotencyKey: idemKey }); if (prior) return { session: sessionView(prior), balance: await getBalance(userId), duplicate: true }; }
    throw err;
  } finally { await s.endSession(); }
}

export async function superAceState(userId: string) {
  const [freeDeals, balance] = await Promise.all([
    SuperAceFreeDeal.countDocuments({ userId, status: 'available' }),
    getBalance(userId),
  ]);
  return { freeDeals, balance };
}

export const currentColorRound = () => GameRound.findOne({ gameId: 'color-game', status: 'betting', closesAt: { $gt: new Date() } }).sort({ roundNumber: -1 });

/** Place a Color Game bet into the currently open round. */
export async function placeColorBet(userId: string, color: string, bet: number, idemKey?: string) {
  const e = await effective('color-game'); checkBet(e, bet);
  if (idemKey) { const prior = await GameSession.findOne({ userId, idempotencyKey: idemKey }); if (prior) return { session: sessionView(prior), balance: await getBalance(userId), duplicate: true }; }
  const round = await currentColorRound();
  if (!round) throw new AppError(409, 'Betting is closed. Wait for the next round.', 'ROUND_CLOSED');
  const snap: any = round.configSnapshot;
  if (!snap.colors.includes(color)) throw new AppError(400, 'Invalid colour');
  const id = new mongoose.Types.ObjectId(); const k = idemKey ? `${userId}:${idemKey}` : String(id);
  const s = await mongoose.startSession();
  try {
    let doc: any;
    await s.withTransaction(async () => {
      const fresh = await GameRound.findOne({ _id: round._id, status: 'betting', closesAt: { $gt: new Date() } }).session(s);
      if (!fresh) throw new AppError(409, 'Betting is closed. Wait for the next round.', 'ROUND_CLOSED');
      await applyTransaction({ userId, type: 'game_debit', amount: -bet, idempotencyKey: `bet:${k}`, referenceId: String(id), description: `Color Game round ${round.roundNumber}: ${color}` }, s);
      [doc] = await GameSession.create([{ _id: id, userId, gameId: 'color-game', roundId: round._id, bet, payout: 0, outcome: { color, roundNumber: round.roundNumber }, status: 'open', idempotencyKey: idemKey }], { session: s });
    });
    void emitWallet(userId);
    return { session: sessionView(doc), balance: await getBalance(userId), duplicate: false };
  } catch (err: any) {
    if (err?.code === 11000 && idemKey) { const prior = await GameSession.findOne({ userId, idempotencyKey: idemKey }); if (prior) return { session: sessionView(prior), balance: await getBalance(userId), duplicate: true }; }
    throw err;
  } finally { await s.endSession(); }
}

/** Settle every open bet of a closed round. Idempotent: safe to re-run after a crash. */
export async function resolveRound(roundId: mongoose.Types.ObjectId | string) {
  const round = await GameRound.findById(roundId); if (!round || round.status === 'betting') return;
  const snap: any = round.configSnapshot;
  const open = await GameSession.find({ roundId: round._id, status: 'open' });
  for (const sess of open) {
    const s = await mongoose.startSession();
    try {
      await s.withTransaction(async () => {
        const color = (sess.outcome as any).color;
        const payout = colorPayout(sess.bet, color, round.result, snap);
        const upd = await GameSession.findOneAndUpdate({ _id: sess._id, status: 'open' }, { $set: { status: 'completed', payout, outcome: { color, roundNumber: round.roundNumber, result: round.result } } }, { session: s });
        if (!upd) return;
        if (payout > 0) await applyTransaction({ userId: sess.userId, type: 'game_credit', amount: payout, idempotencyKey: `win:${sess.id}`, referenceId: sess.id, description: `Color Game round ${round.roundNumber} win` }, s);
      });
      const io = getIo(); const uid = String(sess.userId);
      io?.to(`user:${uid}`).emit('color:settled', { sessionId: sess.id, roundNumber: round.roundNumber });
      void emitWallet(uid);
    } finally { await s.endSession(); }
  }
  await GameRound.updateOne({ _id: round._id, status: 'closed' }, { status: 'resolved' });
}

export async function history(userId: string, q: any) {
  const page = Math.max(1, Number(q.page) || 1), limit = Math.min(100, Math.max(1, Number(q.limit) || 20));
  const f: any = { userId }; if (q.gameId && q.gameId in GAMES) f.gameId = q.gameId;
  const [items, total] = await Promise.all([GameSession.find(f).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit), GameSession.countDocuments(f)]);
  return { items: items.map(sessionView), meta: { page, limit, total } };
}
export async function listGames() {
  return Promise.all((Object.keys(GAMES) as GameId[]).map(async (id) => {
    const e = await effective(id);
    return { id, name: e.def.name, description: e.def.description, kind: e.def.kind, status: e.enabled ? 'available' : 'unavailable', minBet: e.minBet, maxBet: e.maxBet };
  }));
}
export { sessionView };
