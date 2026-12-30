import { describe, expect, it } from 'vitest';
import {
  countByStatus,
  expectError,
  line,
  orderRequest,
  patchStatus,
  placeOrder,
  postOrder,
} from '../helpers/api.js';
import { SHIPPING, useTestApp } from '../helpers/app.js';
import type { Order, Product } from '../helpers/contract.js';
import { countOrders, forceStatus, insertProduct, stockOf } from '../helpers/database.js';
import { inParallel } from '../helpers/parallel.js';

const { app, pool } = useTestApp();

/** Units of a product held by orders that were not cancelled. */
async function unitsSold(product: Product): Promise<number> {
  const result = await pool.query<{ units: number }>(
    `SELECT coalesce(sum(i.quantity), 0)::int AS units
     FROM order_items i JOIN orders o ON o.id = i.order_id
     WHERE i.product_id = $1 AND o.status <> 'CANCELLED'`,
    [product.id],
  );
  return result.rows[0]!.units;
}

describe('parallel purchases', () => {
  it('sells 5 units to exactly 5 of 20 buyers', async () => {
    const product = await insertProduct(pool, { stock: 5 });
    const body = orderRequest([line(product)], 1000 + SHIPPING);

    const responses = await inParallel(pool, 20, () => postOrder(app, body));

    expect(countByStatus(responses)).toEqual({ 201: 5, 409: 15 });
    for (const refused of responses.filter((response) => response.status === 409)) {
      expectError(refused, 409, 'INSUFFICIENT_STOCK', {
        items: [{ productId: product.id, requested: 1, available: 0 }],
      });
    }
    expect(await countOrders(pool)).toBe(5);
    expect(await stockOf(pool, product)).toBe(0);
  });

  it('leaves the remainder in stock when it is too small for any buyer', async () => {
    const product = await insertProduct(pool, { stock: 5 });
    const body = orderRequest([line(product, 2)], 2000 + SHIPPING);

    const responses = await inParallel(pool, 10, () => postOrder(app, body));

    expect(countByStatus(responses)).toEqual({ 201: 2, 409: 8 });
    expect(await stockOf(pool, product)).toBe(1);
  });

  it('completes carts that list the same products in opposite order', async () => {
    const products: Product[] = [];
    for (let i = 0; i < 10; i += 1) {
      products.push(await insertProduct(pool, { stock: 20 }));
    }
    const items = products.map((product) => line(product));
    const forwards = orderRequest(items, 10_000);
    const backwards = orderRequest(items.toReversed(), 10_000);

    // Without a common lock order, two such carts wait for each other and one dies in a deadlock.
    const responses = await inParallel(pool, 20, (i) =>
      postOrder(app, i % 2 ? forwards : backwards),
    );

    expect(countByStatus(responses)).toEqual({ 201: 20 });
    for (const product of products) {
      expect(await stockOf(pool, product)).toBe(0);
    }
  });
});

describe('parallel status changes', () => {
  it('returns the units to stock once when an order is cancelled several times', async () => {
    const product = await insertProduct(pool, { stock: 10 });
    const { id } = await placeOrder(app, orderRequest([line(product, 3)], 3000 + SHIPPING));

    const responses = await inParallel(pool, 5, () => patchStatus(app, id, 'CANCELLED'));

    expect(countByStatus(responses)).toEqual({ 200: 1, 409: 4 });
    expect(await stockOf(pool, product)).toBe(10);
  });

  it('lets either the shipment or the cancellation win, never both', async () => {
    const product = await insertProduct(pool, { stock: 10 });
    const { id } = await placeOrder(app, orderRequest([line(product, 3)], 3000 + SHIPPING));
    await forceStatus(pool, id, 'CONFIRMED');

    const responses = await inParallel(pool, 2, (i) =>
      patchStatus(app, id, i === 0 ? 'SHIPPED' : 'CANCELLED'),
    );

    expect(countByStatus(responses)).toEqual({ 200: 1, 409: 1 });
    const winner = responses.find((response) => response.status === 200)!.body as Order;
    expect(await stockOf(pool, product)).toBe(winner.status === 'CANCELLED' ? 10 : 7);
  });

  it('completes cancellations of orders that list the same products in opposite order', async () => {
    const products: Product[] = [];
    for (let i = 0; i < 10; i += 1) {
      products.push(await insertProduct(pool, { stock: 20 }));
    }
    const items = products.map((product) => line(product));
    const orders = await inParallel(pool, 20, (i) =>
      placeOrder(app, orderRequest(i % 2 ? items : items.toReversed(), 10_000)),
    );

    const responses = await inParallel(pool, 20, (i) =>
      patchStatus(app, orders[i]!.id, 'CANCELLED'),
    );

    expect(countByStatus(responses)).toEqual({ 200: 20 });
    for (const product of products) {
      expect(await stockOf(pool, product)).toBe(20);
    }
  });

  it('accounts for every unit when cancellations and purchases overlap', async () => {
    const product = await insertProduct(pool, { stock: 10 });
    const body = orderRequest([line(product)], 1000 + SHIPPING);
    const orders = await inParallel(pool, 10, () => placeOrder(app, body));

    const responses = await inParallel(pool, 15, (i) =>
      i < 5 ? patchStatus(app, orders[i]!.id, 'CANCELLED') : postOrder(app, body),
    );

    expect(countByStatus(responses.slice(0, 5))).toEqual({ 200: 5 });
    // How many purchases find a returned unit depends on timing, but none may fail otherwise.
    for (const { status } of responses.slice(5)) {
      expect([201, 409]).toContain(status);
    }
    expect((await stockOf(pool, product)) + (await unitsSold(product))).toBe(10);
  });
});
