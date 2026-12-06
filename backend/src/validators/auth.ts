import { z } from 'zod';

export const normalizeMobile = (v: string) => {
  const d = v.replace(/[\s-]/g, '');
  if (/^09\d{9}$/.test(d)) return '+63' + d.slice(1);
  if (/^\+639\d{9}$/.test(d)) return d;
  if (/^639\d{9}$/.test(d)) return '+' + d;
  return null;
};
export const mobileSchema = z.string().trim().transform((v, ctx) => {
  const n = normalizeMobile(v);
  if (!n) { ctx.addIssue({ code: 'custom', message: 'Enter a valid Philippine mobile number' }); return z.NEVER; }
  return n;
});
const password = z.string().min(8, 'At least 8 characters').max(72).regex(/[A-Za-z]/, 'Include a letter').regex(/\d/, 'Include a number');

export const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,30}$/, '3-30 letters, numbers or underscores'),
  email: z.string().trim().toLowerCase().email(),
  mobile: mobileSchema,
  dateOfBirth: z.coerce.date().refine((d) => {
    const t = new Date(); t.setFullYear(t.getFullYear() - 18); return d <= t;
  }, 'You must be at least 18 years old'),
  password,
  confirmPassword: z.string(),
  acceptTerms: z.literal(true, { error: 'You must accept the terms and privacy policy' }),
}).refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' });

export const loginSchema = z.object({
  identifier: z.string().trim().toLowerCase().min(1),
  password: z.string().min(1),
  remember: z.boolean().optional(),
});
export const forgotSchema = z.object({ email: z.string().trim().toLowerCase().email() });
export const resetSchema = z.object({ token: z.string().min(20), password });
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1), newPassword: password });
export const profileUpdateSchema = z.object({ fullName: z.string().trim().min(2).max(120).optional(), mobile: mobileSchema.optional() }).strict();
