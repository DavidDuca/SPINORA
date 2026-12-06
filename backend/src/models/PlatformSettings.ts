import { Schema, model } from 'mongoose';

const gameCfg = new Schema(
  { enabled: { type: Boolean, default: true }, minBet: Number, maxBet: Number, config: Schema.Types.Mixed },
  { _id: false }
);
const schema = new Schema(
  {
    key: { type: String, default: 'global', unique: true },
    initialCredits: { type: Number, default: 100000 }, // minor units (1000 credits)
    deposit: {
      enabled: { type: Boolean, default: false },
      min: { type: Number, default: 10000 },
      max: { type: Number, default: 5000000 },
      instructions: { type: String, default: '' },
      qrKey: String, // private storage key of operator-supplied QRPH image
    },
    games: {
      'color-game': gameCfg,
      'super-ace': gameCfg,
      'scatter-slots': gameCfg,
    },
  },
  { timestamps: true }
);
export const PlatformSettings = model('PlatformSettings', schema);
