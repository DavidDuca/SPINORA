import bcrypt from 'bcrypt';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { CookieOptions, Response } from 'express';
import { env, isProd } from '../config/env';
import { User } from '../models/User';
import { createWallet } from './wallet.service';
import { getSettings } from './settings.service';
import { notify, sendEmail } from './notification.service';
import { AppError } from '../utils/errors';

const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 10);

/** Cookies are httpOnly always. In production they are Secure; with COOKIE_DOMAIN (frontend and API on sibling
 *  subdomains of one site) they use SameSite=Lax, otherwise cross-site deployments need SameSite=None. */
export const cookieOptions = (prod: boolean, domain?: string): CookieOptions => ({
  httpOnly: true, secure: prod, sameSite: prod ? (domain ? 'lax' : 'none') : 'lax', path: '/', ...(domain ? { domain } : {}),
});
const base = (): CookieOptions => cookieOptions(isProd, env.COOKIE_DOMAIN || undefined);
export function issueSession(res: Response, user: { id: string; tokenVersion: number }, remember = false) {
  const access = jwt.sign({ sub: user.id, tv: user.tokenVersion }, env.JWT_SECRET, { expiresIn: '15m' });
  const refresh = jwt.sign({ sub: user.id, tv: user.tokenVersion }, env.JWT_REFRESH_SECRET, { expiresIn: remember ? '30d' : '1d' });
  res.cookie('access_token', access, { ...base(), maxAge: 15 * 60 * 1000 });
  res.cookie('refresh_token', refresh, { ...base(), path: '/api/auth', maxAge: (remember ? 30 : 1) * 86400000 });
}
export function clearSession(res: Response) {
  res.clearCookie('access_token', base());
  res.clearCookie('refresh_token', { ...base(), path: '/api/auth' });
}

export async function register(input: any) {
  const settings = await getSettings();
  const session = await mongoose.startSession();
  try {
    let user: any;
    await session.withTransaction(async () => {
      const [u] = await User.create([{
        fullName: input.fullName, username: input.username, email: input.email, mobile: input.mobile,
        dateOfBirth: input.dateOfBirth, passwordHash: await bcrypt.hash(input.password, 12), acceptedTermsAt: new Date(),
      }], { session });
      await createWallet(u._id, settings.initialCredits, session);
      user = u;
    });
    await notify(user._id, 'registration', 'Welcome to SPINORA', 'Your account is ready. Your starting balance is virtual credits and cannot be withdrawn.');
    return user;
  } catch (e: any) {
    if (e?.code === 11000) {
      const f = Object.keys(e.keyPattern ?? {})[0] ?? 'account';
      throw new AppError(409, `That ${f} is already registered`);
    }
    throw e;
  } finally { await session.endSession(); }
}

export async function login(identifier: string, password: string) {
  const user = await User.findOne({ $or: [{ email: identifier }, { username: identifier }] }).select('+passwordHash +tokenVersion');
  const okPw = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !okPw) throw new AppError(401, 'Invalid credentials');
  if (user.status === 'suspended') throw new AppError(403, 'Account suspended');
  return user;
}

export async function requestPasswordReset(email: string) {
  const user = await User.findOne({ email });
  if (!user) return null; // do not reveal existence
  const token = crypto.randomBytes(32).toString('hex');
  user.passwordResetTokenHash = crypto.createHash('sha256').update(token).digest('hex');
  user.passwordResetExpires = new Date(Date.now() + 30 * 60 * 1000);
  await user.save();
  await sendEmail(user.email, 'SPINORA password reset', `Reset link: ${env.FRONTEND_URL}/reset-password?token=${token}`);
  return token;
}

export async function resetPassword(token: string, password: string) {
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  const user = await User.findOne({ passwordResetTokenHash: hash, passwordResetExpires: { $gt: new Date() } }).select('+passwordResetTokenHash +passwordResetExpires +tokenVersion');
  if (!user) throw new AppError(400, 'Reset link is invalid or expired');
  user.passwordHash = await bcrypt.hash(password, 12);
  user.passwordResetTokenHash = undefined; user.passwordResetExpires = undefined;
  user.tokenVersion += 1; // invalidate existing sessions
  await user.save();
}
