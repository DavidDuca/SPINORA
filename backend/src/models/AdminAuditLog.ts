import { Schema, model } from 'mongoose';

const schema = new Schema(
  {
    adminId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    action: { type: String, required: true, index: true },
    targetType: String,
    targetId: String,
    details: Schema.Types.Mixed,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
schema.index({ createdAt: -1 });
for (const op of ['updateOne', 'updateMany', 'findOneAndUpdate', 'deleteOne', 'deleteMany', 'findOneAndDelete'] as const) {
  schema.pre(op as any, function () { throw new Error('Audit logs are immutable'); });
}
export const AdminAuditLog = model('AdminAuditLog', schema);
