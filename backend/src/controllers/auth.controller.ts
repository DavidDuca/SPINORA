import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { User } from '../models/User';
import { Wallet } from '../models/Wallet';
import * as svc from '../services/auth.service';
import { asyncH } from '../middleware/error';
import { ok } from '../utils/response';
import { AppError } from '../utils/errors';
import { registerSchema, loginSchema, forgotSchema, resetSchema } from '../validators/auth';
import { publicUser } from '../utils/serialize';

export const register = asyncH(async (req, res) => {
  const input = registerSchema.parse(req.body);
  const user = await svc.register(input);
  svc.issueSession(res, { id: user.id, tokenVersion: 0 });
  ok(res, { user: publicUser(user), balance: (await Wallet.findOne({ userId: user._id }))!.balance }, 201);
});
export const login = asyncH(async (req, res) => {
  const { identifier, password, remember } = loginSchema.parse(req.body);
  const user = await svc.login(identifier, password);
  svc.issueSession(res, { id: user.id, tokenVersion: user.tokenVersion }, !!remember);
  ok(res, { user: publicUser(user) });
});
export const logout = asyncH(async (req, res) => {
  if (req.user) await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
  svc.clearSession(res);
  ok(res, null);
});
export const me = asyncH(async (req, res) => ok(res, { user: publicUser(req.user) }));
export const refresh = asyncH(async (req, res) => {
  const t = req.cookies?.refresh_token;
  if (!t) throw new AppError(401, 'No refresh token');
  let p: any;
  try { p = jwt.verify(t, env.JWT_REFRESH_SECRET); } catch { throw new AppError(401, 'Invalid refresh token'); }
  const user = await User.findById(p.sub).select('+tokenVersion');
  if (!user || user.tokenVersion !== p.tv || user.status === 'suspended') throw new AppError(401, 'Invalid refresh token');
  svc.issueSession(res, { id: user.id, tokenVersion: user.tokenVersion }, true);
  ok(res, null);
});
export const forgot = asyncH(async (req, res) => {
  const { email } = forgotSchema.parse(req.body);
  const token = await svc.requestPasswordReset(email);
  // Token is only echoed in test mode so it can be exercised; otherwise it is delivered via the email provider.
  ok(res, { message: 'If that email exists, a reset link has been sent.', ...(env.NODE_ENV === 'test' && token ? { token } : {}) });
});
export const reset = asyncH(async (req, res) => {
  const { token, password } = resetSchema.parse(req.body);
  await svc.resetPassword(token, password);
  ok(res, { message: 'Password updated. Please log in.' });
});
