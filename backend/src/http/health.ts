import type { RequestHandler } from 'express';
import type { Pool } from 'pg';

/** Healthy means the database answers, because no endpoint works without it. */
export function createHealthHandler(pool: Pool): RequestHandler {
  return async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok' });
    } catch (error) {
      res.err = error as Error;
      res.status(503).json({ status: 'unavailable' });
    }
  };
}
