import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import { startDb, stopDb, resetDb } from './db';
import { app, H, player, cookieOf, play } from './helpers';
import { User } from '../src/models/User';
import { Wallet } from '../src/models/Wallet';
import { WalletTransaction } from '../src/models/WalletTransaction';
import { AdminAuditLog } from '../src/models/AdminAuditLog';
import { Notification } from '../src/models/Notification';
import { GameRound } from '../src/models/GameRound';
import { ColorGameManager } from '../src/sockets/colorGame';

let admin = '';
beforeAll(startDb); afterAll(stopDb);
beforeEach(async () => {
  await resetDb();
  await User.create({ fullName: 'Ad Min', username: 'boss', email: 'boss@example.com', mobile: '+639170000000', dateOfBirth: new Date('1990-01-01'),
    passwordHash: await bcrypt.hash('AdminPassw0rd!', 4), role: 'admin', acceptedTermsAt: new Date() });
  admin = cookieOf(await request(app).post('/api/auth/login').set(H).send({ identifier: 'boss', password: 'AdminPassw0rd!' }));
});
const A = (m: 'get' | 'post' | 'patch', url: string, body?: any, key?: string) => { const r = (request(app) as any)[m](url).set(H).set('Cookie', admin); if (key) r.set('Idempotency-Key', key); return body ? r.send(body) : r; };
const bal = async (id: string) => (await Wallet.findOne({ userId: id }))!.balance;

describe('access control', () => {
  it('every admin endpoint rejects anonymous (401) and player (403) callers', async () => {
    const p = await player('a');
    const routes: [string, string][] = [['get', '/dashboard'], ['get', '/users'], ['get', `/users/${p.id}`], ['patch', `/users/${p.id}`], ['get', '/wallet/transactions'], ['post', '/wallet/adjustments'],
      ['get', '/games'], ['get', '/games/sessions'], ['patch', '/games/super-ace'], ['get', '/audit-logs'], ['get', '/reports/players'], ['get', '/announcements'], ['post', '/announcements'], ['get', '/settings']];
    for (const [m, u] of routes) {
      expect((await (request(app) as any)[m]('/api/admin' + u).set(H)).status, `${m} ${u} anon`).toBe(401);
      expect((await (request(app) as any)[m]('/api/admin' + u).set(H).set('Cookie', p.cookie)).status, `${m} ${u} player`).toBe(403);
    }
  });
});

describe('player management', () => {
  it('lists with search, filters and pagination, including balances, without secrets', async () => {
    await player('alice'); await player('bob'); await player('carol');
    const all = await A('get', '/api/admin/users?limit=2'); expect(all.body.data).toHaveLength(2); expect(all.body.meta.total).toBe(3);
    expect(JSON.stringify(all.body)).not.toMatch(/passwordHash|tokenVersion/); expect(all.body.data[0].balance).toBe(100000);
    expect((await A('get', '/api/admin/users?search=ALICE')).body.data).toHaveLength(1);
    expect((await A('get', '/api/admin/users?search=.*')).body.data).toHaveLength(0); // regex is escaped
    expect((await A('get', '/api/admin/users?status=suspended')).body.data).toHaveLength(0);
  });
  it('suspends: ends sessions, blocks login, records reviewer + timestamp, audits and notifies; reactivates', async () => {
    const p = await player('a');
    const r = await A('patch', `/api/admin/users/${p.id}`, { status: 'suspended', remarks: 'Chargeback review' }); expect(r.status).toBe(200);
    const u = await User.findById(p.id); expect(u!.status).toBe('suspended'); expect(String(u!.reviewedBy)).toBeTruthy(); expect(u!.reviewedAt).toBeTruthy(); expect(u!.reviewRemarks).toBe('Chargeback review');
    expect((await request(app).get('/api/auth/me').set('Cookie', p.cookie)).status).toBe(401);
    expect((await request(app).post('/api/auth/login').set(H).send({ identifier: 'player_a', password: 'Passw0rdX' })).status).toBe(403);
    expect(await AdminAuditLog.countDocuments({ action: 'user.suspend' })).toBe(1);
    expect(await Notification.countDocuments({ userId: p.id, type: 'account_status' })).toBe(1);
    expect((await A('patch', `/api/admin/users/${p.id}`, { status: 'active' })).status).toBe(200);
    expect((await request(app).post('/api/auth/login').set(H).send({ identifier: 'player_a', password: 'Passw0rdX' })).status).toBe(200);
    expect(await AdminAuditLog.countDocuments({ action: 'user.reactivate' })).toBe(1);
  });
  it('changes verification status, validates input, and cannot touch admin accounts', async () => {
    const p = await player('a');
    expect((await A('patch', `/api/admin/users/${p.id}`, { verificationStatus: 'verified' })).status).toBe(200);
    expect((await User.findById(p.id))!.verificationStatus).toBe('verified');
    expect((await A('patch', `/api/admin/users/${p.id}`, { verificationStatus: 'bogus' })).status).toBe(400);
    expect((await A('patch', `/api/admin/users/${p.id}`, { role: 'admin' })).status).toBe(400); // strict schema
    expect((await User.findById(p.id))!.role).toBe('player');
    const adminId = String((await User.findOne({ role: 'admin' }))!._id);
    expect((await A('patch', `/api/admin/users/${adminId}`, { status: 'suspended' })).status).toBe(404);
  });
});

describe('wallet adjustments', () => {
  it('credits and debits with a reason, ledger entry, audit log and notification', async () => {
    const p = await player('a');
    const c = await A('post', '/api/admin/wallet/adjustments', { userId: p.id, amount: 250.5, reason: 'Goodwill credit' }, 'adj-key-0001'); expect(c.status).toBe(201);
    expect(await bal(p.id)).toBe(125050);
    const tx = (await WalletTransaction.findOne({ type: 'admin_adjustment' }))!; expect(tx.amount).toBe(25050); expect(tx.previousBalance).toBe(100000); expect(tx.description).toMatch(/Goodwill credit/);
    expect((await A('post', '/api/admin/wallet/adjustments', { userId: p.id, amount: -50, reason: 'Correction of error' }, 'adj-key-0002')).status).toBe(201);
    expect(await bal(p.id)).toBe(120050);
    expect(await AdminAuditLog.countDocuments({ action: 'wallet.adjustment' })).toBe(2);
    expect(await Notification.countDocuments({ userId: p.id, type: 'wallet_adjustment' })).toBe(2);
  });
  it('requires a reason, a valid amount and an idempotency key', async () => {
    const p = await player('a');
    expect((await A('post', '/api/admin/wallet/adjustments', { userId: p.id, amount: 10 }, 'adj-key-0003')).status).toBe(400);
    expect((await A('post', '/api/admin/wallet/adjustments', { userId: p.id, amount: 10, reason: 'abc' }, 'adj-key-0003')).status).toBe(400);
    expect((await A('post', '/api/admin/wallet/adjustments', { userId: p.id, amount: 0, reason: 'No change at all' }, 'adj-key-0003')).status).toBe(400);
    expect((await A('post', '/api/admin/wallet/adjustments', { userId: p.id, amount: 1.234, reason: 'Too precise amount' }, 'adj-key-0003')).status).toBe(400);
    expect((await A('post', '/api/admin/wallet/adjustments', { userId: p.id, amount: 10, reason: 'Missing key here' })).status).toBe(400);
    expect(await bal(p.id)).toBe(100000); expect(await WalletTransaction.countDocuments({ type: 'admin_adjustment' })).toBe(0);
  });
  it('never allows a negative balance and is idempotent, even for concurrent retries', async () => {
    const p = await player('a');
    const over = await A('post', '/api/admin/wallet/adjustments', { userId: p.id, amount: -1000.01, reason: 'Too large a debit' }, 'adj-key-0004'); expect(over.status).toBe(400);
    expect(await bal(p.id)).toBe(100000);
    const rs = await Promise.all(Array.from({ length: 5 }, () => A('post', '/api/admin/wallet/adjustments', { userId: p.id, amount: 100, reason: 'Retry safety test' }, 'adj-key-0005')));
    rs.forEach((r) => expect([200, 201]).toContain(r.status));
    expect(await bal(p.id)).toBe(110000); expect(await WalletTransaction.countDocuments({ type: 'admin_adjustment' })).toBe(1);
    expect(await AdminAuditLog.countDocuments({ action: 'wallet.adjustment' })).toBe(1);
  });
  it('lists ledger entries with filters', async () => {
    const a = await player('a'), b = await player('b'); await A('post', '/api/admin/wallet/adjustments', { userId: a.id, amount: 5, reason: 'Small bonus test' }, 'adj-key-0006');
    expect((await A('get', '/api/admin/wallet/transactions')).body.meta.total).toBe(3);
    expect((await A('get', '/api/admin/wallet/transactions?type=admin_adjustment')).body.data).toHaveLength(1);
    expect((await A('get', `/api/admin/wallet/transactions?userId=${b.id}`)).body.data).toHaveLength(1);
    expect((await A('get', '/api/admin/wallet/transactions?player=player_a')).body.data).toHaveLength(2);
  });
});

describe('settings', () => {
  it('starting credits are configurable, validated, audited and apply to new players only', async () => {
    const old = await player('old');
    expect((await A('patch', '/api/admin/settings', { initialCredits: 250.5 })).status).toBe(200);
    const fresh = await player('new');
    expect(await bal(fresh.id)).toBe(25050); expect(await bal(old.id)).toBe(100000);
    expect((await A('patch', '/api/admin/settings', { initialCredits: -5 })).status).toBe(400);
    expect(await AdminAuditLog.countDocuments({ action: 'settings.update' })).toBe(1);
  });
});

describe('game management', () => {
  it('lists status and realized stats; can disable a game, which blocks play', async () => {
    const p = await player('a'); await play(p.cookie, 'super-ace', { bet: 10 });
    const g = (await A('get', '/api/admin/games')).body.data; expect(g).toHaveLength(3); expect(g.find((x: any) => x.id === 'super-ace').sessions).toBe(1);
    expect((await A('patch', '/api/admin/games/super-ace', { enabled: false })).status).toBe(200);
    expect((await play(p.cookie, 'super-ace', { bet: 10 })).status).toBe(403);
    expect((await A('patch', '/api/admin/games/super-ace', { enabled: true })).status).toBe(200);
    expect((await play(p.cookie, 'super-ace', { bet: 10 })).status).toBe(201);
    expect(await AdminAuditLog.countDocuments({ action: 'game.update' })).toBe(2);
  });
  it('validates limits and per-game configuration', async () => {
    expect((await A('patch', '/api/admin/games/super-ace', { minBet: 50, maxBet: 10 })).status).toBe(400);
    expect((await A('patch', '/api/admin/games/nope', { enabled: false })).status).toBe(404);
    expect((await A('patch', '/api/admin/games/color-game', { config: { colors: ['red', 'red'] } })).status).toBe(400);
    expect((await A('patch', '/api/admin/games/color-game', { config: { roundSeconds: 1 } })).status).toBe(400);
    expect((await A('patch', '/api/admin/games/color-game', { config: { evil: true } })).status).toBe(400);
    expect((await A('patch', '/api/admin/games/scatter-slots', { config: { paytable: { crown: { 3: 50, 4: 10, 5: 5 } } } })).status).toBe(400);
    expect((await A('patch', '/api/admin/games/scatter-slots', { config: { reels: [['wild', 'moon'], [], [], [], []] } })).status).toBe(400);
    expect((await A('patch', '/api/admin/games/super-ace', { config: { pushReturnBp: 10001 } })).status).toBe(400);
    expect((await A('patch', '/api/admin/games/super-ace', {})).status).toBe(400);
  });
  it('applies new bet limits and config to later plays', async () => {
    const p = await player('a');
    expect((await A('patch', '/api/admin/games/super-ace', { minBet: 5, maxBet: 20, config: { pushReturnBp: 9000 } })).status).toBe(200);
    expect((await play(p.cookie, 'super-ace', { bet: 1 })).status).toBe(400); expect((await play(p.cookie, 'super-ace', { bet: 21 })).status).toBe(400);
    expect((await play(p.cookie, 'super-ace', { bet: 10 })).status).toBe(201);
    expect((await request(app).get('/api/games/super-ace').set(H).set('Cookie', p.cookie)).body.data.config.pushReturn).toBe(0.9);
  });
  it('config edits never change a round that is already open, and there is no outcome-editing route', async () => {
    const m = new ColorGameManager(null); const round = (await m.openRound())!; m.stop();
    expect((await A('patch', '/api/admin/games/color-game', { config: { colors: ['red', 'blue'], diceCount: 2 } })).status).toBe(200);
    const r = (await GameRound.findById(round._id))!; expect((r.configSnapshot as any).colors).toHaveLength(6); expect(r.result).toHaveLength(0);
    for (const [m2, u] of [['patch', `/api/admin/games/rounds/${round.id}`], ['patch', `/api/admin/games/color-game/result`], ['post', `/api/admin/games/color-game/rounds/${round.id}`], ['patch', `/api/admin/games/sessions/${round.id}`]] as const)
      expect([404, 400]).toContain((await A(m2 as any, u, { result: ['red', 'red', 'red'], payout: 999999 })).status);
    expect((await GameRound.findById(round._id))!.result).toHaveLength(0);
  });
  it('lists game sessions with filters', async () => {
    const a = await player('a'); await play(a.cookie, 'super-ace', { bet: 10 }); await play(a.cookie, 'scatter-slots', { bet: 10 });
    expect((await A('get', '/api/admin/games/sessions')).body.meta.total).toBe(2);
    expect((await A('get', '/api/admin/games/sessions?gameId=super-ace')).body.data).toHaveLength(1);
  });
});

describe('audit log', () => {
  it('is readable, filterable, paginated and cannot be changed through the API', async () => {
    const p = await player('a'); await A('patch', `/api/admin/users/${p.id}`, { verificationStatus: 'verified' }); await A('patch', '/api/admin/games/super-ace', { enabled: false });
    const all = await A('get', '/api/admin/audit-logs'); expect(all.body.meta.total).toBe(2); expect(all.body.data[0].adminId.username).toBe('boss');
    expect((await A('get', '/api/admin/audit-logs?action=game.')).body.data).toHaveLength(1);
    expect((await A('get', '/api/admin/audit-logs?limit=1&page=2')).body.data).toHaveLength(1);
    const id = all.body.data[0]._id;
    for (const m of ['post', 'patch', 'put', 'delete'] as const) expect([404, 405]).toContain((await (request(app) as any)[m](`/api/admin/audit-logs/${id}`).set(H).set('Cookie', admin).send({ action: 'x' })).status);
    expect((await request(app).post('/api/admin/audit-logs').set(H).set('Cookie', admin).send({ action: 'x' })).status).toBe(404);
    expect(await AdminAuditLog.countDocuments()).toBe(2);
  });
});

describe('dashboard, reports and announcements', () => {
  it('summarizes platform activity', async () => {
    const a = await player('a'); await player('b'); await play(a.cookie, 'super-ace', { bet: 10 });
    const d = (await A('get', '/api/admin/dashboard')).body.data;
    expect(d.players).toBe(2); expect(d.pendingDeposits).toBe(0); expect(d.activity.wagered).toBe(1000); expect(d.activity.initialAllocated).toBe(200000);
    expect(d.recentTransactions.length).toBeGreaterThan(0); expect(d.recentSessions).toHaveLength(1);
  });
  it('produces JSON summaries and CSV exports (formula-injection safe) and audits exports', async () => {
    await player('a'); await User.updateOne({ username: 'player_a' }, { fullName: '=HYPERLINK("http://evil")' });
    const j = await A('get', '/api/admin/reports/players'); expect(j.body.data.summary.total).toBe(1); expect(j.body.data.rows).toHaveLength(1);
    const csv = await A('get', '/api/admin/reports/players?format=csv'); expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text.split('\n')[0]).toContain('username'); expect(csv.text).toContain("'=HYPERLINK"); expect(csv.text).not.toMatch(/(^|,)=HYPERLINK/);
    for (const t of ['deposits', 'wallet', 'games', 'audit']) expect((await A('get', `/api/admin/reports/${t}`)).status).toBe(200);
    expect((await A('get', '/api/admin/reports/unknown')).status).toBe(404);
    expect(await AdminAuditLog.countDocuments({ action: 'report.export' })).toBe(1);
  });
  it('announces to every active player in-app', async () => {
    const a = await player('a'), b = await player('b'); await User.updateOne({ _id: b.id }, { status: 'suspended' });
    const r = await A('post', '/api/admin/announcements', { title: 'Maintenance', message: 'Short downtime tonight.' }); expect(r.status).toBe(201); expect(r.body.data.recipients).toBe(1);
    expect(await Notification.countDocuments({ userId: a.id, type: 'announcement' })).toBe(1); expect(await Notification.countDocuments({ userId: b.id, type: 'announcement' })).toBe(0);
    expect((await A('post', '/api/admin/announcements', { title: 'x', message: 'y' })).status).toBe(400);
    expect(await AdminAuditLog.countDocuments({ action: 'announcement.create' })).toBe(1);
  });
});
