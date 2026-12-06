import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors';

export const notFound = (_req: Request, res: Response) =>
  res.status(404).json({ success: false, error: { message: 'Not found' } });

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const i of err.issues) fields[i.path.join('.') || '_'] ??= i.message;
    return res.status(400).json({ success: false, error: { message: 'Validation failed', fields } });
  }
  if (err instanceof AppError) return res.status(err.status).json({ success: false, error: { message: err.message, code: err.code } });
  if (err?.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ success: false, error: { message: 'File too large' } });
  if (err?.code === 11000) return res.status(409).json({ success: false, error: { message: 'Duplicate value' } });
  if (process.env.NODE_ENV !== 'test') console.error(err);
  res.status(500).json({ success: false, error: { message: 'Internal server error' } });
}
export const asyncH = (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => { fn(req, res, next).catch(next); };
