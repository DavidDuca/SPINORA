import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import { startDb, stopDb, resetDb } from './db';
import { createWallet, applyTransaction, getBalance } from '../src/services/wallet.service';
import { WalletTransaction } from '../src/models/WalletTransaction';
import { Wallet } from '../src/models/Wallet';

const uid = () => new mongoose.Types.ObjectId().toString();
beforeAll(startDb); afterAll(stopDb); beforeEach(resetDb);

describe('wallet', () => {
  it('allocates the initial account balance with a ledger entry', async () => {
    const u = uid(); await createWallet(u, 100000);
    expect(await getBalance(u)).toBe(100000);
    const txs = await WalletTransaction.find({ userId: u });
    expect(txs).toHaveLength(1);
    expect(txs[0].type).toBe('initial_allocation');
    expect(txs[0].previousBalance).toBe(0);
  });
  it('debits and credits with consistent ledger', async () => {
    const u = uid(); await createWallet(u, 10000);
    await applyTransaction({ userId: u, type: 'game_debit', amount: -2500, idempotencyKey: 'a' });
    await applyTransaction({ userId: u, type: 'game_credit', amount: 5000, idempotencyKey: 'b' });
    expect(await getBalance(u)).toBe(12500);
    const txs = await WalletTransaction.find({ userId: u }).sort({ createdAt: 1 });
    let run = 0; for (const t of txs) { expect(t.previousBalance).toBe(run); run = t.newBalance; expect(t.newBalance).toBe(t.previousBalance + t.amount); }
    expect(run).toBe(12500);
  });
  it('never allows a negative balance', async () => {
    const u = uid(); await createWallet(u, 1000);
    await expect(applyTransaction({ userId: u, type: 'game_debit', amount: -1001, idempotencyKey: 'x' })).rejects.toMatchObject({ code: 'INSUFFICIENT_BALANCE' });
    expect(await getBalance(u)).toBe(1000);
    expect(await WalletTransaction.countDocuments({ userId: u })).toBe(1);
  });
  it('prevents duplicate transactions (idempotency), including concurrent retries', async () => {
    const u = uid(); await createWallet(u, 10000);
    const args = { userId: u, type: 'game_debit' as const, amount: -1000, idempotencyKey: 'same' };
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => applyTransaction(args)));
    expect(await getBalance(u)).toBe(9000);
    expect(await WalletTransaction.countDocuments({ idempotencyKey: 'same' })).toBe(1);
    expect(results.filter((r) => r.status === 'fulfilled').length).toBeGreaterThan(0);
  });
  it('concurrent debits cannot overspend', async () => {
    const u = uid(); await createWallet(u, 3000);
    await Promise.allSettled(Array.from({ length: 10 }, (_, i) => applyTransaction({ userId: u, type: 'game_debit', amount: -1000, idempotencyKey: `c${i}` })));
    expect(await getBalance(u)).toBe(0);
    expect(await WalletTransaction.countDocuments({ userId: u, type: 'game_debit' })).toBe(3);
  });
  it('ledger entries are immutable', async () => {
    const u = uid(); await createWallet(u, 1000);
    await expect(WalletTransaction.updateOne({ userId: u }, { amount: 1 })).rejects.toThrow(/immutable/);
    await expect(WalletTransaction.deleteMany({ userId: u })).rejects.toThrow(/immutable/);
  });
  it('rejects zero or non-integer amounts', async () => {
    const u = uid(); await createWallet(u, 1000);
    await expect(applyTransaction({ userId: u, type: 'game_debit', amount: 0, idempotencyKey: 'z' })).rejects.toThrow();
    await expect(applyTransaction({ userId: u, type: 'game_debit', amount: -1.5, idempotencyKey: 'f' })).rejects.toThrow();
    expect((await Wallet.findOne({ userId: u }))!.balance).toBe(1000);
  });
});
