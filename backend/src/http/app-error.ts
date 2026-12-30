const statusByCode = {
  VALIDATION_ERROR: 400,
  NOT_FOUND: 404,
  INSUFFICIENT_STOCK: 409,
  PRODUCT_UNAVAILABLE: 409,
  PRICE_CHANGED: 409,
  INVALID_STATUS_TRANSITION: 409,
  IDEMPOTENCY_KEY_REUSED: 409,
  INTERNAL_ERROR: 500,
} as const;

export type ErrorCode = keyof typeof statusByCode;

/** An expected failure whose message and details are safe to show to the client. */
export class AppError extends Error {
  override readonly name = 'AppError';
  readonly status: number;

  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details?: Record<string, unknown>,
    status: number = statusByCode[code],
  ) {
    super(message);
    this.status = status;
  }
}

export interface ValidationIssue {
  path: string;
  message: string;
}

export function validationError(issues: ValidationIssue[], status?: number): AppError {
  return new AppError('VALIDATION_ERROR', 'The request is not valid', { issues }, status);
}

export function notFound(message: string): AppError {
  return new AppError('NOT_FOUND', message);
}
