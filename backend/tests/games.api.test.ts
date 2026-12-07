import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { startDb, stopDb, resetDb } from './db';
import { app, H, player, play } from './helpers';
import { Wallet } from '../src/models/Wallet';
import { WalletTransaction } from '../src/models/WalletTransaction';
import { GameSession } from '../src/models/GameSession';
import { SuperAceFreeDeal } from '../src/models/SuperAceFreeDeal';
import { PlatformSettings } from '../src/models/PlatformSettings';
import { settle } from '../src/games/superAce/engine';
import { superAceDefaults } from '../src/games/superAce/config';

beforeAll(startDb); afterAll(stopDb); beforeEach(resetDb);
const bal = async (id: string) => (await Wallet.findOne({ userId: id }))!.balance;

describe('game lobby', () => {
  it('lists exactly three games with status and limits; requires login', async () => {
    const p = await player('a');
    const r = await request(app).get('/api/games').set(H).set('Cookie', p.cookie);
    expect(r.body.data.map((g: any) => g.id).sort()).toEqual(['color-game', 'scatter-slots', 'super-ace']);
    r.body.data.forEach((g: any) => { expect(g.status).toBe('available'); expect(g.minBet).toBeGreaterThan(0); });
    expect((await request(app).get('/api/games').set(H)).status).toBe(401);
    expect((await request(app).get('/api/games/unknown').set(H).set('Cookie', p.cookie)).status).toBe(404);
  });
});

describe.each(['scatter-slots', 'super-ace'])('%s (instant game)', (game) => {
  it('debits, credits and records every spin with a consistent ledger', async () => {
    const p = await player('a'); const start = await bal(p.id); let net = 0;
    for (let i = 0; i < 25; i++) {
      let r = await play(p.cookie, game, { bet: 10 });
      expect(r.status).toBe(201);
      let s = r.body.data.session;
      if (game === 'super-ace' && s.status === 'pending_gamble') {
        r = await request(app).post(`/api/games/super-ace/${s.id}/multiplier`).set(H).set('Cookie', p.cookie).send({ choice: 'keep' });
        expect(r.status).toBe(200); s = r.body.data.session;
      }
      net += s.payout - s.bet;
      expect(r.body.data.balance).toBe(start + net);
      expect(await GameSession.findById(s.id)).toBeTruthy();
      const txs = await WalletTransaction.find({ referenceId: s.id });
      expect(txs.filter((t) => t.type === 'game_debit')).toHaveLength(1);
      expect(txs.filter((t) => t.type === 'game_credit')).toHaveLength(s.payout > 0 ? 1 : 0);
    }
    expect(await bal(p.id)).toBe(start + net);
    const all = await WalletTransaction.find({ userId: p.id }).sort({ createdAt: 1, _id: 1 });
    expect(all.reduce((s, t) => s + t.amount, 0)).toBe(await bal(p.id)); // ledger sums to the balance
    expect(await GameSession.countDocuments({ userId: p.id, gameId: game })).toBe(25);
  });
  it.each([['zero', 0], ['negative', -5], ['text', 'abc'], ['below min', 0.5], ['above max', 99999], ['3 decimals', 1.005]])('rejects invalid bet: %s', async (_n, bet) => {
    const p = await player('a'); const r = await play(p.cookie, game, { bet });
    expect(r.status).toBe(400); expect(await bal(p.id)).toBe(100000); expect(await GameSession.countDocuments()).toBe(0);
  });
  it('rejects a bet above the available balance without side effects', async () => {
    const p = await player('a'); await Wallet.updateOne({ userId: p.id }, { balance: 500 });
    const r = await play(p.cookie, game, { bet: 10 });
    expect(r.status).toBe(400); expect(r.body.error.code).toBe('INSUFFICIENT_BALANCE');
    expect(await bal(p.id)).toBe(500); expect(await GameSession.countDocuments()).toBe(0);
    expect(await WalletTransaction.countDocuments({ type: 'game_debit' })).toBe(0);
  });
  it('rejects any client-supplied outcome, payout, balance or cards', async () => {
    const p = await player('a');
    for (const extra of [{ outcome: 'win' }, { payout: 1e9 }, { balance: 1e9 }, { cards: ['AS', 'AH', 'AD'] }, { grid: [] }, { result: 'win' }, { userId: 'x' }]) {
      const r = await play(p.cookie, game, { bet: 10, ...extra });
      expect(r.status).toBe(400);
    }
    expect(await bal(p.id)).toBe(100000); expect(await GameSession.countDocuments()).toBe(0);
  });
  it('cannot be played when disabled by configuration', async () => {
    const p = await player('a');
    await PlatformSettings.updateOne({ key: 'global' }, { $set: { [`games.${game}.enabled`]: false } }, { upsert: true });
    const r = await play(p.cookie, game, { bet: 10 }); expect(r.status).toBe(403);
    expect((await request(app).get('/api/games').set(H).set('Cookie', p.cookie)).body.data.find((g: any) => g.id === game).status).toBe('unavailable');
    expect(await bal(p.id)).toBe(100000);
  });
  it('is idempotent for a repeated Idempotency-Key (incl. concurrent retries)', async () => {
    const p = await player('a');
    const rs = await Promise.all(Array.from({ length: 5 }, () => play(p.cookie, game, { bet: 10 }, 'retry-key-0001')));
    rs.forEach((r) => expect([200, 201]).toContain(r.status));
    expect(new Set(rs.map((r) => r.body.data.session.id)).size).toBe(1);
    expect(await GameSession.countDocuments()).toBe(1);
    expect(await WalletTransaction.countDocuments({ type: 'game_debit' })).toBe(1);
  });
  it('never overspends under concurrent plays', async () => {
    const p = await player('a'); await Wallet.updateOne({ userId: p.id }, { balance: 3000 });
    await Promise.all(Array.from({ length: 12 }, () => play(p.cookie, game, { bet: 10 })));
    expect(await bal(p.id)).toBeGreaterThanOrEqual(0);
    // balance was set to 3000 directly in this test, so measure only the game ledger entries made since
    const games = await WalletTransaction.find({ userId: p.id, type: { $in: ['game_debit', 'game_credit'] } });
    expect(games.reduce((s, t) => s + t.amount, 0) + 3000).toBe(await bal(p.id));
    expect(await WalletTransaction.countDocuments({ type: 'game_debit' })).toBeLessThanOrEqual(12);
  });
  it('history shows only the caller\'s sessions', async () => {
    const a = await player('a'), b = await player('b');
    await play(a.cookie, game, { bet: 10 }); await play(a.cookie, game, { bet: 10 }); await play(b.cookie, game, { bet: 10 });
    const h = await request(app).get(`/api/games/history?gameId=${game}`).set(H).set('Cookie', a.cookie);
    expect(h.body.data).toHaveLength(2); expect(h.body.meta.total).toBe(2);
  });
});

describe('super-ace server-side settlement', () => {
  it('payout equals the rules applied to the cards the SERVER dealt', async () => {
    const p = await player('a');
    for (let i = 0; i < 20; i++) {
      let s = (await play(p.cookie, 'super-ace', { bet: 7.77 })).body.data.session;
      const o = s.outcome; expect(o.playerHand).toHaveLength(3); expect(o.dealerHand).toHaveLength(3);
      expect(new Set([...o.playerHand, ...o.dealerHand].map((c: any) => c.rank + c.suit)).size).toBe(6); // no duplicate cards
      const expected = settle(o.playerHand, o.dealerHand, 777, superAceDefaults.config).payout;
      if (s.status === 'pending_gamble') {
        expect(o.basePayout).toBe(expected);
        s = (await request(app).post(`/api/games/super-ace/${s.id}/multiplier`).set(H).set('Cookie', p.cookie).send({ choice: 'keep' })).body.data.session;
      }
      expect(s.payout).toBe(expected);
    }
  });

  it('holds a win until a multiplier choice and settles it once', async () => {
    const p = await player('ace_multiplier'); let pending: any; let pendingBalance = 0;
    for (let i = 0; i < 30 && !pending; i++) {
      const r = await play(p.cookie, 'super-ace', { bet: 1 });
      expect(r.status).toBe(201);
      if (r.body.data.session.status === 'pending_gamble') { pending = r.body.data.session; pendingBalance = r.body.data.balance; }
    }
    expect(pending).toBeTruthy();
    expect(pending.payout).toBe(0);
    const settled = await request(app).post(`/api/games/super-ace/${pending.id}/multiplier`).set(H).set('Cookie', p.cookie).send({ choice: 'keep' });
    expect(settled.status).toBe(200);
    expect(settled.body.data.session).toMatchObject({ status: 'completed', payout: pending.outcome.basePayout });
    expect(settled.body.data.balance).toBe(pendingBalance + pending.outcome.basePayout);
    expect(await WalletTransaction.countDocuments({ referenceId: pending.id, type: 'game_credit' })).toBe(1);
    const duplicate = await request(app).post(`/api/games/super-ace/${pending.id}/multiplier`).set(H).set('Cookie', p.cookie).send({ choice: 'keep' });
    expect(duplicate.status).toBe(200); expect(duplicate.body.data.duplicate).toBe(true);
    expect((await request(app).post(`/api/games/super-ace/${pending.id}/multiplier`).set(H).set('Cookie', p.cookie).send({ choice: 'ten' })).status).toBe(409);
  });

  it('plays a saved free deal without debiting a stake and consumes it once', async () => {
    const p = await player('ace_free_deal');
    const source = await GameSession.create({ userId: p.id, gameId: 'super-ace', bet: 100, payout: 0, outcome: {}, status: 'completed' });
    await SuperAceFreeDeal.create({ userId: p.id, sourceSessionId: source.id, bet: 100, configSnapshot: superAceDefaults.config });
    const state = await request(app).get('/api/games/super-ace/state').set(H).set('Cookie', p.cookie);
    expect(state.body.data.freeDeals).toBe(1);
    const before = await bal(p.id);
    const r = await request(app).post('/api/games/super-ace/free-play').set(H).set('Cookie', p.cookie).set('Idempotency-Key', 'free-deal-001').send({});
    expect(r.status).toBe(201);
    expect(r.body.data.session).toMatchObject({ bet: 0, status: 'completed' });
    expect(r.body.data.session.outcome).toMatchObject({ freeDeal: true, freeDealStake: 100 });
    expect(await WalletTransaction.countDocuments({ referenceId: r.body.data.session.id, type: 'game_debit' })).toBe(0);
    expect(r.body.data.balance).toBe(before + r.body.data.session.payout);
    const duplicate = await request(app).post('/api/games/super-ace/free-play').set(H).set('Cookie', p.cookie).set('Idempotency-Key', 'free-deal-001').send({});
    expect(duplicate.status).toBe(201); expect(duplicate.body.data.session.id).toBe(r.body.data.session.id);
    expect((await request(app).get('/api/games/super-ace/state').set(H).set('Cookie', p.cookie)).body.data.freeDeals).toBe(0);
  });
});
