import { z } from 'zod';

export const withdrawalSchema = z.object({
  amount: z.coerce.number({ error: 'Amount must be a number' }).positive('Amount must be greater than zero')
    .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, 'Use at most 2 decimal places')
    .refine((n) => Number.isSafeInteger(Math.round(n * 100)), 'Amount is too large'),
  paymentProvider: z.string().trim().min(2, 'Enter a bank or e-wallet name').max(80)
    .regex(/^[\p{L}\p{N}][\p{L}\p{N} .&()'-]*$/u, 'Enter a valid bank or e-wallet name'),
  accountName: z.string().trim().min(2, 'Enter the account holder name').max(100)
    .regex(/^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u, 'Enter a valid account holder name'),
  accountNumber: z.string().trim().min(4, 'Account number must be at least 4 characters').max(40)
    .regex(/^[A-Za-z0-9][A-Za-z0-9 .-]*$/, 'Enter a valid account number'),
});

export const adminWithdrawalStatusSchema = z.object({
  status: z.enum(['Under Review', 'Approved', 'Rejected']),
  remarks: z.string().trim().max(1000).optional(),
  rejectionReason: z.string().trim().max(1000).optional(),
  confirm: z.literal(true, { error: 'Confirmation required' }),
}).superRefine((v, ctx) => {
  if (v.status === 'Rejected' && !v.rejectionReason) {
    ctx.addIssue({ code: 'custom', path: ['rejectionReason'], message: 'A rejection reason is required' });
  }
});
