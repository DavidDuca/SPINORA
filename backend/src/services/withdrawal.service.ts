import crypto from 'crypto';
import mongoose from 'mongoose';
import { WithdrawalRequest } from '../models/WithdrawalRequest';
import { User } from '../models/User';
import { AppError } from '../utils/errors';
import { toMinor } from '../utils/money';
import { applyTransaction } from './wallet.service';
import { audit } from './audit.service';
import { notify } from './notification.service';

const newRequestId = () => {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `WDR-${date}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
};

const maskAccount = (accountNumber: string) => `••••${accountNumber.slice(-4)}`;

export const playerView = (r: any) => ({
  id: r.id,
  withdrawalRequestId: r.withdrawalRequestId,
  requestedAmount: r.requestedAmount,
  paymentProvider: r.paymentProvider,
  accountName: r.accountName,
  accountNumber: maskAccount(r.accountNumber),
  status: r.status,
  adminRemarks: ['Approved', 'Rejected'].includes(r.status) ? r.adminRemarks : '',
  reviewedAt: r.reviewedAt,
  createdAt: r.createdAt,
});

export async function submitWithdrawal(userId: string, input: any) {
  const amount = toMinor(input.amount);
  const requestId = newRequestId();
  const session = await mongoose.startSession();
  let result: any;
  try {
    await session.withTransaction(async () => {
      const [r] = await WithdrawalRequest.create([{
        userId,
        withdrawalRequestId: requestId,
        requestedAmount: amount,
        paymentProvider: input.paymentProvider.trim(),
        accountName: input.accountName.trim(),
        accountNumber: input.accountNumber.trim(),
        status: 'Pending',
        history: [{ status: 'Pending', by: userId, at: new Date(), remarks: 'Submitted by player' }],
      }], { session });
      await applyTransaction({
        userId, type: 'withdrawal_hold', amount: -amount, idempotencyKey: `withdrawal-hold:${r.id}`,
        referenceId: requestId, description: `Withdrawal request ${requestId} reserved`,
      }, session);
      result = r;
    });
  } finally {
    await session.endSession();
  }
  await notify(userId, 'withdrawal_submitted', 'Withdrawal request submitted',
    `Request ${result.withdrawalRequestId} is pending review. The requested amount is reserved while it is reviewed. This prototype does not transfer funds.`);
  return result;
}

export async function cancelWithdrawal(userId: string, id: string) {
  if (!mongoose.isValidObjectId(id)) throw new AppError(404, 'Withdrawal request not found');
  const session = await mongoose.startSession();
  let result: any;
  try {
    await session.withTransaction(async () => {
      const r = await WithdrawalRequest.findOneAndUpdate(
        { _id: id, userId, status: 'Pending' },
        { $set: { status: 'Cancelled' }, $push: { history: { status: 'Cancelled', by: userId, at: new Date(), remarks: 'Cancelled by player' } } },
        { new: true, session }
      );
      if (!r) {
        const existing = await WithdrawalRequest.findOne({ _id: id, userId }).session(session);
        if (!existing) throw new AppError(404, 'Withdrawal request not found');
        throw new AppError(409, 'Only your own pending withdrawal requests can be cancelled');
      }
      await applyTransaction({
        userId, type: 'withdrawal_refund', amount: r.requestedAmount, idempotencyKey: `withdrawal-refund:${r.id}`,
        referenceId: r.withdrawalRequestId, description: `Withdrawal request ${r.withdrawalRequestId} cancelled; reserved balance returned`,
      }, session);
      result = r;
    });
  } finally {
    await session.endSession();
  }
  await notify(userId, 'withdrawal_cancelled', 'Withdrawal request cancelled',
    `Request ${result.withdrawalRequestId} was cancelled and the reserved amount was returned to your wallet.`);
  return result;
}

export async function reviewWithdrawal(adminId: string, id: string, input: {
  status: 'Under Review' | 'Approved' | 'Rejected'; remarks?: string; rejectionReason?: string;
}) {
  if (!mongoose.isValidObjectId(id)) throw new AppError(404, 'Withdrawal request not found');
  const allowedFrom = input.status === 'Under Review' ? ['Pending'] : ['Pending', 'Under Review'];
  const remarks = input.status === 'Rejected' ? `${input.rejectionReason!}${input.remarks ? ` — ${input.remarks}` : ''}` : input.remarks ?? '';
  const session = await mongoose.startSession();
  let result: any;
  try {
    await session.withTransaction(async () => {
      const now = new Date();
      const r = await WithdrawalRequest.findOneAndUpdate(
        { _id: id, status: { $in: allowedFrom } },
        { $set: { status: input.status, adminRemarks: remarks, reviewedBy: adminId, reviewedAt: now },
          $push: { history: { status: input.status, by: adminId, at: now, remarks } } },
        { new: true, session }
      );
      if (!r) {
        const current = await WithdrawalRequest.findById(id).session(session);
        if (!current) throw new AppError(404, 'Withdrawal request not found');
        throw new AppError(409, `Request is already ${current.status} and cannot be changed to ${input.status}`);
      }
      if (input.status === 'Rejected') {
        await applyTransaction({
          userId: r.userId, type: 'withdrawal_refund', amount: r.requestedAmount,
          idempotencyKey: `withdrawal-refund:${r.id}`, referenceId: r.withdrawalRequestId,
          description: `Withdrawal request ${r.withdrawalRequestId} rejected; reserved balance returned`,
        }, session);
      }
      result = r;
    });
    await audit(adminId, `withdrawal.${input.status.toLowerCase().replace(' ', '_')}`, 'WithdrawalRequest', result.withdrawalRequestId,
      { remarks, amount: result.requestedAmount });
  } finally {
    await session.endSession();
  }
  const messages = {
    Approved: `Request ${result.withdrawalRequestId} was approved for manual payout. This prototype does not transfer funds; the operator must process the payout separately.`,
    Rejected: `Request ${result.withdrawalRequestId} was rejected. The reserved amount was returned to your wallet. Reason: ${remarks}`,
    'Under Review': `Request ${result.withdrawalRequestId} is being reviewed.`,
  };
  await notify(result.userId, `withdrawal_${input.status.toLowerCase().replace(' ', '_')}`,
    `Withdrawal ${input.status === 'Under Review' ? 'under review' : input.status.toLowerCase()}`, messages[input.status]);
  return result;
}

export async function listAdmin(q: any) {
  const page = Math.max(1, Number(q.page) || 1), limit = Math.min(100, Math.max(1, Number(q.limit) || 20));
  const f: any = {};
  if (q.status) f.status = q.status;
  if (q.player) {
    const esc = String(q.player).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const users = await User.find({ $or: [{ username: new RegExp(esc, 'i') }, { fullName: new RegExp(esc, 'i') }, { email: new RegExp(esc, 'i') }] }).select('_id').limit(200);
    f.userId = { $in: users.map((u) => u._id) };
  }
  const [items, total] = await Promise.all([
    WithdrawalRequest.find(f).select('-accountNumber').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit)
      .populate('userId', 'fullName username email mobile verificationStatus'),
    WithdrawalRequest.countDocuments(f),
  ]);
  return { items, meta: { page, limit, total, pages: Math.ceil(total / limit) } };
}
