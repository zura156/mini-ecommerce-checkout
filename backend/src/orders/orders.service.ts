import type { Pool } from 'pg';
import type { CartItem } from '../cart/cart-items.schema.js';
import { withTransaction, type Queryable } from '../db/transaction.js';
import { AppError, notFound } from '../http/app-error.js';
import { calculateLineTotal, calculateTotals, type PricingRules } from '../pricing/pricing.js';
import type { Product } from '../products/product.js';
import { changeStock, lockProducts, type LockedProduct } from '../products/products.repository.js';
import type { Order, OrderItem } from './order.js';
import { canTransition, type OrderStatus } from './order-status.js';
import {
  findOrder,
  findRequestByIdempotencyKey,
  insertOrder,
  lockIdempotencyKey,
  lockOrder,
  updateOrderStatus,
} from './orders.repository.js';
import type { CreateOrderRequest } from './orders.schema.js';
import { hashOrderRequest } from './request-hash.js';

interface PurchaseLine {
  product: Product;
  quantity: number;
}

/**
 * Creates the order, its items and the stock change in one transaction, or changes nothing.
 *
 * The default READ COMMITTED isolation is enough. Every decision here is based on rows that stay
 * locked until commit, and a statement that waited for a lock sees what the previous holder
 * committed. A stricter level would only add serialization failures that need a retry loop.
 */
export function createOrder(
  pool: Pool,
  pricing: PricingRules,
  idempotencyKey: string,
  request: CreateOrderRequest,
): Promise<{ order: Order; created: boolean }> {
  const requestHash = hashOrderRequest(request);

  return withTransaction(pool, async (tx) => {
    // Before anything else: a concurrent retry must wait here and then find the finished order,
    // even if that order has just taken the last unit.
    await lockIdempotencyKey(tx, idempotencyKey);
    const previousOrder = await findPreviousOrder(tx, idempotencyKey, requestHash);
    if (previousOrder) return { order: previousOrder, created: false };

    const products = await lockProducts(tx, productIdsOf(request.items));
    const lines = matchProducts(request.items, products);
    assertInStock(lines);
    const items = lines.map(toOrderItem);
    const totals = calculateTotals(items, pricing);
    assertExpectedTotal(request.expectedTotalCents, totals.totalCents);

    const { customer } = request;
    const order = await insertOrder(tx, { customer, items, totals, idempotencyKey, requestHash });
    await changeStock(
      tx,
      items.map(({ productId, quantity }) => ({ productId, delta: -quantity })),
    );
    return { order, created: true };
  });
}

export async function getOrder(db: Queryable, id: string): Promise<Order> {
  const order = await findOrder(db, id);
  if (!order) throw orderNotFound();
  return order;
}

export function changeOrderStatus(pool: Pool, id: string, status: OrderStatus): Promise<Order> {
  return withTransaction(pool, async (tx) => {
    const order = await lockOrder(tx, id);
    if (!order) throw orderNotFound();
    if (!canTransition(order.status, status)) {
      throw new AppError(
        'INVALID_STATUS_TRANSITION',
        `An order cannot go from ${order.status} to ${status}`,
        { from: order.status, to: status },
      );
    }
    if (status === 'CANCELLED') await returnToStock(tx, order.items);
    return updateOrderStatus(tx, order, status);
  });
}

async function findPreviousOrder(
  tx: Queryable,
  idempotencyKey: string,
  requestHash: string,
): Promise<Order | undefined> {
  const previous = await findRequestByIdempotencyKey(tx, idempotencyKey);
  if (!previous) return undefined;
  if (previous.requestHash !== requestHash) {
    throw new AppError(
      'IDEMPOTENCY_KEY_REUSED',
      'This Idempotency-Key was already used for a different order',
      // Only the client that chose this random key can get here, so it may learn which order it made.
      { orderId: previous.orderId },
    );
  }
  return getOrder(tx, previous.orderId);
}

function matchProducts(
  items: readonly CartItem[],
  products: readonly LockedProduct[],
): PurchaseLine[] {
  const activeProducts = new Map(
    products.filter((product) => product.isActive).map((product) => [product.id, product]),
  );
  const lines: PurchaseLine[] = [];
  const unavailableIds: number[] = [];
  for (const { productId, quantity } of items) {
    const product = activeProducts.get(productId);
    if (product) lines.push({ product, quantity });
    else unavailableIds.push(productId);
  }
  if (unavailableIds.length > 0) {
    throw new AppError('PRODUCT_UNAVAILABLE', 'Some products are no longer available', {
      productIds: unavailableIds,
    });
  }
  return lines;
}

function assertInStock(lines: readonly PurchaseLine[]): void {
  const shortages = lines
    .filter(({ product, quantity }) => quantity > product.stock)
    .map(({ product, quantity }) => ({
      productId: product.id,
      requested: quantity,
      available: product.stock,
    }));
  if (shortages.length > 0) {
    throw new AppError('INSUFFICIENT_STOCK', 'Some products do not have enough stock', {
      items: shortages,
    });
  }
}

function assertExpectedTotal(expectedTotalCents: number, actualTotalCents: number): void {
  if (expectedTotalCents !== actualTotalCents) {
    throw new AppError('PRICE_CHANGED', 'The total has changed since the cart was priced', {
      expectedTotalCents,
      actualTotalCents,
    });
  }
}

function toOrderItem({ product, quantity }: PurchaseLine): OrderItem {
  return {
    productId: product.id,
    sku: product.sku,
    name: product.name,
    unitPriceCents: product.priceCents,
    quantity,
    lineTotalCents: calculateLineTotal(product.priceCents, quantity),
  };
}

async function returnToStock(tx: Queryable, items: readonly OrderItem[]): Promise<void> {
  await lockProducts(tx, productIdsOf(items));
  await changeStock(
    tx,
    items.map(({ productId, quantity }) => ({ productId, delta: quantity })),
  );
}

function productIdsOf(items: readonly { productId: number }[]): number[] {
  return items.map((item) => item.productId);
}

function orderNotFound(): AppError {
  return notFound('Order not found');
}
