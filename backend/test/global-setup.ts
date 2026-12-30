import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import pg from 'pg';
import type { TestProject } from 'vitest/node';
import { runMigrations } from '../src/db/migrate.js';

declare module 'vitest' {
  interface ProvidedContext {
    testDatabaseUrl: string;
  }
}

const rootEnvFile = fileURLToPath(new URL('../../.env', import.meta.url));

/** Prepares an empty, migrated test database and tells the test files where it is. */
export default async function setup(project: TestProject): Promise<void> {
  const url = readTestDatabaseUrl();
  const databaseName = requireTestDatabaseName(url);
  await createDatabaseIfMissing(url, databaseName);
  await runMigrations(url);
  project.provide('testDatabaseUrl', url);
}

// The file is parsed rather than loaded into process.env: it also holds DATABASE_URL, which may
// point at a real database and must stay out of reach of the tests.
function readTestDatabaseUrl(): string {
  const fromFile = () =>
    existsSync(rootEnvFile)
      ? parseEnv(readFileSync(rootEnvFile, 'utf8'))['TEST_DATABASE_URL']
      : undefined;
  const url = process.env['TEST_DATABASE_URL'] || fromFile();
  if (!url) {
    throw new Error(
      'TEST_DATABASE_URL is not set. Copy .env.example to .env, or set it in the environment. ' +
        'DATABASE_URL is never used instead, because the tests delete all data.',
    );
  }
  return url;
}

// Errors below never include the connection string, because it contains a password.
function requireTestDatabaseName(url: string): string {
  if (!URL.canParse(url)) {
    throw new Error('TEST_DATABASE_URL is not a valid postgres:// URL.');
  }
  const name = decodeURIComponent(new URL(url).pathname.slice(1));
  if (!name.endsWith('_test')) {
    throw new Error(
      `Refusing to run: the tests delete all data, and the name of the database in ` +
        `TEST_DATABASE_URL ("${name}") does not end in "_test".`,
    );
  }
  return name;
}

async function createDatabaseIfMissing(url: string, databaseName: string): Promise<void> {
  const maintenanceUrl = new URL(url);
  maintenanceUrl.pathname = '/postgres';
  const client = new pg.Client({
    connectionString: maintenanceUrl.href,
    connectionTimeoutMillis: 5_000,
  });
  try {
    await client.connect();
  } catch (error) {
    const reason = (error as { code?: string }).code ?? 'no response';
    throw new Error(
      `Cannot connect to the PostgreSQL server in TEST_DATABASE_URL (${reason}). ` +
        'To start the local one, run: docker compose up -d db',
      { cause: error },
    );
  }
  try {
    const existing = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [
      databaseName,
    ]);
    if (existing.rowCount === 0) {
      await client.query(`CREATE DATABASE ${client.escapeIdentifier(databaseName)}`);
    }
  } finally {
    await client.end();
  }
}
