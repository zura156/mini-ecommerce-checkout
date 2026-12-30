import { CartItemInput, MAX_CART_LINES, MAX_PRODUCT_ID, MAX_QUANTITY } from '../api/contract';

export const CART_STORAGE_KEY = 'ledge.cart';

export function loadCart(): CartItemInput[] {
  try {
    return parseCart(localStorage.getItem(CART_STORAGE_KEY));
  } catch {
    // Storage can be blocked by the browser. The cart then lives as long as the page.
    return [];
  }
}

export function saveCart(items: readonly CartItemInput[]): void {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Same as above: blocked or full storage must not break shopping.
  }
}

/** Stored data can be edited by anyone, so only entries the API would accept are kept. */
function parseCart(json: string | null): CartItemInput[] {
  const stored: unknown = JSON.parse(json ?? '[]');
  if (!Array.isArray(stored)) {
    return [];
  }
  const byProduct = new Map<number, CartItemInput>();
  for (const entry of stored as unknown[]) {
    if (isCartItem(entry) && !byProduct.has(entry.productId)) {
      byProduct.set(entry.productId, { productId: entry.productId, quantity: entry.quantity });
    }
  }
  return [...byProduct.values()].slice(0, MAX_CART_LINES);
}

function isCartItem(entry: unknown): entry is CartItemInput {
  return (
    typeof entry === 'object' &&
    entry !== null &&
    'productId' in entry &&
    'quantity' in entry &&
    isIntegerBetween(entry.productId, 1, MAX_PRODUCT_ID) &&
    isIntegerBetween(entry.quantity, 1, MAX_QUANTITY)
  );
}

function isIntegerBetween(value: unknown, min: number, max: number): value is number {
  return Number.isSafeInteger(value) && (value as number) >= min && (value as number) <= max;
}
