import { HttpErrorResponse } from '@angular/common/http';
import { OrderStatus } from './contract';

/** Everything that can go wrong with a request, with the details each code carries. */
export type ApiFailure =
  | { code: 'VALIDATION_ERROR'; details: { issues: { path: string; message: string }[] } }
  | {
      code: 'INSUFFICIENT_STOCK';
      details: { items: { productId: number; requested: number; available: number }[] };
    }
  | { code: 'PRODUCT_UNAVAILABLE'; details: { productIds: number[] } }
  | { code: 'PRICE_CHANGED'; details: { expectedTotalCents: number; actualTotalCents: number } }
  | { code: 'INVALID_STATUS_TRANSITION'; details: { from: OrderStatus; to: OrderStatus } }
  | { code: 'NOT_FOUND' }
  | { code: 'IDEMPOTENCY_KEY_REUSED'; details: { orderId: string } }
  | { code: 'INTERNAL_ERROR' }
  /** No answer from the API itself: offline, timed out, or a proxy error page. */
  | { code: 'UNREACHABLE' };

export class ApiError extends Error {
  override readonly name = 'ApiError';

  constructor(readonly failure: ApiFailure) {
    super(failure.code);
  }
}

const CONTRACT_CODES: ReadonlySet<string> = new Set<ApiFailure['code']>([
  'VALIDATION_ERROR',
  'INSUFFICIENT_STOCK',
  'PRODUCT_UNAVAILABLE',
  'PRICE_CHANGED',
  'INVALID_STATUS_TRANSITION',
  'NOT_FOUND',
  'IDEMPOTENCY_KEY_REUSED',
  'INTERNAL_ERROR',
]);

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }
  const body: unknown = error instanceof HttpErrorResponse ? error.error : null;
  return new ApiError(isContractError(body) ? body.error : { code: 'UNREACHABLE' });
}

function isContractError(body: unknown): body is { error: ApiFailure } {
  if (typeof body !== 'object' || body === null || !('error' in body)) {
    return false;
  }
  const { error } = body;
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string' &&
    CONTRACT_CODES.has(error.code)
  );
}
