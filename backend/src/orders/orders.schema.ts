import { z } from 'zod';
import { cartItemsSchema } from '../cart/cart-items.schema.js';
import { trimmedText, uuidSchema } from '../shared/schemas.js';
import { orderStatuses } from './order-status.js';

export const createOrderHeadersSchema = z.object({ 'Idempotency-Key': uuidSchema });

export const createOrderBodySchema = z.strictObject({
  customer: z.strictObject({
    name: trimmedText(1, 100),
    email: trimmedText(1, 254).pipe(z.email()),
    address: trimmedText(5, 500),
  }),
  items: cartItemsSchema(1),
  expectedTotalCents: z.int().nonnegative(),
});

export type CreateOrderRequest = z.output<typeof createOrderBodySchema>;

export const orderParamsSchema = z.object({ id: uuidSchema });

export const changeStatusBodySchema = z.strictObject({ status: z.enum(orderStatuses) });
