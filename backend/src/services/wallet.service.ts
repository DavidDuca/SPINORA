import mongoose, { ClientSession } from 'mongoose';
import { Wallet } from '../models/Wallet';
import { WalletTransaction, TX_TYPES } from '../models/WalletTransaction';
import { AppError } from '../utils/errors';

export type TxType = (typeof TX_TYPES)[number];
export interface ApplyArgs {
  userId: string | mongoose.Types.ObjectId;
  type: TxType;
  amount: number; // signed integer minor units; negative = debit
  idempotencyKey: string;
  referenceId?: string;
  description?: string;
}

/** Core atomic balance change. Must run inside a transaction session. */
async function applyInSession(a: ApplyArgs, session: ClientSession) {
  if (!Number.isInteger(a.amount) || a.amount === 0) throw new AppError(400, 'Invalid amount');
  const filter: Record<string, unknown> = { userId: a.userId };
  if (a.amount < 0) filter.balance = { $gte: -a.amount }; // never go negative
  const updated = await Wallet.findOneAndUpdate(filter, { $inc: { balance: a.amount } }, { new: true, session });
  if (!updated) {
    const exists = await Wallet.exists({ userId: a.userId }).session(session);
    throw new AppError(exists ? 400 : 404, exists ? 'Insufficient balance' : 'Wallet not found', exists ? 'INSUFFICIENT_BALANCE' : undefined);
  }
  const [tx] = await WalletTransaction.create(
    [{
      userId: a.userId, type: a.type, amount: a.amount,
      previousBalance: updated.balance - a.amount, newBalance: updated.balance,
      referenceId: a.referenceId, idempotencyKey: a.idempotencyKey, description: a.description ?? '',
    }],
    { session }
  );
  return tx;
}

/** Apply a balance change exactly once per idempotencyKey. Safe to retry. */
export async function applyTransaction(a: ApplyArgs, outer?: ClientSession) {
  const existing = await WalletTransaction.findOne({ idempotencyKey: a.idempotencyKey });
  if (existing) return { tx: existing, duplicate: true };
  if (outer) return { tx: await applyInSession(a, outer), duplicate: false };
  const session = await mongoose.startSession();
  try {
    let tx: any;
    await session.withTransaction(async () => { tx = await applyInSession(a, session); });
    return { tx, duplicate: false };
  } catch (e: any) {
    if (e?.code === 11000) {
      const dup = await WalletTransaction.findOne({ idempotencyKey: a.idempotencyKey });
      if (dup) return { tx: dup, duplicate: true };
    }
    throw e;
  } finally {
    await session.endSession();
  }
}

export async function createWallet(userId: mongoose.Types.ObjectId | string, initialMinor: number, session?: ClientSession) {
  await Wallet.create([{ userId, balance: 0 }], { session });
  if (initialMinor > 0) {
    await applyTransaction(
      { userId, type: 'initial_allocation', amount: initialMinor, idempotencyKey: `init:${userId}`, description: 'Initial virtual credits (not withdrawable)' },
      session
    );
  }
}

export const getBalance = async (userId: string) => (await Wallet.findOne({ userId }))?.balance ?? 0;
