import { z } from 'zod';
import { SYMBOLS } from './symbols';

const ints = (min: number, max: number) => z.number().int().min(min).max(max);
export const colorGameConfigSchema = z.object({
  colors: z.array(z.string().trim().min(2).max(20)).min(2).max(12).refine((a) => new Set(a).size === a.length, 'Colours must be unique'),
  diceCount: ints(1, 6), perMatchMultiplier: z.number().min(0).max(10), returnStake: z.boolean(),
  roundSeconds: ints(5, 300), resultSeconds: ints(3, 60),
}).partial().strict();
export const superAceConfigSchema = z.object({
  winReturnBp: ints(10000, 50000), pushReturnBp: ints(0, 10000), aceBonusBp: ints(0, 50000), aceBonusMinAces: ints(1, 3),
}).partial().strict();
const pay = z.object({ 3: z.number().min(0).max(5000), 4: z.number().min(0).max(5000), 5: z.number().min(0).max(5000) })
  .refine((p) => p[3] <= p[4] && p[4] <= p[5], 'Payouts must not decrease with more matching symbols');
const sym = z.enum(SYMBOLS);
export const slotsConfigSchema = z.object({
  reels: z.array(z.array(sym).min(12).max(80)).length(5),
  paytable: z.partialRecord(sym, pay), scatterPay: pay,
}).partial().strict().superRefine((v, ctx) => {
  v.reels?.forEach((r, i) => { if ((i === 0 || i === 4) && r.includes('wild')) ctx.addIssue({ code: 'custom', path: ['reels', i], message: 'Wild is not allowed on the first and last reel' }); });
});
export const CONFIG_SCHEMAS: Record<string, z.ZodTypeAny> = { 'color-game': colorGameConfigSchema, 'super-ace': superAceConfigSchema, 'scatter-slots': slotsConfigSchema };
