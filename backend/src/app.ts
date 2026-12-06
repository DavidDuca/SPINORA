import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { env } from './config/env';
import { dbReady } from './config/db';
import { errorHandler, notFound } from './middleware/error';
import { requireClientHeader } from './middleware/auth';
import { noStore, strictQuery } from './middleware/security';
import routes from './routes';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1); // Render sits behind a proxy
  app.set('query parser', 'simple'); // no nested objects from query strings
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  if (env.NODE_ENV !== 'test') app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, standardHeaders: true, legacyHeaders: false }));

  app.get('/api/health', (_req, res) => {
    const db = dbReady();
    res.status(db ? 200 : 503).json({ success: db, data: { status: db ? 'ok' : 'degraded', db } });
  });
  app.use('/api', noStore, strictQuery, requireClientHeader, routes);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
