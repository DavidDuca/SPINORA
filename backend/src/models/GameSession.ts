import { Schema, model } from 'mongoose';

const schema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    gameId: { type: String, enum: ['color-game', 'super-ace', 'scatter-slots'], required: true },
    roundId: { type: Schema.Types.ObjectId, ref: 'GameRound' },
    bet: { type: Number, required: true },
    payout: { type: Number, required: true, default: 0 },
    outcome: { type: Schema.Types.Mixed, required: true },
    idempotencyKey: String,
    status: { type: String, enum: ['open', 'pending_gamble', 'completed'], default: 'completed' },
  },
  { timestamps: true }
);
schema.index({ userId: 1, createdAt: -1 });
schema.index({ userId: 1, idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } });
schema.index({ roundId: 1, status: 1 });
schema.index({ gameId: 1, createdAt: -1 });
schema.index({ userId: 1, gameId: 1 }, { unique: true, partialFilterExpression: { status: 'pending_gamble' } });
export const GameSession = model('GameSession', schema);
