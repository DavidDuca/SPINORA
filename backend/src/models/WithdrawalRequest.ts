import { Schema, model } from 'mongoose';

export const WITHDRAWAL_STATUSES = ['Pending', 'Under Review', 'Approved', 'Rejected', 'Cancelled'] as const;

const schema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    withdrawalRequestId: { type: String, required: true, unique: true },
    requestedAmount: { type: Number, required: true, validate: Number.isInteger },
    paymentProvider: { type: String, required: true },
    accountName: { type: String, required: true },
    accountNumber: { type: String, required: true },
    status: { type: String, enum: WITHDRAWAL_STATUSES, default: 'Pending', index: true },
    adminRemarks: { type: String, default: '' },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: Date,
    history: [{ status: String, by: { type: Schema.Types.ObjectId, ref: 'User' }, at: Date, remarks: String, _id: false }],
  },
  { timestamps: true }
);
schema.index({ status: 1, createdAt: -1 });
export const WithdrawalRequest = model('WithdrawalRequest', schema);
