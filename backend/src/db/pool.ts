import pg from 'pg';

// PostgreSQL bigint arrives as a string by default. Our bigints are amounts in cents, far below
// Number.MAX_SAFE_INTEGER, but fail loudly rather than round silently if that ever changes.
function parseBigInt(value: string): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new RangeError(`bigint value ${value} is outside the safe integer range`);
  }
  return parsed;
}

pg.types.setTypeParser(pg.types.builtins.INT8, parseBigInt);

export function createPool(connectionString: string): pg.Pool {
  const pool = new pg.Pool({
    connectionString,
    max: 10,
    connectionTimeoutMillis: 5_000,
    // A stuck transaction must not hold product row locks forever.
    lock_timeout: 5_000,
    statement_timeout: 10_000,
    idle_in_transaction_session_timeout: 10_000,
  });
  // When a connection drops in the middle of a transaction, the running query already rejects. The
  // client also emits `error`, and without a listener that event would end the whole process.
  pool.on('connect', (client) => client.on('error', () => {}));
  return pool;
}
