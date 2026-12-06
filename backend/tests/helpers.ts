import request from 'supertest';
import { createApp } from '../src/app';
export const app = createApp();
export const H = { 'x-spinora-client': 'web' };
export const cookieOf = (r: request.Response) => (r.headers['set-cookie'] as unknown as string[]).map((c) => c.split(';')[0]).join('; ');
export async function player(n: string) {
  const r = await request(app).post('/api/auth/register').set(H).send({ fullName: `Player ${n}`, username: `player_${n}`, email: `${n}@example.com`,
    mobile: '09171234567', dateOfBirth: '1990-01-01', password: 'Passw0rdX', confirmPassword: 'Passw0rdX', acceptTerms: true });
  return { cookie: cookieOf(r), id: r.body.data.user.id as string };
}
export const play = (cookie: string, game: string, body: any, key?: string) => {
  const r = request(app).post(`/api/games/${game}/play`).set(H).set('Cookie', cookie); if (key) r.set('Idempotency-Key', key); return r.send(body);
};
