import { z } from 'zod';
import { mobileSchema } from './auth';

export const normalizeReference = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, '');

export const depositSchema = z.object({
  amount: z.coerce.number({ error: 'Amount must be a number' }).positive('Amount must be greater than zero')
    .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, 'Use at most 2 decimal places'),
  referenceNumber: z.string().trim().min(6, 'Reference number is too short').max(40).refine((v) => normalizeReference(v).length >= 6, 'Reference number is invalid'),
  mobileNumber: mobileSchema,
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').refine((d) => {
    const t = Date.parse(d + 'T00:00:00Z'); if (Number.isNaN(t)) return false;
    return t <= Date.now() + 36 * 3600 * 1000 && t >= Date.now() - 60 * 86400000;
  }, 'Payment date must be valid, not in the future, and within the last 60 days'),
  paymentTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24-hour)'),
});

export const adminStatusSchema = z.object({
  status: z.enum(['Under Review', 'Approved', 'Rejected']),
  remarks: z.string().trim().max(1000).optional(),
  rejectionReason: z.string().trim().max(1000).optional(),
  confirm: z.literal(true, { error: 'Confirmation required' }),
}).superRefine((v, ctx) => {
  if (v.status === 'Rejected' && !v.rejectionReason) ctx.addIssue({ code: 'custom', path: ['rejectionReason'], message: 'A rejection reason is required' });
});
