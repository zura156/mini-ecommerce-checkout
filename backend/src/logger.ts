import { pino, type Logger } from 'pino';

export type { Logger };

/** Fields of node-postgres errors that help debugging and never contain row values. */
interface LoggableError extends Error {
  code?: unknown;
  constraint?: unknown;
}

// An allowlist, because PostgreSQL errors also carry a `detail` field that quotes the failing row,
// and for the orders table that means the customer's name, email and address.
function serializeError(error: LoggableError) {
  return {
    type: error.name,
    message: error.message,
    code: error.code,
    constraint: error.constraint,
    stack: error.stack,
  };
}

export function createLogger(level: string): Logger {
  return pino({ level, serializers: { err: serializeError } });
}
