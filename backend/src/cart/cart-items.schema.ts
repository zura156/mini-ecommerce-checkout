import { z } from 'zod';
import { MAX_PG_INTEGER } from '../shared/schemas.js';

const cartItemSchema = z.strictObject({
  productId: z.int().min(1).max(MAX_PG_INTEGER),
  quantity: z.int().min(1).max(99),
});

export type CartItem = z.output<typeof cartItemSchema>;

/** Shared by the quote and the order, so a cart that can be quoted can also be ordered. */
export function cartItemsSchema(minItems: number) {
  return z
    .array(cartItemSchema)
    .min(minItems)
    .max(50)
    .superRefine((items, context) => {
      const seen = new Set<number>();
      items.forEach(({ productId }, index) => {
        if (seen.has(productId)) {
          context.addIssue({
            code: 'custom',
            path: [index, 'productId'],
            message: 'Product is listed more than once',
          });
        }
        seen.add(productId);
      });
    });
}
