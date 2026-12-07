import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import { startDb, stopDb, resetDb } from './db';
import { createApp } from '../src/app';
import { User } from '../src/models/User';
import { Wallet } from '../src/models/Wallet';
import { WalletTransaction } from '../src/models/WalletTransaction';
import { WithdrawalRequest } from '../src/models/WithdrawalRequest';
import { AdminAuditLog } from '../src/models/AdminAuditLog';
import { Notification } from '../src/models/Notification';

const app = createApp();
const H = { 'x-spinora-client': 'web' };
const cookieOf = (r: request.Response) => (r.headers['set-cookie'] as unknown as string[]).map((c) => c.split(';')[0]).join('; ');
async function player(n: string) {
  const r = await request(app).post('/api/auth/register').set(H).send({
    fullName: `Player ${n}`, username: `player_${n}`, email: `${n}@example.com`, mobile: '09171234567', dateOfBirth: '1990-01-01',
    password: 'Passw0rdX', confirmPassword: 'Passw0rdX', acceptTerms: true,
  });
  return { cookie: cookieOf(r), id: r.body.data.user.id as string };
}
let adminCookie = '';
async function setupAdmin() {
  await User.create({
    fullName: 'Ad Min', username: 'boss', email: 'boss@example.com', mobile: '+639170000000', dateOfBirth: new Date('1990-01-01'),
    passwordHash: await bcrypt.hash('AdminPassw0rd!', 4), role: 'admin', acceptedTermsAt: new Date(),
  });
  adminCookie = cookieOf(await request(app).post('/api/auth/login').set(H).send({ identifier: 'boss', password: 'AdminPassw0rd!' }));
}
const submit = (cookie: string, over: Record<string, unknown> = {}) => request(app).post('/api/withdrawals').set(H).set('Cookie', cookie).send({
  amount: '10.00', paymentProvider: 'Demo Bank', accountName: 'Player A', accountNumber: '1234567890', ...over,
});
const balance = async (id: string) => (await Wallet.findOne({ userId: id }))!.balance;
const review = (id: string, body: Record<string, unknown>, cookie = adminCookie) =>
  request(app).patch(`/api/admin/withdrawals/${id}/status`).set(H).set('Cookie', cookie).send(body);

beforeAll(startDb); afterAll(stopDb);
beforeEach(async () => { await resetDb(); await setupAdmin(); });

describe('withdrawal requests', () => {
  it('reserves the requested amount, masks account details to the player, and notifies them', async () => {
    const p = await player('a'); const before = await balance(p.id);
    const r = await submit(p.cookie);
    expect(r.status).toBe(201);
    expect(r.body.data.withdrawal.withdrawalRequestId).toMatch(/^WDR-\d{8}-[0-9A-F]{8}$/);
    expect(r.body.data.withdrawal.status).toBe('Pending');
    expect(r.body.data.withdrawal.accountNumber).toBe('••••7890');
    expect(JSON.stringify(r.body)).not.toContain('1234567890');
    expect(r.body.data.message).toMatch(/approved requests are paid separately by the operator/i);
    expect(await balance(p.id)).toBe(before - 1000);
    const hold = await WalletTransaction.findOne({ userId: p.id, type: 'withdrawal_hold' });
    expect(hold).toMatchObject({ amount: -1000, previousBalance: before, newBalance: before - 1000 });
    expect(await Notification.countDocuments({ userId: p.id, type: 'withdrawal_submitted' })).toBe(1);
  });

  it('rewords legacy prototype notices in player notifications', async () => {
    const p = await player('legacy');
    await Notification.insertMany([
      { userId: p.id, type: 'deposit_submitted', title: 'Deposit request submitted', message: 'Request DEP-20261207-ABCD1234 is pending verification. It has not been credited.' },
      { userId: p.id, type: 'withdrawal_submitted', title: 'Withdrawal request submitted', message: 'Request WDR-20261207-ABCD1234 is pending review. The requested amount is reserved while it is reviewed. This prototype does not transfer funds.' },
      { userId: p.id, type: 'withdrawal_approved', title: 'Withdrawal approved', message: 'Request WDR-20261207-ABCD1234 was approved for manual payout. This prototype does not transfer funds; the operator must process the payout separately.' },
    ]);

    const response = await request(app).get('/api/notifications').set(H).set('Cookie', p.cookie);
    const messages = response.body.data.map((item: { message: string }) => item.message);
    expect(messages).toHaveLength(3);
    expect(messages.join(' ')).not.toMatch(/prototype|does not transfer|not been credited/i);
    expect(messages.join(' ')).toContain('Funds are credited to your wallet after the external payment is verified.');
    expect(messages.join(' ')).toContain('Approved requests are paid separately by the operator.');
  });

  it('validates amount and payout account fields', async () => {
    const p = await player('a');
    expect((await submit(p.cookie, { amount: '0' })).status).toBe(400);
    expect((await submit(p.cookie, { amount: '1.001' })).status).toBe(400);
    expect((await submit(p.cookie, { amount: '1001' })).status).toBe(400);
    expect((await submit(p.cookie, { paymentProvider: '<script>' })).status).toBe(400);
    expect((await submit(p.cookie, { accountName: 'X' })).status).toBe(400);
    expect((await submit(p.cookie, { accountNumber: '12' })).status).toBe(400);
    expect(await WithdrawalRequest.countDocuments()).toBe(0);
  });

  it('never allows players to access another player’s payout details', async () => {
    const a = await player('a'), b = await player('b');
    const id = (await submit(a.cookie)).body.data.withdrawal.id;
    expect((await request(app).get(`/api/withdrawals`).set(H).set('Cookie', b.cookie)).body.data).toHaveLength(0);
    expect((await request(app).post(`/api/withdrawals/${id}/cancel`).set(H).set('Cookie', b.cookie)).status).toBe(404);
    const admin = await request(app).get(`/api/admin/withdrawals/${id}`).set(H).set('Cookie', adminCookie);
    expect(admin.status).toBe(200);
    expect(admin.body.data.withdrawal.accountNumber).toBe('1234567890');
  });

  it('refunds a rejected request exactly once and sends the admin message to the player', async () => {
    const p = await player('a'); const initial = await balance(p.id);
    const id = (await submit(p.cookie)).body.data.withdrawal.id;
    expect(await balance(p.id)).toBe(initial - 1000);
    expect((await review(id, { status: 'Rejected', confirm: true })).status).toBe(400);
    const r = await review(id, { status: 'Rejected', rejectionReason: 'Account details do not match', confirm: true });
    expect(r.status).toBe(200);
    expect(await balance(p.id)).toBe(initial);
    expect(await WalletTransaction.countDocuments({ userId: p.id, type: 'withdrawal_refund' })).toBe(1);
    expect(await AdminAuditLog.countDocuments({ action: 'withdrawal.rejected' })).toBe(1);
    const note = await Notification.findOne({ userId: p.id, type: 'withdrawal_rejected' });
    expect(note?.message).toContain('Account details do not match');
    expect((await review(id, { status: 'Rejected', rejectionReason: 'again', confirm: true })).status).toBe(409);
    expect(await balance(p.id)).toBe(initial);
  });

  it('keeps funds reserved after approval and tells the player payouts are made separately', async () => {
    const p = await player('a'); const initial = await balance(p.id);
    const id = (await submit(p.cookie)).body.data.withdrawal.id;
    const r = await review(id, { status: 'Approved', confirm: true, remarks: 'Approved for manual payout' });
    expect(r.status).toBe(200);
    expect(await balance(p.id)).toBe(initial - 1000);
    expect(await WalletTransaction.countDocuments({ userId: p.id, type: 'withdrawal_hold' })).toBe(1);
    expect(await WalletTransaction.countDocuments({ userId: p.id, type: 'withdrawal_refund' })).toBe(0);
    const note = await Notification.findOne({ userId: p.id, type: 'withdrawal_approved' });
    expect(note?.message).toMatch(/approved requests are paid separately by the operator/i);
  });

  it('allows cancellation only while pending and returns the reserved amount', async () => {
    const p = await player('a'); const initial = await balance(p.id);
    const id = (await submit(p.cookie)).body.data.withdrawal.id;
    expect((await request(app).post(`/api/withdrawals/${id}/cancel`).set(H).set('Cookie', p.cookie)).body.data.status).toBe('Cancelled');
    expect(await balance(p.id)).toBe(initial);
    expect((await request(app).post(`/api/withdrawals/${id}/cancel`).set(H).set('Cookie', p.cookie)).status).toBe(409);
  });

  it('restricts admin review routes to administrators', async () => {
    const p = await player('a'); const id = (await submit(p.cookie)).body.data.withdrawal.id;
    expect((await request(app).get('/api/admin/withdrawals').set(H)).status).toBe(401);
    expect((await request(app).get('/api/admin/withdrawals').set(H).set('Cookie', p.cookie)).status).toBe(403);
    expect((await review(id, { status: 'Approved', confirm: true }, p.cookie)).status).toBe(403);
  });
});
