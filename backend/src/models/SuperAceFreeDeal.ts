import { Schema, model } from 'mongoose';

const schema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    sourceSessionId: { type: Schema.Types.ObjectId, ref: 'GameSession', required: true, unique: true },
    playedSessionId: { type: Schema.Types.ObjectId, ref: 'GameSession' },
    bet: { type: Number, required: true, min: 1 },
    configSnapshot: { type: Schema.Types.Mixed, required: true },
    status: { type: String, enum: ['available', 'played'], default: 'available' },
  },
  { timestamps: true }
);
schema.index({ userId: 1, status: 1, createdAt: 1 });
export const SuperAceFreeDeal = model('SuperAceFreeDeal', schema);
