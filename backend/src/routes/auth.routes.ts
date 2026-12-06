import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import * as c from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth';

const limiter = process.env.NODE_ENV === 'test'
  ? (_q: any, _r: any, n: any) => n()
  : rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { success: false, error: { message: 'Too many attempts, try later' } } });

const r = Router();
r.post('/register', limiter, c.register);
r.post('/login', limiter, c.login);
r.post('/logout', authenticate, c.logout);
r.post('/refresh', c.refresh);
r.get('/me', authenticate, c.me);
r.post('/forgot-password', limiter, c.forgot);
r.post('/reset-password', limiter, c.reset);
export default r;
