import { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/errors';

/** Query values must be plain strings: blocks operator injection such as ?status[$ne]=x and parameter pollution. */
export function strictQuery(req: Request, _res: Response, next: NextFunction) {
  for (const [k, v] of Object.entries(req.query)) {
    if (typeof v !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(k)) return next(new AppError(400, `Invalid query parameter "${k}"`));
  }
  next();
}
/** API responses can hold personal data: never let browsers or proxies cache them. */
export function noStore(_req: Request, res: Response, next: NextFunction) {
  if (!res.getHeader('Cache-Control')) res.set('Cache-Control', 'no-store');
  next();
}
