import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import auth from './auth.routes';
import { authenticate, requireRole } from '../middleware/auth';
import { imageUpload } from '../middleware/upload';
import * as dep from '../controllers/deposit.controller';
import * as withdrawal from '../controllers/withdrawal.controller';
import * as user from '../controllers/user.controller';
import * as game from '../controllers/game.controller';
import * as adm from '../controllers/admin.controller';
import * as rep from '../controllers/report.controller';
import * as settings from '../controllers/settings.controller';

const api = Router();
api.use('/auth', auth);

const depositLimiter = process.env.NODE_ENV === 'test' ? (_q: any, _r: any, n: any) => n()
  : rateLimit({ windowMs: 60 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });
const withdrawalLimiter = process.env.NODE_ENV === 'test' ? (_q: any, _r: any, n: any) => n()
  : rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });

api.get('/users/dashboard', authenticate, user.dashboard);
api.get('/users/profile', authenticate, user.getProfile);
api.patch('/users/profile', authenticate, user.updateProfile);
api.post('/users/change-password', authenticate, user.changePassword);
api.get('/wallet', authenticate, user.wallet);
api.get('/wallet/transactions', authenticate, user.transactions);
api.get('/notifications', authenticate, user.notifications);
api.patch('/notifications/:id/read', authenticate, user.markRead);

api.get('/deposits/config', authenticate, dep.config);
api.get('/deposits/qr', authenticate, dep.qr);
api.post('/deposits', authenticate, depositLimiter, imageUpload('receipt'), dep.create);
api.get('/deposits', authenticate, dep.list);
api.get('/deposits/:id', authenticate, dep.get);
api.get('/deposits/:id/receipt', authenticate, dep.receipt);
api.post('/deposits/:id/cancel', authenticate, dep.cancel);
api.post('/withdrawals', authenticate, withdrawalLimiter, withdrawal.create);
api.get('/withdrawals', authenticate, withdrawal.list);
api.post('/withdrawals/:id/cancel', authenticate, withdrawal.cancel);

const playLimiter = process.env.NODE_ENV === 'test' ? (_q: any, _r: any, n: any) => n()
  : rateLimit({ windowMs: 60 * 1000, limit: 120, standardHeaders: true, legacyHeaders: false });
api.get('/games', authenticate, game.list);
api.get('/games/history', authenticate, game.history);
api.get('/games/color-game/state', authenticate, game.colorState);
api.get('/games/super-ace/state', authenticate, game.superAceState);
api.post('/games/super-ace/free-play', authenticate, playLimiter, game.superAceFreePlay);
api.post('/games/super-ace/:sessionId/multiplier', authenticate, playLimiter, game.superAceMultiplier);
api.get('/games/:gameId', authenticate, game.get);
api.post('/games/:gameId/play', authenticate, playLimiter, game.play);

const admin = Router();
admin.use(authenticate, requireRole('admin'));
admin.get('/deposits', dep.adminList);
admin.get('/deposits/:id', dep.adminGet);
admin.get('/deposits/:id/receipt', dep.adminReceipt);
admin.patch('/deposits/:id/status', dep.adminStatus);
admin.get('/withdrawals', withdrawal.adminList);
admin.get('/withdrawals/:id', withdrawal.adminGet);
admin.patch('/withdrawals/:id/status', withdrawal.adminStatus);
admin.get('/dashboard', adm.dashboard);
admin.get('/users', adm.listUsers); admin.get('/users/:id', adm.getUser); admin.patch('/users/:id', adm.updateUser);
admin.get('/wallet/transactions', adm.walletTransactions); admin.post('/wallet/adjustments', adm.adjust);
admin.get('/games', adm.listGames); admin.get('/games/sessions', adm.gameSessions); admin.patch('/games/:id', adm.updateGame);
admin.get('/audit-logs', adm.auditLogs);
admin.get('/reports/:type', rep.report);
admin.get('/announcements', adm.listAnnouncements); admin.post('/announcements', adm.createAnnouncement);
admin.get('/settings', settings.get);
admin.patch('/settings', imageUpload('qr'), settings.patch);
api.use('/admin', admin);
export default api;
