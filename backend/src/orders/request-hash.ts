import { createHash } from 'node:crypto';
import type { CreateOrderRequest } from './orders.schema.js';

/**
 * Fingerprint of an order request, used to tell a retry from a reused idempotency key. The fields
 * are listed in a fixed order and items are sorted, so only a different meaning changes the hash.
 */
export function hashOrderRequest({
  customer,
  items,
  expectedTotalCents,
}: CreateOrderRequest): string {
  const canonical = [
    customer.name,
    customer.email,
    customer.address,
    items
      .map(({ productId, quantity }) => [productId, quantity] as const)
      .sort(([left], [right]) => left - right),
    expectedTotalCents,
  ];
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}
