import type { z } from 'zod';
import { validationError } from './app-error.js';

/** Parses untrusted input, or throws the VALIDATION_ERROR described in the API contract. */
export function validate<Schema extends z.ZodType>(
  schema: Schema,
  input: unknown,
): z.output<Schema> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw validationError(
      result.error.issues.map(({ path, message }) => ({ path: path.join('.'), message })),
    );
  }
  return result.data;
}
