import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createPool } from './db/pool.js';
import { createLogger } from './logger.js';

// Below the 10 seconds Docker waits before it kills a container.
const SHUTDOWN_GRACE_MS = 8_000;

const config = loadConfig(process.env);
const logger = createLogger(config.logLevel);

const pool = createPool(config.databaseUrl);
// Without a listener, losing an idle connection (a database restart, for example) would end the
// process. The pool replaces the connection by itself.
pool.on('error', (error) => logger.error({ err: error }, 'Idle database connection lost'));

const app = createApp({ pool, pricing: config.pricing, logger });
const server = app.listen(config.port, (error) => {
  if (error) throw error;
  logger.info({ port: config.port }, 'Server is listening');
});

function shutDown(signal: NodeJS.Signals): void {
  logger.info({ signal }, 'Shutting down');
  // Requests in progress still need the pool, so it closes only after the last response.
  server.close(() => void pool.end());
  setTimeout(() => server.closeAllConnections(), SHUTDOWN_GRACE_MS).unref();
}

process.once('SIGTERM', shutDown);
process.once('SIGINT', shutDown);
