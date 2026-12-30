import { z } from 'zod';

/** Largest value of a PostgreSQL `integer` column. Anything above it would fail inside the query. */
export const MAX_PG_INTEGER = 2_147_483_647;

/** An integer that arrives as text: a query parameter, a path segment or an environment variable. */
export function integerFromString(min: number, max: number) {
  return z
    .string()
    .regex(/^\d+$/, 'Must be a whole number')
    .transform(Number)
    .pipe(z.number().min(min).max(max));
}

/** Trimmed text that PostgreSQL can store: its `text` type has no NUL character. */
export function trimmedText(min: number, max: number) {
  return z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((value) => !value.includes('\0'), 'Must not contain NUL characters');
}

// Same shape check as PostgreSQL. `z.uuid()` would also reject ids whose version bits are unusual.
export const uuidSchema = z.guid('Must be a UUID');
