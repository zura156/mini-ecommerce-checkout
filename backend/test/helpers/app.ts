import type { Express } from 'express';
import type { Pool } from 'pg';
import { afterAll, beforeEach, inject } from 'vitest';
import { createApp } from '../../src/app.js';
import { createPool } from '../../src/db/pool.js';
import { createLogger } from '../../src/logger.js';

// Deliberately not the production defaults, so a hard-coded rule makes the tests fail.
export const SHIPPING = 700;
export const FREE_SHIPPING_FROM = 5000;

export function buildApp(pool: Pool): Express {
  return createApp({
    pool,
    pricing: { shippingFlatCents: SHIPPING, freeShippingThresholdCents: FREE_SHIPPING_FROM },
    logger: createLogger('silent'),
  });
}

/** Gives a test file its own app on the test database, emptied before every test. */
export function useTestApp(): { app: Express; pool: Pool } {
  const pool = createPool(inject('testDatabaseUrl'));

  beforeEach(async () => {
    await pool.query('TRUNCATE products, orders, order_items RESTART IDENTITY CASCADE');
  });
  afterAll(() => pool.end());

  return { app: buildApp(pool), pool };
}

/** An app whose database refuses every connection: nothing listens on TCP port 1. */
export function useAppWithoutDatabase(): Express {
  const pool = createPool('postgres://nobody@127.0.0.1:1/unreachable');
  afterAll(() => pool.end());
  return buildApp(pool);
}
