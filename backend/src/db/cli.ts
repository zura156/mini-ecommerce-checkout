import { runMigrations } from './migrate.js';
import { createPool } from './pool.js';
import { seedDatabase } from './seed.js';

const databaseUrl = process.env['DATABASE_URL'];
if (!databaseUrl) {
  throw new Error('DATABASE_URL is not set. Copy .env.example to .env first.');
}

const command = process.argv[2];
switch (command) {
  case 'migrate':
    await runMigrations(databaseUrl, console.log);
    break;
  case 'seed': {
    const pool = createPool(databaseUrl);
    try {
      console.log(`Seeded ${await seedDatabase(pool)} products.`);
    } finally {
      await pool.end();
    }
    break;
  }
  default:
    throw new Error(`Unknown command "${command ?? ''}". Use "migrate" or "seed".`);
}
