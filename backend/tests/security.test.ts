import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import fs from 'fs'; import path from 'path';
import bcrypt from 'bcrypt';
import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { startDb, stopDb, resetDb } from './db';
import { app, H, player, cookieOf } from './helpers';
import { User } from '../src/models/User';
import { cookieOptions } from '../src/services/auth.service';
import { S3Storage } from '../src/services/storage/s3';
import { sniffImage } from '../src/services/storage';
import { envSchema } from '../src/config/env';

beforeAll(startDb); afterAll(stopDb); beforeEach(resetDb);

describe('query hardening', () => {
  let admin = '';
  beforeEach(async () => {
    await User.create({ fullName: 'Ad Min', username: 'boss', email: 'boss@example.com', mobile: '+639170000000', dateOfBirth: new Date('1990-01-01'), passwordHash: await bcrypt.hash('AdminPassw0rd!', 4), role: 'admin', acceptedTermsAt: new Date() });
    admin = cookieOf(await request(app).post('/api/auth/login').set(H).send({ identifier: 'boss', password: 'AdminPassw0rd!' }));
  });
  it('rejects operator injection and repeated parameters on admin and player routes', async () => {
    const p = await player('a');
    for (const u of ['/api/admin/users?status[$ne]=zzz', '/api/admin/users?search[$regex]=.*', '/api/admin/deposits?status[$ne]=x', '/api/admin/audit-logs?action[$gt]=', '/api/admin/users?status=a&status=b', '/api/admin/reports/players?from[$gt]=1'])
      expect((await request(app).get(u).set(H).set('Cookie', admin)).status, u).toBe(400);
    for (const u of ['/api/wallet/transactions?type[$ne]=x', '/api/games/history?gameId[$ne]=x', '/api/deposits?page[$gt]=0'])
      expect((await request(app).get(u).set(H).set('Cookie', p.cookie)).status, u).toBe(400);
    expect((await request(app).get('/api/admin/users?status=active&search=player').set(H).set('Cookie', admin)).status).toBe(200);
  });
  it('sends no-store, no x-powered-by and security headers', async () => {
    const r = await request(app).get('/api/health');
    expect(r.headers['x-powered-by']).toBeUndefined(); expect(r.headers['x-content-type-options']).toBe('nosniff'); expect(r.headers['strict-transport-security']).toBeDefined();
    const p = await player('a'); const w = await request(app).get('/api/wallet').set(H).set('Cookie', p.cookie); expect(w.headers['cache-control']).toBe('no-store');
  });
  it('only allows the configured frontend origin via CORS', async () => {
    const ok = await request(app).get('/api/health').set('Origin', 'http://localhost:5173'); expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    const bad = await request(app).get('/api/health').set('Origin', 'https://evil.example'); expect(bad.headers['access-control-allow-origin']).not.toBe('https://evil.example'); // browsers block it: header only ever names the configured origin
    expect(bad.headers['access-control-allow-credentials']).toBe('true');
  });
});

describe('session cookies', () => {
  it('are httpOnly always; Secure in production; Lax on a shared site, None when cross-site', () => {
    expect(cookieOptions(false)).toMatchObject({ httpOnly: true, secure: false, sameSite: 'lax' });
    expect(cookieOptions(true, '.example.com')).toMatchObject({ httpOnly: true, secure: true, sameSite: 'lax', domain: '.example.com' });
    expect(cookieOptions(true)).toMatchObject({ httpOnly: true, secure: true, sameSite: 'none' });
  });
});

describe('S3-compatible storage provider', () => {
  const fake = () => { const store = new Map<string, Buffer>(); const sent: any[] = [];
    return { store, sent, send: async (c: any) => { sent.push(c);
      if (c instanceof PutObjectCommand) { store.set(c.input.Key!, c.input.Body as Buffer); return {}; }
      if (c instanceof GetObjectCommand) { const b = store.get(c.input.Key!); if (!b) throw new Error('NoSuchKey'); return { Body: (async function* () { yield b; })() }; } throw new Error('unexpected'); } }; };
  const cfg = { bucket: 'b', accessKeyId: 'k', secretAccessKey: 's', prefix: 'spinora/' };
  it('stores private objects under random keys and reads them back', async () => {
    const f = fake(); const s = new S3Storage(cfg, f as any); const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16, 7)]);
    expect(sniffImage(png)).toBe('image/png');
    const key = await s.put('receipts', png, 'image/png'); expect(key).toMatch(/^receipts\/[a-f0-9-]{36}\.png$/);
    expect([...f.store.keys()][0]).toBe(`spinora/${key}`); expect(f.sent[0].input.ACL).toBeUndefined(); expect(f.sent[0].input.CacheControl).toMatch(/no-store/);
    const got = await s.get(key); expect(got!.mime).toBe('image/png'); expect(got!.data.equals(png)).toBe(true);
  });
  it('refuses traversal-style or unknown keys and returns null for missing objects', async () => {
    const f = fake(); const s = new S3Storage(cfg, f as any);
    for (const k of ['../etc/passwd', 'receipts/../../x.png', 'receipts/notauuid.png', '/receipts/00000000-0000-0000-0000-000000000000.png']) expect(await s.get(k)).toBeNull();
    expect(await s.get('receipts/00000000-0000-0000-0000-000000000000.png')).toBeNull(); expect(f.sent).toHaveLength(1);
  });
  it('requires credentials and bucket', () => { expect(() => new S3Storage({ bucket: '', accessKeyId: '', secretAccessKey: '' } as any)).toThrow(/bucket/); });
});

describe('deployment readiness', () => {
  it('health check reports ok with a live database', async () => {
    const r = await request(app).get('/api/health'); expect(r.status).toBe(200); expect(r.body.data).toEqual({ status: 'ok', db: true });
  });
  it('documents every environment variable the server reads', () => {
    const example = fs.readFileSync(path.join(__dirname, '../.env.example'), 'utf8'); const readme = fs.readFileSync(path.join(__dirname, '../../README.md'), 'utf8');
    for (const key of Object.keys(envSchema.shape)) { expect(example, `.env.example is missing ${key}`).toMatch(new RegExp(`^#?\\s*${key}=`, 'm')); expect(readme, `README is missing ${key}`).toContain(key); }
  });
  it('rejects weak or malformed configuration', () => {
    const base = { MONGODB_URI: 'mongodb://x/y', JWT_SECRET: 'x'.repeat(40), JWT_REFRESH_SECRET: 'y'.repeat(40), FRONTEND_URL: 'https://app.example.com' };
    expect(envSchema.safeParse(base).success).toBe(true);
    expect(envSchema.safeParse({ ...base, JWT_SECRET: 'short' }).success).toBe(false);
    expect(envSchema.safeParse({ ...base, FRONTEND_URL: 'not-a-url' }).success).toBe(false);
    expect(envSchema.safeParse({ ...base, FILE_STORAGE_CONFIG: '{bad json' }).success).toBe(false);
  });
});
