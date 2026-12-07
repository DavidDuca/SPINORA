import { z } from 'zod';
const bet = z.coerce.number({ error: 'Bet must be a number' }).positive('Bet must be greater than zero')
  .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, 'Use at most 2 decimal places');
// .strict(): any client attempt to send an outcome, payout, balance or cards is rejected outright.
export const instantPlaySchema = z.object({ bet }).strict();
export const colorPlaySchema = z.object({ bet, color: z.string().min(1).max(20) }).strict();
export const superAceFreePlaySchema = z.object({}).strict();
export const superAceMultiplierSchema = z.object({ choice: z.enum(['keep', 'double', 'ten']) }).strict();
