import type { Queryable } from '../db/transaction.js';
import {
  calculateLineTotal,
  calculateTotals,
  type PricingRules,
  type Totals,
} from '../pricing/pricing.js';
import type { Product } from '../products/product.js';
import { findActiveProducts } from '../products/products.repository.js';
import type { CartItem } from './cart-items.schema.js';

type QuoteIssue = 'INSUFFICIENT_STOCK' | 'PRODUCT_UNAVAILABLE';

interface QuoteLine extends CartItem {
  product: Product | null;
  lineTotalCents: number;
  issue: QuoteIssue | null;
}

export interface Quote extends Totals {
  lines: QuoteLine[];
  freeShippingThresholdCents: number;
  canCheckout: boolean;
}

/** Prices a cart with current data. Nothing is reserved: stock is only taken when ordering. */
export async function quoteCart(
  db: Queryable,
  pricing: PricingRules,
  items: readonly CartItem[],
): Promise<Quote> {
  const products = await findActiveProducts(
    db,
    items.map((item) => item.productId),
  );
  const productsById = new Map(products.map((product) => [product.id, product]));
  const lines = items.map((item) => toQuoteLine(item, productsById.get(item.productId)));

  return {
    lines,
    ...calculateTotals(lines, pricing),
    freeShippingThresholdCents: pricing.freeShippingThresholdCents,
    canCheckout: lines.length > 0 && lines.every((line) => line.issue === null),
  };
}

function toQuoteLine(item: CartItem, product: Product | undefined): QuoteLine {
  if (!product) {
    return { ...item, product: null, lineTotalCents: 0, issue: 'PRODUCT_UNAVAILABLE' };
  }
  return {
    ...item,
    product,
    lineTotalCents: calculateLineTotal(product.priceCents, item.quantity),
    issue: item.quantity > product.stock ? 'INSUFFICIENT_STOCK' : null,
  };
}
