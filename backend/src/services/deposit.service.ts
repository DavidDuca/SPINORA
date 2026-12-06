import crypto from 'crypto';
import mongoose from 'mongoose';
import { DepositRequest } from '../models/DepositRequest';
import { User } from '../models/User';
import { getSettings } from './settings.service';
import { getStorage, sniffImage } from './storage';
import { applyTransaction } from './wallet.service';
import { audit } from './audit.service';
import { notify } from './notification.service';
import { normalizeReference } from '../validators/deposit';
import { AppError } from '../utils/errors';
import { toMinor } from '../utils/money';

const newRequestId = () => {
  const d = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const r = crypto.randomBytes(5).toString('hex').toUpperCase().slice(0, 8);
  return `DEP-${d}-${r}`;
};

export const maskRef = (r: string) => (r.length <= 4 ? '••••' : '•'.repeat(r.length - 4) + r.slice(-4));

export const playerView = (d: any) => ({
  id: d.id, depositRequestId: d.depositRequestId, requestedAmount: d.requestedAmount, referenceNumber: maskRef(d.referenceNumber),
  paymentDate: d.paymentDate, paymentTime: d.paymentTime, hasReceipt: !!d.receiptKey, status: d.status,
  adminRemarks: ['Approved', 'Rejected'].includes(d.status) ? d.adminRemarks : '', reviewedAt: d.reviewedAt, createdAt: d.createdAt,
});

export async function submitDeposit(userId: string, input: any, file?: Express.Multer.File) {
  const s = (await getSettings()).deposit;
  if (!s.enabled) throw new AppError(403, 'Deposits are currently unavailable');
  const amount = toMinor(input.amount);
  if (amount < s.min || amount > s.max) throw new AppError(400, `Amount must be between ${s.min / 100} and ${s.max / 100} virtual credits`);
  const referenceNormalized = normalizeReference(input.referenceNumber);
  if (await DepositRequest.exists({ referenceNormalized })) throw new AppError(409, 'This reference number has already been submitted');
  let receiptKey: string | undefined;
  if (file) {
    const mime = sniffImage(file.buffer);
    if (!mime) throw new AppError(400, 'Receipt must be a JPEG, PNG or WebP image');
    receiptKey = await getStorage().put('receipts', file.buffer, mime);
  }
  try {
    const d = await DepositRequest.create({
      userId, depositRequestId: newRequestId(), requestedAmount: amount, referenceNumber: input.referenceNumber.trim(), referenceNormalized,
      mobileNumber: input.mobileNumber, paymentDate: input.paymentDate, paymentTime: input.paymentTime, receiptKey, status: 'Pending',
      history: [{ status: 'Pending', by: userId, at: new Date(), remarks: 'Submitted by player' }],
    });
    await notify(userId, 'deposit_submitted', 'Deposit request submitted', `Request ${d.depositRequestId} is pending verification. It has not been credited.`);
    return d;
  } catch (e: any) {
    if (e?.code === 11000) throw new AppError(409, 'This reference number has already been submitted');
    throw e;
  }
}

export async function cancelDeposit(userId: string, id: string) {
  const d = await DepositRequest.findOneAndUpdate(
    { _id: id, userId, status: 'Pending' },
    { $set: { status: 'Cancelled' }, $push: { history: { status: 'Cancelled', by: userId, at: new Date(), remarks: 'Cancelled by player' } } }, { new: true });
  if (!d) throw new AppError(409, 'Only your own pending requests can be cancelled');
  return d;
}

export async function reviewDeposit(adminId: string, id: string, input: { status: 'Under Review' | 'Approved' | 'Rejected'; remarks?: string; rejectionReason?: string }) {
  if (!mongoose.isValidObjectId(id)) throw new AppError(404, 'Deposit request not found');
  const allowedFrom = input.status === 'Under Review' ? ['Pending'] : ['Pending', 'Under Review'];
  const remarks = input.status === 'Rejected' ? input.rejectionReason! + (input.remarks ? ` — ${input.remarks}` : '') : input.remarks ?? '';
  const session = await mongoose.startSession();
  let result: any;
  try {
    await session.withTransaction(async () => {
      const now = new Date();
      const d = await DepositRequest.findOneAndUpdate(
        { _id: id, status: { $in: allowedFrom } },
        { $set: { status: input.status, adminRemarks: remarks, reviewedBy: adminId, reviewedAt: now },
          $push: { history: { status: input.status, by: adminId, at: now, remarks } } },
        { new: true, session });
      if (!d) {
        const cur = await DepositRequest.findById(id).session(session);
        if (!cur) throw new AppError(404, 'Deposit request not found');
        throw new AppError(409, `Request is already ${cur.status} and cannot be changed to ${input.status}`);
      }
      if (input.status === 'Approved') {
        // Virtual-credit prototype only. Exactly-once is guaranteed by the status guard above AND the idempotency key.
        await applyTransaction({ userId: d.userId, type: 'deposit_credit', amount: d.requestedAmount, idempotencyKey: `deposit:${d.id}`,
          referenceId: d.depositRequestId, description: `Deposit ${d.depositRequestId} approved (virtual credits, sandbox)` }, session);
      }
      await audit(adminId, `deposit.${input.status.toLowerCase().replace(' ', '_')}`, 'DepositRequest', d.depositRequestId, { remarks, amount: d.requestedAmount });
      result = d;
    });
  } finally { await session.endSession(); }
  const titles: Record<string, [string, string]> = {
    Approved: ['Deposit approved', `Request ${result.depositRequestId} was approved and virtual credits were added to your wallet.`],
    Rejected: ['Deposit rejected', `Request ${result.depositRequestId} was rejected. Reason: ${remarks}`],
    'Under Review': ['Deposit under review', `Request ${result.depositRequestId} is being reviewed.`],
  };
  await notify(result.userId, `deposit_${input.status.toLowerCase().replace(' ', '_')}`, ...titles[input.status]);
  return result;
}

export async function listAdmin(q: any) {
  const page = Math.max(1, Number(q.page) || 1), limit = Math.min(100, Math.max(1, Number(q.limit) || 20));
  const f: any = {};
  if (q.status) f.status = q.status;
  if (q.from || q.to) f.createdAt = { ...(q.from ? { $gte: new Date(q.from) } : {}), ...(q.to ? { $lte: new Date(q.to) } : {}) };
  if (q.player) {
    const esc = String(q.player).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const users = await User.find({ $or: [{ username: new RegExp(esc, 'i') }, { fullName: new RegExp(esc, 'i') }, { email: new RegExp(esc, 'i') }] }).select('_id').limit(200);
    f.userId = { $in: users.map((u) => u._id) };
  }
  const [items, total] = await Promise.all([
    DepositRequest.find(f).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('userId', 'fullName username email mobile'),
    DepositRequest.countDocuments(f),
  ]);
  return { items, meta: { page, limit, total, pages: Math.ceil(total / limit) } };
}
