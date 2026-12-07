import bcrypt from 'bcrypt';
import { User } from '../models/User';
import { Wallet } from '../models/Wallet';
import { WalletTransaction } from '../models/WalletTransaction';
import { GameSession } from '../models/GameSession';
import { DepositRequest } from '../models/DepositRequest';
import { Notification } from '../models/Notification';
import { asyncH } from '../middleware/error';
import { ok } from '../utils/response';
import { AppError } from '../utils/errors';
import { publicUser } from '../utils/serialize';
import { changePasswordSchema, profileUpdateSchema } from '../validators/auth';
import { issueSession } from '../services/auth.service';

const paging = (q: any) => ({ page: Math.max(1, Number(q.page) || 1), limit: Math.min(100, Math.max(1, Number(q.limit) || 20)) });

const playerNotification = (notification: any) => {
  const item = notification.toObject();
  const depositId = item.message.match(/^(Request DEP-\S+) is pending verification\. It has not been credited\.$/);
  const withdrawalId = item.message.match(/^(Request WDR-\S+) is pending review\./);
  const approvedId = item.message.match(/^(Request WDR-\S+) was approved for manual payout\./);
  if (item.type === 'deposit_submitted' && depositId) {
    item.message = `${depositId[1]} is under operator review. Funds are credited to your wallet after the external payment is verified.`;
  } else if (item.type === 'withdrawal_submitted' && withdrawalId) {
    item.message = `${withdrawalId[1]} is pending review. The requested amount is reserved while it is reviewed. Approved requests are paid separately by the operator.`;
  } else if (item.type === 'withdrawal_approved' && approvedId) {
    item.message = `${approvedId[1]} was approved. Approved requests are paid separately by the operator.`;
  }
  return item;
};

export const getProfile = asyncH(async (req, res) => ok(res, publicUser(req.user)));
export const updateProfile = asyncH(async (req, res) => {
  const b = profileUpdateSchema.parse(req.body); // strict: unknown fields (role, status...) are rejected
  Object.assign(req.user, b); await req.user.save(); ok(res, publicUser(req.user));
});
export const changePassword = asyncH(async (req, res) => {
  const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
  const u = await User.findById(req.user._id).select('+passwordHash +tokenVersion');
  if (!u || !(await bcrypt.compare(currentPassword, u.passwordHash))) throw new AppError(400, 'Current password is incorrect');
  u.passwordHash = await bcrypt.hash(newPassword, 12); u.tokenVersion += 1; await u.save();
  issueSession(res, { id: u.id, tokenVersion: u.tokenVersion }); ok(res, { message: 'Password changed' });
});
export const wallet = asyncH(async (req, res) => {
  const w = await Wallet.findOne({ userId: req.user._id });
  ok(res, { balance: w?.balance ?? 0, available: w?.balance ?? 0, currency: 'ACCOUNT_BALANCE', withdrawable: false, withdrawalRequestsEnabled: true });
});
export const transactions = asyncH(async (req, res) => {
  const { page, limit } = paging(req.query);
  const f: any = { userId: req.user._id }; if (req.query.type) f.type = req.query.type;
  const [items, total] = await Promise.all([WalletTransaction.find(f).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit), WalletTransaction.countDocuments(f)]);
  ok(res, items, 200, { page, limit, total });
});
export const notifications = asyncH(async (req, res) => {
  const { page, limit } = paging(req.query);
  const f = { userId: req.user._id };
  const [items, total, unread] = await Promise.all([Notification.find(f).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit), Notification.countDocuments(f), Notification.countDocuments({ ...f, read: false })]);
  ok(res, items.map(playerNotification), 200, { page, limit, total, unread });
});
export const markRead = asyncH(async (req, res) => {
  const n = await Notification.findOneAndUpdate({ _id: req.params.id, userId: req.user._id }, { read: true }, { new: true });
  if (!n) throw new AppError(404, 'Notification not found'); ok(res, n);
});

export const dashboard = asyncH(async (req, res) => {
  const uid = req.user._id;
  const [w, totalSessions, pendingDeposits, latestDeposit, txs, sessions, unread] = await Promise.all([
    Wallet.findOne({ userId: uid }), GameSession.countDocuments({ userId: uid }),
    DepositRequest.countDocuments({ userId: uid, status: { $in: ['Pending', 'Under Review'] } }),
    DepositRequest.findOne({ userId: uid }).sort({ createdAt: -1 }),
    WalletTransaction.find({ userId: uid }).sort({ createdAt: -1 }).limit(5),
    GameSession.find({ userId: uid }).sort({ createdAt: -1 }).limit(5),
    Notification.countDocuments({ userId: uid, read: false }),
  ]);
  ok(res, { user: publicUser(req.user), balance: w?.balance ?? 0, totalSessions, pendingDeposits, unreadNotifications: unread,
    verificationStatus: req.user.verificationStatus,
    latestDeposit: latestDeposit ? { depositRequestId: latestDeposit.depositRequestId, status: latestDeposit.status, requestedAmount: latestDeposit.requestedAmount, createdAt: latestDeposit.createdAt } : null,
    recentTransactions: txs, recentSessions: sessions.map((s) => ({ id: s.id, gameId: s.gameId, bet: s.bet, payout: s.payout, status: s.status, createdAt: s.createdAt })) });
});
