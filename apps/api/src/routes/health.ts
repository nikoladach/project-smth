import { Router } from 'express';
import { pingDatabase } from '../db.js';
import { logger } from '../logger.js';

export const healthRouter = Router();

healthRouter.get('/healthz', (_req, res) => {
  res.json({ status: 'ok', ts: new Date().toISOString() });
});

healthRouter.get('/readyz', async (_req, res) => {
  try {
    await pingDatabase();
    res.json({ status: 'ready', db: 'ok' });
  } catch (err) {
    logger.warn({ err }, 'readiness check failed');
    res.status(503).json({ status: 'not_ready', db: 'down' });
  }
});
