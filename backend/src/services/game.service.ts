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
import { earnsFreeDeal, multiplierPayout, MultiplierChoice } from '../games/superAce/engine';
import { Card } from '../games/superAce/cards';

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
  if (gameId === 'super-ace' && await GameSession.exists({ userId, gameId, status: 'pending_gamble' })) {
    throw new AppError(409, 'Choose how to settle your current Super Ace win first.', 'PENDING_WIN');
  }
  const id = new mongoose.Types.ObjectId(); const k = idemKey ? `${userId}:${idemKey}` : String(id);
  const result = e.def.play!(e.config, bet);
  const resultOutcome = outcomeRecord(result.outcome);
  const aceOutcome = gameId === 'super-ace' && isSuperAceOutcome(resultOutcome) ? resultOutcome : null;
  if (gameId === 'super-ace' && !aceOutcome) throw new Error('Super Ace engine returned an invalid outcome');
  const isPendingWin = aceOutcome?.result === 'win' && result.payout > bet;
  const getsFreeDeal = aceOutcome ? earnsFreeDeal(aceOutcome.playerHand, aceOutcome.result) : false;
  const outcome = {
    ...resultOutcome,
    ...(isPendingWin ? { basePayout: result.payout } : {}),
    ...(getsFreeDeal ? { freeDealAwarded: true } : {}),
  };
  const s = await mongoose.startSession();
  try {
    let doc: any;
    await s.withTransaction(async () => {
      await applyTransaction({ userId, type: 'game_debit', amount: -bet, idempotencyKey: `bet:${k}`, referenceId: String(id), description: `${e.def.name} bet` }, s);
      if (!isPendingWin && result.payout > 0) await applyTransaction({ userId, type: 'game_credit', amount: result.payout, idempotencyKey: `win:${k}`, referenceId: String(id), description: `${e.def.name} win` }, s);
      [doc] = await GameSession.create([{
        _id: id, userId, gameId, bet, payout: isPendingWin ? 0 : result.payout, outcome,
        status: isPendingWin ? 'pending_gamble' : 'completed', idempotencyKey: idemKey,
      }], { session: s });
      if (getsFreeDeal) await SuperAceFreeDeal.create([{
        userId, sourceSessionId: id, bet, configSnapshot: e.config,
      }], { session: s });
    });
    void emitWallet(userId);
    return { session: sessionView(doc), balance: await getBalance(userId), duplicate: false };
  } catch (err: any) {
    if (err?.code === 11000 && idemKey) { const prior = await GameSession.findOne({ userId, idempotencyKey: idemKey }); if (prior) return { session: sessionView(prior), balance: await getBalance(userId), duplicate: true }; }
    if (err?.code === 11000 && gameId === 'super-ace' && await GameSession.exists({ userId, gameId, status: 'pending_gamble' })) {
      throw new AppError(409, 'Choose how to settle your current Super Ace win first.', 'PENDING_WIN');
    }
    throw err;
  } finally { await s.endSession(); }
}

export async function resolveSuperAceMultiplier(userId: string, sessionId: string, choice: MultiplierChoice) {
  if (!mongoose.isValidObjectId(sessionId)) throw new AppError(404, 'Game session not found');
  const prior = await GameSession.findOne({ _id: sessionId, userId, gameId: 'super-ace' });
  if (!prior) throw new AppError(404, 'Game session not found');
  if (prior.status === 'completed') {
    if (prior.outcome.multiplierChoice === choice) return { session: sessionView(prior), balance: await getBalance(userId), duplicate: true };
    throw new AppError(409, 'This Super Ace win has already been settled.', 'WIN_ALREADY_SETTLED');
  }

  const s = await mongoose.startSession();
  try {
    let doc: any;
    await s.withTransaction(async () => {
      const current = await GameSession.findOne({ _id: sessionId, userId, gameId: 'super-ace', status: 'pending_gamble' }).session(s);
      if (!current) throw new AppError(409, 'This Super Ace win has already been settled.', 'WIN_ALREADY_SETTLED');
      const basePayout = Number(current.outcome.basePayout);
      if (!Number.isSafeInteger(basePayout) || basePayout <= current.bet) throw new AppError(409, 'This Super Ace win cannot be settled.', 'INVALID_PENDING_WIN');
      const hit = choice === 'double' ? randomInt(100) < 50 : choice === 'ten' ? randomInt(100) < 10 : true;
      const resolved = multiplierPayout(current.bet, basePayout, choice, hit);
      const outcome = {
        ...current.outcome,
        multiplierChoice: choice,
        multiplier: resolved.multiplier,
        multiplierWon: choice === 'keep' || hit,
      };
      doc = await GameSession.findOneAndUpdate(
        { _id: current._id, userId, status: 'pending_gamble' },
        { $set: { status: 'completed', payout: resolved.payout, outcome } },
        { new: true, session: s }
      );
      if (!doc) throw new AppError(409, 'This Super Ace win has already been settled.', 'WIN_ALREADY_SETTLED');
      if (resolved.payout > 0) await applyTransaction({
        userId, type: 'game_credit', amount: resolved.payout, idempotencyKey: `super-ace-settle:${sessionId}`,
        referenceId: sessionId, description: `Super Ace ${choice === 'keep' ? 'win' : 'multiplier'} payout`,
      }, s);
    });
    void emitWallet(userId);
    return { session: sessionView(doc), balance: await getBalance(userId), duplicate: false };
  } catch (error) {
    const resolved = await GameSession.findOne({ _id: sessionId, userId, gameId: 'super-ace', status: 'completed' });
    if (resolved?.outcome.multiplierChoice === choice) {
      return { session: sessionView(resolved), balance: await getBalance(userId), duplicate: true };
    }
    throw error;
  } finally { await s.endSession(); }
}

export async function playSuperAceFreeDeal(userId: string, idemKey: string) {
  const prior = await GameSession.findOne({ userId, idempotencyKey: idemKey });
  if (prior) return { session: sessionView(prior), balance: await getBalance(userId), duplicate: true };
  if (await GameSession.exists({ userId, gameId: 'super-ace', status: 'pending_gamble' })) {
    throw new AppError(409, 'Choose how to settle your current Super Ace win first.', 'PENDING_WIN');
  }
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
      if (!Number.isSafeInteger(result.payout) || result.payout < 0) throw new Error('Super Ace engine returned an invalid payout');
      const outcome = { ...outcomeRecord(result.outcome), freeDeal: true, freeDealStake: freeDeal.bet };
      [doc] = await GameSession.create([{
        _id: id, userId, gameId: 'super-ace', bet: 0, payout: result.payout, outcome, status: 'completed', idempotencyKey: idemKey,
      }], { session: s });
      if (result.payout > 0) await applyTransaction({
        userId, type: 'game_credit', amount: result.payout, idempotencyKey: `super-ace-free-win:${id}`,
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
  const [freeDeals, pending, balance] = await Promise.all([
    SuperAceFreeDeal.countDocuments({ userId, status: 'available' }),
    GameSession.findOne({ userId, gameId: 'super-ace', status: 'pending_gamble' }).sort({ createdAt: -1 }),
    getBalance(userId),
  ]);
  return { freeDeals, pending: pending ? sessionView(pending) : null, balance };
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
