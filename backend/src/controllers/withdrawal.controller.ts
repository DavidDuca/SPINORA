import mongoose from 'mongoose';
import { WithdrawalRequest } from '../models/WithdrawalRequest';
import { asyncH } from '../middleware/error';
import { ok } from '../utils/response';
import { AppError } from '../utils/errors';
import { withdrawalSchema, adminWithdrawalStatusSchema } from '../validators/withdrawal';
import * as svc from '../services/withdrawal.service';

export const create = asyncH(async (req, res) => {
  const input = withdrawalSchema.parse(req.body);
  const r = await svc.submitWithdrawal(req.user.id, input);
  ok(res, {
    withdrawal: svc.playerView(r),
    message: 'Your request was submitted. The amount is reserved while an administrator reviews it. Approved requests are paid separately by the operator.',
  }, 201);
});

export const list = asyncH(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1), limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const f = { userId: req.user._id };
  const [items, total] = await Promise.all([
    WithdrawalRequest.find(f).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    WithdrawalRequest.countDocuments(f),
  ]);
  ok(res, items.map(svc.playerView), 200, { page, limit, total });
});

export const cancel = asyncH(async (req, res) => {
  ok(res, svc.playerView(await svc.cancelWithdrawal(req.user.id, req.params.id)));
});

export const adminList = asyncH(async (req, res) => {
  const r = await svc.listAdmin(req.query);
  ok(res, r.items, 200, r.meta);
});

export const adminGet = asyncH(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError(404, 'Withdrawal request not found');
  const r = await WithdrawalRequest.findById(req.params.id)
    .populate('userId', 'fullName username email mobile verificationStatus status')
    .populate('history.by', 'username');
  if (!r) throw new AppError(404, 'Withdrawal request not found');
  ok(res, { withdrawal: r, prototypeNotice: 'Approval records the operator decision only. No payout transfer is made by this prototype.' });
});

export const adminStatus = asyncH(async (req, res) => {
  const input = adminWithdrawalStatusSchema.parse(req.body);
  ok(res, await svc.reviewWithdrawal(req.user.id, req.params.id, input));
});
