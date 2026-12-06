import { Schema, model } from 'mongoose';

const walletSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    balance: { type: Number, required: true, default: 0, min: 0, validate: Number.isInteger }, // minor units
    currency: { type: String, default: 'VIRTUAL_CREDITS' },
  },
  { timestamps: true }
);
export const Wallet = model('Wallet', walletSchema);
