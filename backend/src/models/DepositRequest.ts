import { Schema, model } from 'mongoose';

export const DEPOSIT_STATUSES = ['Pending', 'Under Review', 'Approved', 'Rejected', 'Cancelled'] as const;

const schema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    depositRequestId: { type: String, required: true, unique: true },
    requestedAmount: { type: Number, required: true, validate: Number.isInteger }, // minor units
    referenceNumber: { type: String, required: true },
    referenceNormalized: { type: String, required: true, unique: true }, // duplicate-reference guard
    mobileNumber: { type: String, required: true },
    paymentDate: { type: String, required: true },
    paymentTime: { type: String, required: true },
    receiptKey: { type: String }, // private storage key, never a public URL
    status: { type: String, enum: DEPOSIT_STATUSES, default: 'Pending', index: true },
    adminRemarks: { type: String, default: '' },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: Date,
    history: [{ status: String, by: { type: Schema.Types.ObjectId, ref: 'User' }, at: Date, remarks: String, _id: false }],
  },
  { timestamps: true }
);
schema.index({ status: 1, createdAt: -1 });
export const DepositRequest = model('DepositRequest', schema);
