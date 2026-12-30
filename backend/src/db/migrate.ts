import { fileURLToPath } from 'node:url';
import { runner } from 'node-pg-migrate';

// Same relative location from src/db (tsx) and dist/db (compiled).
const migrationsDir = fileURLToPath(new URL('../../migrations', import.meta.url));

/** Applies every pending migration. Processes that start together wait for each other. */
export async function runMigrations(
  databaseUrl: string,
  log: (message: string) => void = () => {},
): Promise<void> {
  await runner({
    databaseUrl,
    dir: migrationsDir,
    direction: 'up',
    migrationsTable: 'schema_migrations',
    checkOrder: true,
    advisoryLockMode: 'wait',
    log,
  });
}
