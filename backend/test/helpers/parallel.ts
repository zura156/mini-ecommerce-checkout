import type { Pool } from 'pg';

/**
 * Starts `count` requests at once and waits for all of them.
 *
 * The pool opens all its connections first. On a cold pool the first request can commit before the
 * others have even connected, and then a race condition would go unnoticed.
 */
export async function inParallel<T>(
  pool: Pool,
  count: number,
  send: (index: number) => PromiseLike<T>,
): Promise<T[]> {
  await Promise.all(Array.from({ length: pool.options.max }, () => pool.query('SELECT 1')));
  return Promise.all(Array.from({ length: count }, (_, index) => send(index)));
}
