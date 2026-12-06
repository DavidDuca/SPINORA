import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import { startDb, stopDb, resetDb } from './db';
import { createApp } from '../src/app';
import { User } from '../src/models/User';
import { Wallet } from '../src/models/Wallet';
import { WalletTransaction } from '../src/models/WalletTransaction';
import { DepositRequest } from '../src/models/DepositRequest';
import { AdminAuditLog } from '../src/models/AdminAuditLog';
import { Notification } from '../src/models/Notification';

const app = createApp();
const H = { 'x-spinora-client': 'web' };
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)]);
const today = () => new Date().toISOString().slice(0, 10);
const cookieOf = (r: request.Response) => (r.headers['set-cookie'] as unknown as string[]).map((c) => c.split(';')[0]).join('; ');

async function player(n: string) {
  const r = await request(app).post('/api/auth/register').set(H).send({
    fullName: `Player ${n}`, username: `player_${n}`, email: `${n}@example.com`, mobile: '09171234567', dateOfBirth: '1990-01-01',
    password: 'Passw0rdX', confirmPassword: 'Passw0rdX', acceptTerms: true });
  return { cookie: cookieOf(r), id: r.body.data.user.id as string };
}
let adminCookie = '';
async function setupAdmin() {
  await User.create({ fullName: 'Ad Min', username: 'boss', email: 'boss@example.com', mobile: '+639170000000', dateOfBirth: new Date('1990-01-01'),
    passwordHash: await bcrypt.hash('AdminPassw0rd!', 4), role: 'admin', acceptedTermsAt: new Date() });
  adminCookie = cookieOf(await request(app).post('/api/auth/login').set(H).send({ identifier: 'boss', password: 'AdminPassw0rd!' }));
  await request(app).patch('/api/admin/settings').set(H).set('Cookie', adminCookie).send({ depositEnabled: true, depositMin: 100, depositMax: 5000 });
}
const submit = (cookie: string, over: Record<string, any> = {}, file: Buffer | null = JPEG, name = 'r.jpg') => {
  const base = { amount: '500', referenceNumber: 'GC-123456789', mobileNumber: '09171234567', paymentDate: today(), paymentTime: '10:30', ...over };
  const r = request(app).post('/api/deposits').set(H).set('Cookie', cookie);
  for (const [k, v] of Object.entries(base)) r.field(k, String(v));
  if (file) r.attach('receipt', file, name);
  return r;
};
const bal = async (id: string) => (await Wallet.findOne({ userId: id }))!.balance;
const review = (id: string, body: any, cookie = adminCookie) => request(app).patch(`/api/admin/deposits/${id}/status`).set(H).set('Cookie', cookie).send(body);

beforeAll(startDb); afterAll(stopDb);
beforeEach(async () => { await resetDb(); await setupAdmin(); });

describe('deposit submission', () => {
  it('creates a Pending request, never credits, and says so', async () => {
    const p = await player('a'); const before = await bal(p.id);
    const r = await submit(p.cookie);
    expect(r.status).toBe(201);
    expect(r.body.data.deposit.status).toBe('Pending');
    expect(r.body.data.deposit.depositRequestId).toMatch(/^DEP-\d{8}-[0-9A-F]{8}$/);
    expect(r.body.data.deposit.requestedAmount).toBe(50000);
    expect(r.body.data.deposit.referenceNumber).not.toContain('GC-12345');
    expect(r.body.data.message).toMatch(/NOT been credited/);
    expect(await bal(p.id)).toBe(before);
    expect(await WalletTransaction.countDocuments({ userId: p.id, type: 'deposit_credit' })).toBe(0);
  });
  it('is unavailable when deposits are disabled', async () => {
    const p = await player('a');
    await request(app).patch('/api/admin/settings').set(H).set('Cookie', adminCookie).send({ depositEnabled: false });
    expect((await submit(p.cookie)).status).toBe(403);
  });
  it.each([['zero', '0'], ['negative', '-5'], ['non-numeric', 'abc'], ['below minimum', '50'], ['above maximum', '9999'], ['3 decimals', '100.123']])('rejects invalid amount: %s', async (_n, amount) => {
    const p = await player('a'); expect((await submit(p.cookie, { amount })).status).toBe(400);
  });
  it.each([['too short', 'AB1'], ['symbols only', '------']])('rejects invalid reference: %s', async (_n, referenceNumber) => {
    const p = await player('a'); expect((await submit(p.cookie, { referenceNumber })).status).toBe(400);
  });
  it('rejects invalid mobile, date and time', async () => {
    const p = await player('a');
    expect((await submit(p.cookie, { mobileNumber: '123' })).status).toBe(400);
    expect((await submit(p.cookie, { paymentDate: '2999-01-01' })).status).toBe(400);
    expect((await submit(p.cookie, { paymentTime: '25:99' })).status).toBe(400);
  });
  it('detects duplicate references after normalization, across players', async () => {
    const a = await player('a'), b = await player('b');
    expect((await submit(a.cookie, { referenceNumber: 'ab-1234 56' })).status).toBe(201);
    expect((await submit(b.cookie, { referenceNumber: 'AB123456' })).status).toBe(409);
    expect(await DepositRequest.countDocuments()).toBe(1);
  });
  it('ignores client-supplied status, owner and approval fields', async () => {
    const a = await player('a'), b = await player('b');
    const r = await submit(a.cookie, { status: 'Approved', userId: b.id, reviewedBy: b.id, adminRemarks: 'ok' });
    expect(r.status).toBe(201);
    const d = await DepositRequest.findOne();
    expect(d!.status).toBe('Pending'); expect(String(d!.userId)).toBe(a.id); expect(d!.reviewedBy).toBeUndefined();
    expect(await bal(a.id)).toBe(100000);
  });
  it('validates receipt type (by content) and size', async () => {
    const p = await player('a');
    expect((await submit(p.cookie, {}, Buffer.from('<script>alert(1)</script>'.repeat(5)), 'evil.png')).status).toBe(400);
    expect((await submit(p.cookie, { referenceNumber: 'BIG-111111' }, Buffer.concat([JPEG, Buffer.alloc(4 * 1024 * 1024)]))).status).toBe(400);
    expect((await submit(p.cookie, { referenceNumber: 'OK-1111111' })).status).toBe(201);
    expect((await submit(p.cookie, { referenceNumber: 'NOFILE-1111' }, null)).status).toBe(201); // receipt is optional
  });
  it('requires authentication', async () => {
    expect((await request(app).post('/api/deposits').set(H)).status).toBe(401);
  });
});

describe('ownership and privacy', () => {
  it('players only see their own requests and receipts; admin can see any', async () => {
    const a = await player('a'), b = await player('b');
    const id = (await submit(a.cookie)).body.data.deposit.id;
    expect((await request(app).get(`/api/deposits/${id}`).set(H).set('Cookie', a.cookie)).status).toBe(200);
    expect((await request(app).get(`/api/deposits/${id}`).set(H).set('Cookie', b.cookie)).status).toBe(404);
    expect((await request(app).get(`/api/deposits/${id}/receipt`).set(H).set('Cookie', b.cookie)).status).toBe(404);
    expect((await request(app).post(`/api/deposits/${id}/cancel`).set(H).set('Cookie', b.cookie)).status).toBe(404);
    expect((await request(app).get('/api/deposits').set(H).set('Cookie', b.cookie)).body.data).toHaveLength(0);
    const rec = await request(app).get(`/api/deposits/${id}/receipt`).set(H).set('Cookie', a.cookie);
    expect(rec.status).toBe(200); expect(rec.headers['content-type']).toBe('image/jpeg'); expect(rec.headers['cache-control']).toMatch(/private/);
    expect((await request(app).get(`/api/admin/deposits/${id}/receipt`).set(H).set('Cookie', adminCookie)).status).toBe(200);
    expect((await request(app).get(`/api/admin/deposits/${id}`).set(H).set('Cookie', adminCookie)).body.data.deposit.referenceNumber).toBe('GC-123456789');
  });
  it('lets a player cancel only their own pending request', async () => {
    const a = await player('a'); const id = (await submit(a.cookie)).body.data.deposit.id;
    expect((await request(app).post(`/api/deposits/${id}/cancel`).set(H).set('Cookie', a.cookie)).body.data.status).toBe('Cancelled');
    expect((await request(app).post(`/api/deposits/${id}/cancel`).set(H).set('Cookie', a.cookie)).status).toBe(409);
    expect((await review(id, { status: 'Approved', confirm: true })).status).toBe(409);
  });
});

describe('admin verification', () => {
  it('is admin-only for list, view, approve and reject', async () => {
    const a = await player('a'); const id = (await submit(a.cookie)).body.data.deposit.id;
    for (const [m, u, body] of [['get', '/api/admin/deposits', null], ['get', `/api/admin/deposits/${id}`, null],
      ['patch', `/api/admin/deposits/${id}/status`, { status: 'Approved', confirm: true }], ['patch', `/api/admin/deposits/${id}/status`, { status: 'Rejected', rejectionReason: 'x', confirm: true }],
      ['patch', '/api/admin/settings', { depositEnabled: true }]] as const) {
      const anon = (request(app) as any)[m](u).set(H); const pl = (request(app) as any)[m](u).set(H).set('Cookie', a.cookie);
      expect((await (body ? anon.send(body) : anon)).status).toBe(401);
      expect((await (body ? pl.send(body) : pl)).status).toBe(403);
    }
    expect(await bal(a.id)).toBe(100000);
    expect((await DepositRequest.findById(id))!.status).toBe('Pending');
  });
  it('filters by status and player with pagination', async () => {
    const a = await player('a'), b = await player('b');
    await submit(a.cookie, { referenceNumber: 'AAAAAA1' }); const d2 = (await submit(b.cookie, { referenceNumber: 'BBBBBB2' })).body.data.deposit.id;
    await review(d2, { status: 'Under Review', confirm: true });
    const q = (qs: string) => request(app).get(`/api/admin/deposits?${qs}`).set(H).set('Cookie', adminCookie);
    expect((await q('status=Under Review')).body.data).toHaveLength(1);
    expect((await q('player=player_a')).body.data).toHaveLength(1);
    const pg = await q('limit=1&page=2'); expect(pg.body.meta).toMatchObject({ total: 2, pages: 2 }); expect(pg.body.data).toHaveLength(1);
  });
  it('approves once: credits exactly one ledger entry, audits, notifies; no credit while Pending / Under Review', async () => {
    const a = await player('a'); const id = (await submit(a.cookie)).body.data.deposit.id;
    expect((await review(id, { status: 'Under Review', confirm: true })).status).toBe(200);
    expect(await bal(a.id)).toBe(100000);
    expect((await review(id, { status: 'Approved' })).status).toBe(400); // confirmation required
    expect(await bal(a.id)).toBe(100000);
    const ok = await review(id, { status: 'Approved', confirm: true, remarks: 'verified in sandbox' });
    expect(ok.status).toBe(200);
    expect(await bal(a.id)).toBe(150000);
    const txs = await WalletTransaction.find({ userId: a.id, type: 'deposit_credit' });
    expect(txs).toHaveLength(1); expect(txs[0].amount).toBe(50000); expect(txs[0].previousBalance).toBe(100000); expect(txs[0].newBalance).toBe(150000);
    const d = await DepositRequest.findById(id);
    expect(d!.status).toBe('Approved'); expect(d!.reviewedBy).toBeTruthy(); expect(d!.reviewedAt).toBeTruthy();
    expect(await AdminAuditLog.countDocuments({ action: 'deposit.approved' })).toBe(1);
    expect(await Notification.countDocuments({ userId: a.id, type: 'deposit_approved' })).toBe(1);
  });
  it('prevents duplicate approval (sequential and concurrent)', async () => {
    const a = await player('a'); const id = (await submit(a.cookie)).body.data.deposit.id;
    const res = await Promise.all(Array.from({ length: 6 }, () => review(id, { status: 'Approved', confirm: true })));
    expect(res.filter((r) => r.status === 200)).toHaveLength(1);
    expect(res.filter((r) => r.status === 409)).toHaveLength(5);
    expect((await review(id, { status: 'Approved', confirm: true })).status).toBe(409);
    expect(await bal(a.id)).toBe(150000);
    expect(await WalletTransaction.countDocuments({ type: 'deposit_credit' })).toBe(1);
    expect(await AdminAuditLog.countDocuments({ action: 'deposit.approved' })).toBe(1);
  });
  it('rejection requires a reason, never changes the wallet, and is final', async () => {
    const a = await player('a'); const id = (await submit(a.cookie)).body.data.deposit.id;
    expect((await review(id, { status: 'Rejected', confirm: true })).status).toBe(400);
    expect((await DepositRequest.findById(id))!.status).toBe('Pending');
    expect((await review(id, { status: 'Rejected', rejectionReason: 'No matching payment found', confirm: true })).status).toBe(200);
    expect(await bal(a.id)).toBe(100000);
    expect(await WalletTransaction.countDocuments({ userId: a.id })).toBe(1); // only initial allocation
    expect((await review(id, { status: 'Approved', confirm: true })).status).toBe(409);
    expect(await bal(a.id)).toBe(100000);
    const mine = await request(app).get(`/api/deposits/${id}`).set(H).set('Cookie', a.cookie);
    expect(mine.body.data.status).toBe('Rejected'); expect(mine.body.data.adminRemarks).toMatch(/No matching payment/);
    expect(await Notification.countDocuments({ userId: a.id, type: 'deposit_rejected' })).toBe(1);
  });
  it('records QRPH/settings changes in the audit log and hides the QR key', async () => {
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
    const r = await request(app).patch('/api/admin/settings').set(H).set('Cookie', adminCookie).field('depositInstructions', 'Scan the operator QR').attach('qr', png, 'qr.png');
    expect(r.status).toBe(200); expect(r.body.data.deposit.hasQr).toBe(true); expect(JSON.stringify(r.body)).not.toMatch(/qr\/[a-f0-9-]{36}/);
    expect(await AdminAuditLog.countDocuments({ action: 'settings.update' })).toBeGreaterThanOrEqual(2);
    const p = await player('a');
    expect((await request(app).get('/api/deposits/qr').set(H).set('Cookie', p.cookie)).status).toBe(200);
    expect((await request(app).patch('/api/admin/settings').set(H).set('Cookie', p.cookie).send({ depositEnabled: false })).status).toBe(403);
    expect((await request(app).patch('/api/admin/settings').set(H).set('Cookie', adminCookie).send({ depositMin: 9000, depositMax: 100 })).status).toBe(400);
  });
});
