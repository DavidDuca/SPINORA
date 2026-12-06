import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import http from 'http';
import { AddressInfo } from 'net';
import { io as client } from 'socket.io-client';
import request from 'supertest';
import { startDb, stopDb, resetDb } from './db';
import { app, H, player, play } from './helpers';
import { Wallet } from '../src/models/Wallet';
import { WalletTransaction } from '../src/models/WalletTransaction';
import { GameSession } from '../src/models/GameSession';
import { GameRound } from '../src/models/GameRound';
import { PlatformSettings } from '../src/models/PlatformSettings';
import { ColorGameManager } from '../src/sockets/colorGame';
import { createSocketServer } from '../src/sockets';
import { payoutFor } from '../src/games/colorGame/engine';

beforeAll(startDb); afterAll(stopDb); beforeEach(resetDb);
const bal = async (id: string) => (await Wallet.findOne({ userId: id }))!.balance;
async function openRound(m = new ColorGameManager(null)) { const r = (await m.openRound())!; m.stop(); return { m, round: r }; }

describe('Color Game rounds', () => {
  it('accepts bets only while a round is open, validates colour and amount', async () => {
    const p = await player('a');
    expect((await play(p.cookie, 'color-game', { bet: 10, color: 'red' })).status).toBe(409); // no round yet
    await openRound();
    expect((await play(p.cookie, 'color-game', { bet: 10, color: 'purple' })).status).toBe(400);
    expect((await play(p.cookie, 'color-game', { bet: 0, color: 'red' })).status).toBe(400);
    expect((await play(p.cookie, 'color-game', { bet: 10, color: 'red', outcome: ['red'] })).status).toBe(400);
    expect((await play(p.cookie, 'color-game', { bet: 10, color: 'red' })).status).toBe(201);
    expect(await bal(p.id)).toBe(99000);
  });
  it('closes, draws on the server, settles every bet exactly once and records history', async () => {
    const a = await player('a'), b = await player('b'); const { m, round } = await openRound();
    await play(a.cookie, 'color-game', { bet: 10, color: 'red' }); await play(a.cookie, 'color-game', { bet: 5, color: 'blue' });
    await play(b.cookie, 'color-game', { bet: 20, color: 'green' });
    const closed = (await m.closeRound(round._id))!;
    expect(closed.status).toBe('closed'); expect(closed.result).toHaveLength(3);
    expect(await m.closeRound(round._id)).toBeNull(); // result can never be redrawn
    const sessions = await GameSession.find({ roundId: round._id });
    expect(sessions).toHaveLength(3);
    for (const s of sessions) {
      expect(s.status).toBe('completed');
      expect(s.payout).toBe(payoutFor(s.bet, (s.outcome as any).color, closed.result, round.configSnapshot as any));
      expect(await WalletTransaction.countDocuments({ referenceId: s.id, type: 'game_credit' })).toBe(s.payout > 0 ? 1 : 0);
    }
    expect((await GameRound.findById(round._id))!.status).toBe('resolved');
    for (const u of [a, b]) {
      const txs = await WalletTransaction.find({ userId: u.id });
      expect(txs.reduce((s, t) => s + t.amount, 0)).toBe(await bal(u.id));
    }
    const hist = await request(app).get('/api/games/history?gameId=color-game').set(H).set('Cookie', a.cookie);
    expect(hist.body.data).toHaveLength(2); expect(hist.body.data[0].outcome.result).toHaveLength(3);
  });
  it('rejects bets after the round closes and after its deadline', async () => {
    const p = await player('a'); const { m, round } = await openRound();
    await GameRound.updateOne({ _id: round._id }, { closesAt: new Date(Date.now() - 1000) });
    expect((await play(p.cookie, 'color-game', { bet: 10, color: 'red' })).status).toBe(409);
    await m.closeRound(round._id);
    expect((await play(p.cookie, 'color-game', { bet: 10, color: 'red' })).status).toBe(409);
    expect(await bal(p.id)).toBe(100000);
  });
  it('settling twice never double-pays (crash recovery)', async () => {
    const p = await player('a'); const { m, round } = await openRound();
    await play(p.cookie, 'color-game', { bet: 10, color: 'red' });
    await m.closeRound(round._id);
    const after = await bal(p.id); const { resolveRound } = await import('../src/services/game.service');
    await resolveRound(round._id); await resolveRound(round._id);
    expect(await bal(p.id)).toBe(after);
    // a round left 'closed' with unsettled bets is settled on start()
    const p2 = await player('b'); const r2 = (await new ColorGameManager(null).openRound())!;
    await play(p2.cookie, 'color-game', { bet: 10, color: 'blue' });
    await GameRound.updateOne({ _id: r2._id }, { status: 'closed', result: ['blue', 'blue', 'white'] });
    const m2 = new ColorGameManager(null); await m2.start(); m2.stop();
    const s = (await GameSession.findOne({ roundId: r2._id }))!;
    expect(s.status).toBe('completed'); expect(s.payout).toBe(3000);
  });
  it('freezes the rules per round: later config edits do not change an open round', async () => {
    const { round } = await openRound();
    await PlatformSettings.updateOne({ key: 'global' }, { $set: { 'games.color-game.config': { perMatchMultiplier: 50 } } });
    const p = await player('a'); await play(p.cookie, 'color-game', { bet: 10, color: 'red' });
    expect(((await GameRound.findById(round._id))!.configSnapshot as any).perMatchMultiplier).toBe(1);
  });
});

describe('Socket.IO', () => {
  it('rejects anonymous sockets, serves state to players, pushes round/result/wallet events', async () => {
    const server = http.createServer(); const io = createSocketServer(server);
    await new Promise<void>((r) => server.listen(0, r)); const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const m = new ColorGameManager(io);
    try {
      const anon = client(url, { reconnection: false, transports: ['websocket'] });
      expect(await new Promise((res) => anon.on('connect_error', (e) => res(e.message)))).toBe('unauthorized'); anon.close();
      const p = await player('a'); await m.openRound(); m.stop();
      const s = client(url, { reconnection: false, transports: ['websocket'], extraHeaders: { cookie: p.cookie } });
      const state: any = await new Promise((res) => s.on('color:state', res));
      expect(state.round.roundNumber).toBe(1); expect(state.round.colors).toHaveLength(6);
      const wallet = new Promise<any>((res) => s.on('wallet:update', res)); const result = new Promise<any>((res) => s.on('color:result', res));
      await play(p.cookie, 'color-game', { bet: 10, color: 'red' });
      expect((await wallet).balance).toBe(99000);
      await m.closeRound(state.round && (await GameRound.findOne({ roundNumber: 1 }))!._id);
      expect((await result).result).toHaveLength(3); s.close();
    } finally { m.stop(); io.close(); server.close(); }
  });
});
