import { Schema, model, InferSchemaType } from 'mongoose';

const userSchema = new Schema(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    username: { type: String, required: true, trim: true, lowercase: true, unique: true, minlength: 3, maxlength: 30 },
    email: { type: String, required: true, trim: true, lowercase: true, unique: true },
    mobile: { type: String, required: true, trim: true },
    dateOfBirth: { type: Date, required: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['player', 'admin'], default: 'player', index: true },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
    verificationStatus: { type: String, enum: ['unverified', 'pending', 'verified', 'rejected'], default: 'unverified' },
    reviewRemarks: { type: String, default: '' },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: Date,
    acceptedTermsAt: { type: Date, required: true },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
    tokenVersion: { type: Number, default: 0, select: false },
  },
  { timestamps: true }
);
export type UserDoc = InferSchemaType<typeof userSchema>;
export const User = model('User', userSchema);
