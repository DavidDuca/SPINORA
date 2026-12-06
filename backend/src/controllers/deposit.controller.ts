import { DepositRequest } from '../models/DepositRequest';
import { asyncH } from '../middleware/error';
import { ok } from '../utils/response';
import { AppError } from '../utils/errors';
import { depositSchema, adminStatusSchema } from '../validators/deposit';
import * as svc from '../services/deposit.service';
import { getSettings } from '../services/settings.service';
import { getStorage } from '../services/storage';
import { REAL_MONEY_ENABLED } from '../config/platform';
import mongoose from 'mongoose';

const sendFile = async (res: any, key?: string | null) => {
  const f = key ? await getStorage().get(key) : null;
  if (!f) throw new AppError(404, 'File not found');
  res.set({ 'Content-Type': f.mime, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }).send(f.data);
};

export const config = asyncH(async (_req, res) => {
  const s = (await getSettings()).deposit;
  ok(res, { enabled: s.enabled, min: s.min, max: s.max, instructions: s.instructions, hasQr: !!s.qrKey, sandbox: !REAL_MONEY_ENABLED,
    notice: 'Sandbox mode: virtual credits only. Submitting a request does not mean your deposit has been verified or credited.' });
});
export const qr = asyncH(async (_req, res) => sendFile(res, (await getSettings()).deposit.qrKey));

export const create = asyncH(async (req, res) => {
  const input = depositSchema.parse(req.body); // client-supplied status/userId are ignored
  const d = await svc.submitDeposit(req.user.id, input, req.file);
  ok(res, { deposit: svc.playerView(d), message: 'Request submitted. It is awaiting administrator verification and has NOT been credited.' }, 201);
});
export const list = asyncH(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1), limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const f = { userId: req.user._id };
  const [items, total] = await Promise.all([
    DepositRequest.find(f).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit), DepositRequest.countDocuments(f)]);
  ok(res, items.map(svc.playerView), 200, { page, limit, total });
});
const own = async (req: any) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError(404, 'Deposit request not found');
  const d = await DepositRequest.findOne({ _id: req.params.id, userId: req.user._id });
  if (!d) throw new AppError(404, 'Deposit request not found'); // 404, not 403: do not reveal other players' requests
  return d;
};
export const get = asyncH(async (req, res) => ok(res, svc.playerView(await own(req))));
export const receipt = asyncH(async (req, res) => sendFile(res, (await own(req)).receiptKey));
export const cancel = asyncH(async (req, res) => {
  await own(req); ok(res, svc.playerView(await svc.cancelDeposit(req.user.id, req.params.id)));
});

// ---- admin
export const adminList = asyncH(async (req, res) => { const r = await svc.listAdmin(req.query); ok(res, r.items, 200, r.meta); });
export const adminGet = asyncH(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new AppError(404, 'Deposit request not found');
  const d = await DepositRequest.findById(req.params.id).populate('userId', 'fullName username email mobile verificationStatus status').populate('history.by', 'username');
  if (!d) throw new AppError(404, 'Deposit request not found');
  ok(res, { deposit: d, hasReceipt: !!d.receiptKey,
    verificationNotice: 'A reference number or screenshot is not proof of payment. Reconcile against the authorized payment provider records before approving any production deposit.' });
});
export const adminReceipt = asyncH(async (req, res) => {
  const d = mongoose.isValidObjectId(req.params.id) ? await DepositRequest.findById(req.params.id) : null;
  await sendFile(res, d?.receiptKey);
});
export const adminStatus = asyncH(async (req, res) => {
  const input = adminStatusSchema.parse(req.body);
  ok(res, await svc.reviewDeposit(req.user.id, req.params.id, input));
});
