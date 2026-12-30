import { MAX_QUANTITY } from '../api/contract';

/** The most units of a product one order can hold, given what is in stock. */
export function maxQuantityFor(stock: number): number {
  return Math.min(MAX_QUANTITY, stock);
}

/** Never below 1: taking a product out of the cart is a separate, explicit action. */
export function clampQuantity(quantity: number, max: number): number {
  return Math.max(1, Math.min(quantity, max));
}
