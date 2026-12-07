import mongoose from 'mongoose';
import { asyncH } from '../middleware/error';
import { ok } from '../utils/response';
import { AppError } from '../utils/errors';
import { dateRange, escapeRegex, paging } from '../utils/paging';
import { toMinor } from '../utils/money';
import { User } from '../models/User';
import { Wallet } from '../models/Wallet';
import { WalletTransaction } from '../models/WalletTransaction';
import { DepositRequest } from '../models/DepositRequest';
import { WithdrawalRequest } from '../models/WithdrawalRequest';
import { GameSession } from '../models/GameSession';
import { GameRound } from '../models/GameRound';
import { AdminAuditLog } from '../models/AdminAuditLog';
import { Announcement } from '../models/Announcement';
import { Notification } from '../models/Notification';
import { PlatformSettings } from '../models/PlatformSettings';
import { audit } from '../services/audit.service';
import { notify, getIo } from '../services/notification.service';
import { applyTransaction } from '../services/wallet.service';
import { effective } from '../services/game.service';
import { GAMES, isGameId } from '../games/registry';
import { CONFIG_SCHEMAS } from '../games/configSchemas';
import { userUpdateSchema, adjustmentSchema, announcementSchema, gameUpdateSchema } from '../validators/admin';

const oid = (id: string) => { if (!mongoose.isValidObjectId(id)) throw new AppError(404, 'Not found'); return id; };

export const dashboard = asyncH(async (_req, res) => {
  const [players, suspended, pendingDeposits, pendingWithdrawals, money, recentTx, recentSessions, byGame] = await Promise.all([
    User.countDocuments({ role: 'player' }), User.countDocuments({ role: 'player', status: 'suspended' }),
    DepositRequest.countDocuments({ status: { $in: ['Pending', 'Under Review'] } }),
    WithdrawalRequest.countDocuments({ status: { $in: ['Pending', 'Under Review'] } }),
    WalletTransaction.aggregate([{ $group: { _id: '$type', total: { $sum: '$amount' }, count: { $sum: 1 } } }]),
    WalletTransaction.find().sort({ createdAt: -1 }).limit(8).populate('userId', 'username'),
    GameSession.find().sort({ createdAt: -1 }).limit(8).populate('userId', 'username'),
    GameSession.aggregate([{ $match: { status: 'completed' } }, { $group: { _id: '$gameId', sessions: { $sum: 1 }, wagered: { $sum: '$bet' }, paidOut: { $sum: '$payout' } } }]),
  ]);
  const sum = (t: string) => money.find((m) => m._id === t)?.total ?? 0;
  const circ = await Wallet.aggregate([{ $group: { _id: null, total: { $sum: '$balance' } } }]);
  ok(res, { players, suspended, pendingDeposits, pendingWithdrawals, creditsInWallets: circ[0]?.total ?? 0,
    activity: { wagered: -sum('game_debit'), paidOut: sum('game_credit'), depositsCredited: sum('deposit_credit'), adjustments: sum('admin_adjustment'), initialAllocated: sum('initial_allocation') },
    byGame, recentTransactions: recentTx, recentSessions });
});

// ---------------- players
export const listUsers = asyncH(async (req, res) => {
  const { page, limit } = paging(req.query); const f: any = { role: 'player' };
  if (req.query.status) f.status = req.query.status; if (req.query.verification) f.verificationStatus = req.query.verification;
  if (req.query.search) { const r = new RegExp(escapeRegex(String(req.query.search)), 'i'); f.$or = [{ username: r }, { fullName: r }, { email: r }, { mobile: r }]; }
  const [users, total] = await Promise.all([User.find(f).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit), User.countDocuments(f)]);
  const wallets = await Wallet.find({ userId: { $in: users.map((u) => u._id) } });
  const bal = new Map(wallets.map((w) => [String(w.userId), w.balance]));
  ok(res, users.map((u) => ({ ...u.toJSON(), balance: bal.get(String(u._id)) ?? 0 })), 200, { page, limit, total });
});
export const getUser = asyncH(async (req, res) => {
  const u = await User.findOne({ _id: oid(req.params.id), role: 'player' }).populate('reviewedBy', 'username');
  if (!u) throw new AppError(404, 'Player not found');
  const [w, sessions, deposits, lastTx] = await Promise.all([Wallet.findOne({ userId: u._id }), GameSession.countDocuments({ userId: u._id }),
    DepositRequest.countDocuments({ userId: u._id }), WalletTransaction.find({ userId: u._id }).sort({ createdAt: -1 }).limit(10)]);
  ok(res, { user: u, balance: w?.balance ?? 0, sessions, deposits, recentTransactions: lastTx });
});
export const updateUser = asyncH(async (req, res) => {
  const b = userUpdateSchema.parse(req.body);
  const u = await User.findOne({ _id: oid(req.params.id), role: 'player' }).select('+tokenVersion');
  if (!u) throw new AppError(404, 'Player not found');
  const before = { status: u.status, verificationStatus: u.verificationStatus, reviewRemarks: u.reviewRemarks };
  if (b.status) { u.status = b.status; if (b.status === 'suspended') u.tokenVersion += 1; } // suspension ends active sessions
  if (b.verificationStatus) u.verificationStatus = b.verificationStatus;
  if (b.remarks !== undefined) u.reviewRemarks = b.remarks;
  u.reviewedBy = req.user._id; u.reviewedAt = new Date(); await u.save();
  const action = b.status && b.status !== before.status ? (b.status === 'suspended' ? 'user.suspend' : 'user.reactivate') : b.verificationStatus && b.verificationStatus !== before.verificationStatus ? 'user.verification' : 'user.review';
  await audit(req.user.id, action, 'User', u.id, { before, after: { status: u.status, verificationStatus: u.verificationStatus, reviewRemarks: u.reviewRemarks } });
  if (b.status && b.status !== before.status) await notify(u._id, 'account_status', b.status === 'suspended' ? 'Account suspended' : 'Account reactivated', b.status === 'suspended' ? 'Your account has been suspended. Contact support for help.' : 'Your account has been reactivated.');
  if (b.verificationStatus && b.verificationStatus !== before.verificationStatus) await notify(u._id, 'account_status', 'Verification status updated', `Your verification status is now: ${u.verificationStatus}.`);
  ok(res, u);
});

// ---------------- wallet
export const walletTransactions = asyncH(async (req, res) => {
  const { page, limit } = paging(req.query); const f: any = { ...dateRange(req.query) };
  if (req.query.type) f.type = req.query.type;
  if (req.query.userId) f.userId = oid(String(req.query.userId));
  else if (req.query.player) { const r = new RegExp(escapeRegex(String(req.query.player)), 'i'); f.userId = { $in: (await User.find({ $or: [{ username: r }, { email: r }, { fullName: r }] }).select('_id').limit(200)).map((u) => u._id) }; }
  const [items, total] = await Promise.all([WalletTransaction.find(f).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('userId', 'username fullName'), WalletTransaction.countDocuments(f)]);
  ok(res, items, 200, { page, limit, total });
});
export const adjust = asyncH(async (req, res) => {
  const key = req.get('idempotency-key');
  if (!key || !/^[A-Za-z0-9_-]{8,64}$/.test(key)) throw new AppError(400, 'An Idempotency-Key header (8-64 characters) is required');
  const b = adjustmentSchema.parse(req.body);
  const u = await User.findOne({ _id: oid(b.userId), role: 'player' }); if (!u) throw new AppError(404, 'Player not found');
  const amount = toMinor(b.amount);
  const { tx, duplicate } = await applyTransaction({ userId: u._id, type: 'admin_adjustment', amount, idempotencyKey: `adj:${req.user.id}:${key}`,
    referenceId: `ADJ-${key}`, description: `Admin adjustment: ${b.reason}` });
  if (!duplicate) {
    await audit(req.user.id, 'wallet.adjustment', 'User', u.id, { amount, reason: b.reason, transactionId: tx.id, previousBalance: tx.previousBalance, newBalance: tx.newBalance });
    await notify(u._id, 'wallet_adjustment', 'Wallet adjusted', `Your account balance was adjusted by ${(amount / 100).toFixed(2)}. Reason: ${b.reason}`);
    getIo()?.to(`user:${u.id}`).emit('wallet:update', { balance: tx.newBalance });
  }
  ok(res, { transaction: tx, duplicate }, duplicate ? 200 : 201);
});

// ---------------- games
export const listGames = asyncH(async (_req, res) => {
  const stats = await GameSession.aggregate([{ $match: { status: 'completed' } }, { $group: { _id: '$gameId', sessions: { $sum: 1 }, wagered: { $sum: '$bet' }, paidOut: { $sum: '$payout' } } }]);
  const round = await GameRound.findOne({ gameId: 'color-game' }).sort({ roundNumber: -1 });
  ok(res, await Promise.all(Object.keys(GAMES).map(async (id: any) => {
    const e = await effective(id); const s = stats.find((x) => x._id === id);
    return { id, name: e.def.name, kind: e.def.kind, enabled: e.enabled, minBet: e.minBet, maxBet: e.maxBet, config: e.config,
      sessions: s?.sessions ?? 0, wagered: s?.wagered ?? 0, paidOut: s?.paidOut ?? 0,
      liveRound: id === 'color-game' && round ? { roundNumber: round.roundNumber, status: round.status, closesAt: round.closesAt } : undefined };
  })));
});
export const updateGame = asyncH(async (req, res) => {
  const id = req.params.id; if (!isGameId(id)) throw new AppError(404, 'Game not found');
  const b = gameUpdateSchema.parse(req.body); const cur = await effective(id); const set: any = {}; const changed: Record<string, unknown> = {};
  const min = b.minBet !== undefined ? toMinor(b.minBet) : cur.minBet, max = b.maxBet !== undefined ? toMinor(b.maxBet) : cur.maxBet;
  if (min > max) throw new AppError(400, 'Minimum bet cannot exceed maximum bet');
  if (b.enabled !== undefined) { set[`games.${id}.enabled`] = b.enabled; changed.enabled = [cur.enabled, b.enabled]; }
  if (b.minBet !== undefined) { set[`games.${id}.minBet`] = min; changed.minBet = [cur.minBet, min]; }
  if (b.maxBet !== undefined) { set[`games.${id}.maxBet`] = max; changed.maxBet = [cur.maxBet, max]; }
  if (b.config) {
    const parsed = CONFIG_SCHEMAS[id].parse(b.config) as Record<string, unknown>;
    for (const [k, v] of Object.entries(parsed)) { set[`games.${id}.config.${k}`] = v; changed[`config.${k}`] = [(cur.config as any)[k], v]; }
  }
  if (!Object.keys(set).length) throw new AppError(400, 'Nothing to update');
  await PlatformSettings.findOneAndUpdate({ key: 'global' }, { $set: set }, { upsert: true });
  await audit(req.user.id, 'game.update', 'Game', id, { changed, note: 'Applies to new rounds/plays only; completed and running rounds are never altered.' });
  const e = await effective(id);
  ok(res, { id, enabled: e.enabled, minBet: e.minBet, maxBet: e.maxBet, config: e.config });
});
export const gameSessions = asyncH(async (req, res) => {
  const { page, limit } = paging(req.query); const f: any = { ...dateRange(req.query) };
  if (req.query.gameId && isGameId(String(req.query.gameId))) f.gameId = req.query.gameId;
  if (req.query.userId) f.userId = oid(String(req.query.userId));
  const [items, total] = await Promise.all([GameSession.find(f).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('userId', 'username'), GameSession.countDocuments(f)]);
  ok(res, items, 200, { page, limit, total });
});

// ---------------- audit (read-only) and announcements
export const auditLogs = asyncH(async (req, res) => {
  const { page, limit } = paging(req.query); const f: any = { ...dateRange(req.query) };
  if (req.query.action) f.action = new RegExp('^' + escapeRegex(String(req.query.action)));
  if (req.query.adminId) f.adminId = oid(String(req.query.adminId));
  const [items, total] = await Promise.all([AdminAuditLog.find(f).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('adminId', 'username'), AdminAuditLog.countDocuments(f)]);
  ok(res, items, 200, { page, limit, total });
});
export const createAnnouncement = asyncH(async (req, res) => {
  const b = announcementSchema.parse(req.body);
  const a = await Announcement.create({ ...b, createdBy: req.user._id });
  const players = await User.find({ role: 'player', status: 'active' }).select('_id');
  const docs = await Notification.insertMany(players.map((p) => ({ userId: p._id, type: 'announcement', title: b.title, message: b.message })));
  const io = getIo(); docs.forEach((n) => io?.to(`user:${n.userId}`).emit('notification', { id: n.id, type: 'announcement', title: b.title, message: b.message, createdAt: n.createdAt }));
  await audit(req.user.id, 'announcement.create', 'Announcement', a.id, { title: b.title, recipients: players.length });
  ok(res, { announcement: a, recipients: players.length }, 201);
});
export const listAnnouncements = asyncH(async (_req, res) => ok(res, await Announcement.find().sort({ createdAt: -1 }).limit(50)));
