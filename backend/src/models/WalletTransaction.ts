import { Schema, model } from 'mongoose';

export const TX_TYPES = ['initial_allocation', 'game_debit', 'game_credit', 'deposit_credit', 'withdrawal_hold', 'withdrawal_refund', 'admin_adjustment'] as const;

const txSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: TX_TYPES, required: true },
    amount: { type: Number, required: true, validate: Number.isInteger }, // signed minor units
    previousBalance: { type: Number, required: true },
    newBalance: { type: Number, required: true, min: 0 },
    referenceId: { type: String, index: true },
    idempotencyKey: { type: String, required: true, unique: true },
    description: { type: String, default: '' },
    status: { type: String, enum: ['completed'], default: 'completed' },
  },
  { timestamps: true }
);
txSchema.index({ userId: 1, createdAt: -1 });
// Ledger is append-only.
for (const op of ['updateOne', 'updateMany', 'findOneAndUpdate', 'deleteOne', 'deleteMany', 'findOneAndDelete'] as const) {
  txSchema.pre(op as any, function () { throw new Error('Ledger entries are immutable'); });
}
export const WalletTransaction = model('WalletTransaction', txSchema);
