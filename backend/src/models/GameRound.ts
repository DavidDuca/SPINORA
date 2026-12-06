import { Schema, model } from 'mongoose';

// Color Game shared rounds: result is generated at close time and never editable.
const schema = new Schema(
  {
    gameId: { type: String, required: true, index: true },
    roundNumber: { type: Number, required: true },
    status: { type: String, enum: ['betting', 'closed', 'resolved'], default: 'betting' },
    opensAt: Date,
    closesAt: Date,
    result: [String],
    configSnapshot: Schema.Types.Mixed, // rules frozen when the round opens; admin edits only affect later rounds
  },
  { timestamps: true }
);
schema.index({ gameId: 1, roundNumber: -1 }, { unique: true });
export const GameRound = model('GameRound', schema);
