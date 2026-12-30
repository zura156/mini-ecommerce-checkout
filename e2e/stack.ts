import { fileURLToPath } from 'node:url';

/**
 * The tests run against their own copy of the shop: a separate Compose project with its own ports
 * and database. It is configured by .env.example, so a real .env is never read.
 */
export const WEB_PORT = 8090;
export const DATABASE_PORT = 5490;
export const databaseUrl = `postgres://shop:change-me@localhost:${DATABASE_PORT}/shop`;

export const compose = {
  command: 'docker compose --project-name shop-e2e --env-file .env.example',
  cwd: fileURLToPath(new URL('..', import.meta.url)),
  // Variables of the shell win over .env.example, so every one that matters is set here.
  env: {
    POSTGRES_USER: 'shop',
    POSTGRES_PASSWORD: 'change-me',
    POSTGRES_DB: 'shop',
    POSTGRES_PORT: String(DATABASE_PORT),
    WEB_PORT: String(WEB_PORT),
    SHIPPING_FLAT_CENTS: '500',
    FREE_SHIPPING_THRESHOLD_CENTS: '10000',
  },
};
