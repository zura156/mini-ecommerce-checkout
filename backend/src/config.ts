import { z } from 'zod';
import type { PricingRules } from './pricing/pricing.js';
import { integerFromString, MAX_PG_INTEGER } from './shared/schemas.js';

export interface Config {
  databaseUrl: string;
  port: number;
  logLevel: string;
  pricing: PricingRules;
}

const envSchema = z.object({
  DATABASE_URL: z.url({
    protocol: /^postgres(ql)?$/,
    error: 'Must be a postgres:// URL, with special characters in the password URL-encoded',
  }),
  PORT: integerFromString(1, 65_535).default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  SHIPPING_FLAT_CENTS: integerFromString(0, MAX_PG_INTEGER).default(500),
  FREE_SHIPPING_THRESHOLD_CENTS: integerFromString(0, MAX_PG_INTEGER).default(10_000),
});

/** Reads the configuration once at startup, so a mistake stops the process before it serves. */
export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    // Names and reasons only: a value could be a password.
    const problems = result.error.issues.map(
      ({ path, message }) => `  ${path.join('.')}: ${message}`,
    );
    throw new Error(`Invalid environment variables:\n${problems.join('\n')}`);
  }
  const vars = result.data;
  return {
    databaseUrl: vars.DATABASE_URL,
    port: vars.PORT,
    logLevel: vars.LOG_LEVEL,
    pricing: {
      shippingFlatCents: vars.SHIPPING_FLAT_CENTS,
      freeShippingThresholdCents: vars.FREE_SHIPPING_THRESHOLD_CENTS,
    },
  };
}
