import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import express from 'express';
import cookieParser from 'cookie-parser';
import { startDb, stopDb, resetDb } from './db';
import { createApp } from '../src/app';
import { User } from '../src/models/User';
import { Wallet } from '../src/models/Wallet';
import { WalletTransaction } from '../src/models/WalletTransaction';
import { authenticate, requireRole } from '../src/middleware/auth';
import { errorHandler } from '../src/middleware/error';

const app = createApp();
const H = { 'x-spinora-client': 'web' };
const valid = {
  fullName: 'Juan Dela Cruz', username: 'Juan_01', email: 'Juan@Example.com', mobile: '0917 123 4567',
  dateOfBirth: '1995-05-05', password: 'Passw0rdX', confirmPassword: 'Passw0rdX', acceptTerms: true,
};
beforeAll(startDb); afterAll(stopDb); beforeEach(resetDb);

describe('registration', () => {
  it('registers, normalizes fields, allocates the starting balance, sets cookies, hides secrets', async () => {
    const res = await request(app).post('/api/auth/register').set(H).send(valid);
    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({ username: 'juan_01', email: 'juan@example.com', mobile: '+639171234567', role: 'player' });
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.balance).toBe(100000);
    expect(res.headers['set-cookie'].join(';')).toMatch(/access_token=.*HttpOnly/);
    const u = await User.findOne({ email: 'juan@example.com' }).select('+passwordHash');
    expect(u!.passwordHash).not.toContain('Passw0rd');
    expect(await WalletTransaction.countDocuments({ userId: u!._id, type: 'initial_allocation' })).toBe(1);
  });
  it('cannot self-register as admin', async () => {
    const res = await request(app).post('/api/auth/register').set(H).send({ ...valid, role: 'admin' });
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('player');
  });
  it.each([
    ['password mismatch', { confirmPassword: 'nope' }],
    ['weak password', { password: 'short', confirmPassword: 'short' }],
    ['underage', { dateOfBirth: new Date().toISOString().slice(0, 10) }],
    ['bad mobile', { mobile: '12345' }],
    ['terms not accepted', { acceptTerms: false }],
    ['bad email', { email: 'nope' }],
  ])('rejects %s', async (_n, patch) => {
    const res = await request(app).post('/api/auth/register').set(H).send({ ...valid, ...patch });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.error.fields).length).toBeGreaterThan(0);
  });
  it('rejects duplicate email/username with 409 and creates no extra wallet', async () => {
    await request(app).post('/api/auth/register').set(H).send(valid);
    const dup = await request(app).post('/api/auth/register').set(H).send({ ...valid, username: 'other' });
    expect(dup.status).toBe(409);
    expect(await Wallet.countDocuments()).toBe(1);
  });
  it('requires the client header on state-changing requests', async () => {
    expect((await request(app).post('/api/auth/register').send(valid)).status).toBe(403);
  });
});

describe('login / session', () => {
  beforeEach(async () => { await request(app).post('/api/auth/register').set(H).send(valid); });
  it('logs in by email or username', async () => {
    expect((await request(app).post('/api/auth/login').set(H).send({ identifier: 'JUAN@example.com', password: 'Passw0rdX' })).status).toBe(200);
    expect((await request(app).post('/api/auth/login').set(H).send({ identifier: 'juan_01', password: 'Passw0rdX' })).status).toBe(200);
  });
  it('rejects invalid credentials with a generic message', async () => {
    const a = await request(app).post('/api/auth/login').set(H).send({ identifier: 'juan_01', password: 'wrong' });
    const b = await request(app).post('/api/auth/login').set(H).send({ identifier: 'ghost', password: 'wrong' });
    expect(a.status).toBe(401); expect(b.status).toBe(401);
    expect(a.body.error.message).toBe(b.body.error.message);
  });
  it('protects /me and serves it with a session', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    const agent = request.agent(app);
    await agent.post('/api/auth/login').set(H).send({ identifier: 'juan_01', password: 'Passw0rdX' });
    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200); expect(me.body.data.user.username).toBe('juan_01');
  });
  it('logout invalidates the session, even for a previously captured cookie', async () => {
    const login = await request(app).post('/api/auth/login').set(H).send({ identifier: 'juan_01', password: 'Passw0rdX' });
    const cookie = (login.headers['set-cookie'] as unknown as string[]).map((c) => c.split(';')[0]).join('; ');
    expect((await request(app).get('/api/auth/me').set('Cookie', cookie)).status).toBe(200);
    expect((await request(app).post('/api/auth/logout').set(H).set('Cookie', cookie)).status).toBe(200);
    expect((await request(app).get('/api/auth/me').set('Cookie', cookie)).status).toBe(401);
  });
  it('blocks suspended users', async () => {
    await User.updateOne({ username: 'juan_01' }, { status: 'suspended' });
    expect((await request(app).post('/api/auth/login').set(H).send({ identifier: 'juan_01', password: 'Passw0rdX' })).status).toBe(403);
  });
  it('forgot/reset password flow works once and invalidates old sessions', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/login').set(H).send({ identifier: 'juan_01', password: 'Passw0rdX' });
    const f = await request(app).post('/api/auth/forgot-password').set(H).send({ email: 'juan@example.com' });
    const token = f.body.data.token;
    expect((await request(app).post('/api/auth/reset-password').set(H).send({ token, password: 'NewPassw0rd' })).status).toBe(200);
    expect((await request(app).post('/api/auth/reset-password').set(H).send({ token, password: 'Another1pass' })).status).toBe(400);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
    expect((await request(app).post('/api/auth/login').set(H).send({ identifier: 'juan_01', password: 'NewPassw0rd' })).status).toBe(200);
    const unknown = await request(app).post('/api/auth/forgot-password').set(H).send({ email: 'none@example.com' });
    expect(unknown.status).toBe(200); expect(unknown.body.data.token).toBeUndefined();
  });
});

describe('role-based access', () => {
  it('admin-only routes reject anonymous and player users and allow admins', async () => {
    const t = express(); t.use(cookieParser());
    t.get('/admin-only', authenticate, requireRole('admin'), (_q, r) => { r.json({ ok: true }); });
    t.use(errorHandler);
    const cookieOf = (r: request.Response) => (r.headers['set-cookie'] as unknown as string[]).map((c) => c.split(';')[0]).join('; ');
    await request(app).post('/api/auth/register').set(H).send(valid);
    await User.create({ fullName: 'Ad Min', username: 'boss', email: 'boss@example.com', mobile: '+639170000000', dateOfBirth: new Date('1990-01-01'),
      passwordHash: await bcrypt.hash('AdminPassw0rd!', 4), role: 'admin', acceptedTermsAt: new Date() });
    const player = cookieOf(await request(app).post('/api/auth/login').set(H).send({ identifier: 'juan_01', password: 'Passw0rdX' }));
    const admin = cookieOf(await request(app).post('/api/auth/login').set(H).send({ identifier: 'boss', password: 'AdminPassw0rd!' }));
    expect((await request(t).get('/admin-only')).status).toBe(401);
    expect((await request(t).get('/admin-only').set('Cookie', player)).status).toBe(403);
    expect((await request(t).get('/admin-only').set('Cookie', admin)).status).toBe(200);
  });
});
