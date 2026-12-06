import { z } from 'zod';
const credits = z.number().refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, 'Use at most 2 decimal places');
export const userUpdateSchema = z.object({
  status: z.enum(['active', 'suspended']).optional(),
  verificationStatus: z.enum(['unverified', 'pending', 'verified', 'rejected']).optional(),
  remarks: z.string().trim().max(1000).optional(),
}).strict().refine((v) => v.status || v.verificationStatus || v.remarks !== undefined, 'Nothing to update');
export const adjustmentSchema = z.object({
  userId: z.string().min(1),
  amount: credits.refine((n) => n !== 0 && Math.abs(n) <= 1_000_000, 'Amount must be non-zero and at most 1,000,000'),
  reason: z.string().trim().min(5, 'A reason of at least 5 characters is required').max(500),
}).strict();
export const announcementSchema = z.object({ title: z.string().trim().min(3).max(120), message: z.string().trim().min(3).max(1000) }).strict();
export const gameUpdateSchema = z.object({
  enabled: z.boolean().optional(), minBet: credits.refine((n) => n >= 0.01).optional(), maxBet: credits.optional(),
  config: z.record(z.string(), z.unknown()).optional(),
}).strict().refine((v) => Object.keys(v).length > 0, 'Nothing to update');
