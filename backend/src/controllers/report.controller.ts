import { asyncH } from '../middleware/error';
import { ok } from '../utils/response';
import { AppError } from '../utils/errors';
import { dateRange, toCsv } from '../utils/paging';
import { User } from '../models/User';
import { DepositRequest } from '../models/DepositRequest';
import { WithdrawalRequest } from '../models/WithdrawalRequest';
import { WalletTransaction } from '../models/WalletTransaction';
import { GameSession } from '../models/GameSession';
import { AdminAuditLog } from '../models/AdminAuditLog';
import { audit } from '../services/audit.service';

const MAX_ROWS = 10000;
const money = (n: number) => (n / 100).toFixed(2);
interface Def { model: any; filter: (q: any) => any; populate?: string; map: (d: any) => Record<string, unknown>; summary: (f: any) => Promise<unknown> }
const DEFS: Record<string, Def> = {
  players: { model: User, filter: (q) => ({ role: 'player', ...dateRange(q) }), map: (u) => ({ username: u.username, fullName: u.fullName, email: u.email, mobile: u.mobile, status: u.status, verification: u.verificationStatus, registeredAt: u.createdAt }),
    summary: async (f) => ({ total: await User.countDocuments(f), active: await User.countDocuments({ ...f, status: 'active' }), suspended: await User.countDocuments({ ...f, status: 'suspended' }), verified: await User.countDocuments({ ...f, verificationStatus: 'verified' }) }) },
  deposits: { model: DepositRequest, filter: (q) => ({ ...dateRange(q), ...(q.status ? { status: q.status } : {}) }), populate: 'userId', map: (d) => ({ requestId: d.depositRequestId, player: d.userId?.username, amount: money(d.requestedAmount), reference: d.referenceNumber, status: d.status, submittedAt: d.createdAt, reviewedAt: d.reviewedAt, remarks: d.adminRemarks }),
    summary: async (f) => { const a = await DepositRequest.aggregate([{ $match: f }, { $group: { _id: '$status', count: { $sum: 1 }, amount: { $sum: '$requestedAmount' } } }]); return Object.fromEntries(a.map((x) => [x._id, { count: x.count, amount: money(x.amount) }])); } },
  withdrawals: { model: WithdrawalRequest, filter: (q) => ({ ...dateRange(q), ...(q.status ? { status: q.status } : {}) }), populate: 'userId', map: (w) => ({ requestId: w.withdrawalRequestId, player: w.userId?.username, amount: money(w.requestedAmount), paymentProvider: w.paymentProvider, status: w.status, submittedAt: w.createdAt, reviewedAt: w.reviewedAt, remarks: w.adminRemarks }),
    summary: async (f) => { const a = await WithdrawalRequest.aggregate([{ $match: f }, { $group: { _id: '$status', count: { $sum: 1 }, amount: { $sum: '$requestedAmount' } } }]); return Object.fromEntries(a.map((x) => [x._id, { count: x.count, amount: money(x.amount) }])); } },
  wallet: { model: WalletTransaction, filter: (q) => ({ ...dateRange(q), ...(q.type ? { type: q.type } : {}) }), populate: 'userId', map: (t) => ({ transactionId: t.id, player: t.userId?.username, type: t.type, amount: money(t.amount), previousBalance: money(t.previousBalance), newBalance: money(t.newBalance), reference: t.referenceId, description: t.description, createdAt: t.createdAt }),
    summary: async (f) => { const a = await WalletTransaction.aggregate([{ $match: f }, { $group: { _id: '$type', count: { $sum: 1 }, net: { $sum: '$amount' } } }]); return Object.fromEntries(a.map((x) => [x._id, { count: x.count, net: money(x.net) }])); } },
  games: { model: GameSession, filter: (q) => ({ ...dateRange(q), ...(q.gameId ? { gameId: q.gameId } : {}) }), populate: 'userId', map: (s) => ({ sessionId: s.id, game: s.gameId, player: s.userId?.username, bet: money(s.bet), payout: money(s.payout), net: money(s.payout - s.bet), status: s.status, playedAt: s.createdAt }),
    summary: async (f) => { const a = await GameSession.aggregate([{ $match: { ...f, status: 'completed' } }, { $group: { _id: '$gameId', sessions: { $sum: 1 }, wagered: { $sum: '$bet' }, paidOut: { $sum: '$payout' } } }]); return Object.fromEntries(a.map((x) => [x._id, { sessions: x.sessions, wagered: money(x.wagered), paidOut: money(x.paidOut), realizedReturn: x.wagered ? ((x.paidOut / x.wagered) * 100).toFixed(2) + '%' : '-' }])); } },
  audit: { model: AdminAuditLog, filter: (q) => ({ ...dateRange(q) }), populate: 'adminId', map: (a) => ({ at: a.createdAt, admin: a.adminId?.username, action: a.action, targetType: a.targetType, targetId: a.targetId, details: a.details }),
    summary: async (f) => { const a = await AdminAuditLog.aggregate([{ $match: f }, { $group: { _id: '$action', count: { $sum: 1 } } }]); return Object.fromEntries(a.map((x) => [x._id, x.count])); } },
};
export const report = asyncH(async (req, res) => {
  const d = DEFS[req.params.type]; if (!d) throw new AppError(404, 'Unknown report');
  const f = d.filter(req.query); const csv = req.query.format === 'csv';
  let q = d.model.find(f).sort({ createdAt: -1 }).limit(csv ? MAX_ROWS : 100); if (d.populate) q = q.populate(d.populate, 'username');
  const docs = await q; const rows = docs.map(d.map);
  if (csv) {
    await audit(req.user.id, 'report.export', 'Report', req.params.type, { rows: rows.length, from: req.query.from, to: req.query.to });
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="spinora-${req.params.type}-report.csv"`, 'Cache-Control': 'no-store' });
    return void res.send(toCsv(rows));
  }
  ok(res, { type: req.params.type, summary: await d.summary(f), rows, rowLimit: 100 });
});
