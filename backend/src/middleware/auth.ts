import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { User } from '../models/User';
import { AppError } from '../utils/errors';
import { asyncH } from './error';

declare global { namespace Express { interface Request { user?: any } } }

export const authenticate = asyncH(async (req, _res, next) => {
  const token = req.cookies?.access_token;
  if (!token) throw new AppError(401, 'Authentication required');
  let payload: any;
  try { payload = jwt.verify(token, env.JWT_SECRET); } catch { throw new AppError(401, 'Invalid or expired session'); }
  const user = await User.findById(payload.sub).select('+tokenVersion');
  if (!user || user.tokenVersion !== payload.tv) throw new AppError(401, 'Invalid or expired session');
  if (user.status === 'suspended') throw new AppError(403, 'Account suspended');
  req.user = user;
  next();
});

export const requireRole = (role: 'player' | 'admin') => (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user) return next(new AppError(401, 'Authentication required'));
  if (req.user.role !== role) return next(new AppError(403, 'Forbidden'));
  next();
};

/** CSRF defence for cookie auth across origins: state-changing requests must carry a custom header
 *  (browsers cannot send it cross-site without a CORS preflight, which is restricted to FRONTEND_URL). */
export const requireClientHeader = (req: Request, _res: Response, next: NextFunction) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('x-spinora-client') !== 'web') return next(new AppError(403, 'Missing client header'));
  next();
};
