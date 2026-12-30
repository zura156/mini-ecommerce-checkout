import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ada, countByStatus, expectError, line, orderRequest, postOrder } from '../helpers/api.js';
import { SHIPPING, useTestApp } from '../helpers/app.js';
import type { Order, OrderRequest } from '../helpers/contract.js';
import { countOrders, insertProduct, restock, stockOf } from '../helpers/database.js';
import { inParallel } from '../helpers/parallel.js';

const { app, pool } = useTestApp();

const ONE_UNIT_TOTAL = 1000 + SHIPPING;
const TWO_UNITS_TOTAL = 2000 + SHIPPING;

describe('Idempotency-Key', () => {
  it('answers a repeated request with the original order', async () => {
    const product = await insertProduct(pool);
    const key = randomUUID();
    const body = orderRequest([line(product)], ONE_UNIT_TOTAL);

    const first = await postOrder(app, body, key).expect(201);
    const retry = await postOrder(app, body, key).expect(200);

    expect(retry.body).toEqual(first.body);
    expect(await countOrders(pool)).toBe(1);
    expect(await stockOf(pool, product)).toBe(9);
  });

  it('still returns the order when the same purchase would no longer be possible', async () => {
    const product = await insertProduct(pool, { stock: 1 });
    const key = randomUUID();
    const body = orderRequest([line(product)], ONE_UNIT_TOTAL);
    const first = await postOrder(app, body, key).expect(201);

    // Sold out by the order itself, and since then also repriced and retired.
    await pool.query('UPDATE products SET price_cents = 9999, is_active = false');

    const retry = await postOrder(app, body, key).expect(200);
    expect(retry.body).toEqual(first.body);
  });

  it('creates two orders for the same payload under different keys', async () => {
    const product = await insertProduct(pool);
    const body = orderRequest([line(product)], ONE_UNIT_TOTAL);

    await postOrder(app, body, randomUUID()).expect(201);
    await postOrder(app, body, randomUUID()).expect(201);

    expect(await countOrders(pool)).toBe(2);
    expect(await stockOf(pool, product)).toBe(8);
  });

  it.each<{ change: string; apply: (body: OrderRequest) => OrderRequest }>([
    {
      change: 'other items',
      apply: ({ items: [item] }) =>
        orderRequest([{ productId: item!.productId, quantity: 2 }], TWO_UNITS_TOTAL),
    },
    {
      change: 'another customer',
      apply: (body) => ({ ...body, customer: { ...ada, email: 'eve@example.com' } }),
    },
  ])('refuses a used key with $change', async ({ apply }) => {
    const product = await insertProduct(pool);
    const key = randomUUID();
    const body = orderRequest([line(product)], ONE_UNIT_TOTAL);
    const original = await postOrder(app, body, key).expect(201);

    const response = await postOrder(app, apply(body), key);

    expectError(response, 409, 'IDEMPOTENCY_KEY_REUSED', {
      orderId: (original.body as Order).id,
    });
    expect(await countOrders(pool)).toBe(1);
    expect(await stockOf(pool, product)).toBe(9);
  });

  it.each([
    { situation: 'with plenty of stock', stock: 50 },
    { situation: 'for the last unit', stock: 1 },
  ])('creates one order from simultaneous repeats $situation', async ({ stock }) => {
    const product = await insertProduct(pool, { stock });
    const key = randomUUID();
    const body = orderRequest([line(product)], ONE_UNIT_TOTAL);

    const responses = await inParallel(pool, 20, () => postOrder(app, body, key));

    expect(countByStatus(responses)).toEqual({ 201: 1, 200: 19 });
    expect(new Set(responses.map((response) => (response.body as Order).id)).size).toBe(1);
    expect(await countOrders(pool)).toBe(1);
    expect(await stockOf(pool, product)).toBe(stock - 1);
  });

  it('accepts only one of two simultaneous payloads under the same key', async () => {
    const product = await insertProduct(pool, { stock: 10 });
    const key = randomUUID();

    const bodies = [
      orderRequest([line(product, 1)], ONE_UNIT_TOTAL),
      orderRequest([line(product, 2)], TWO_UNITS_TOTAL),
    ];

    const responses = await inParallel(pool, 2, (i) => postOrder(app, bodies[i]!, key));

    expect(countByStatus(responses)).toEqual({ 201: 1, 409: 1 });
    const refused = responses.find((response) => response.status === 409)!;
    const accepted = responses.find((response) => response.status === 201)!.body as Order;
    expectError(refused, 409, 'IDEMPOTENCY_KEY_REUSED', { orderId: accepted.id });
    expect(await countOrders(pool)).toBe(1);
  });

  it('lets a refused order be repeated under the same key', async () => {
    const product = await insertProduct(pool, { stock: 0 });
    const key = randomUUID();
    const body = orderRequest([line(product)], ONE_UNIT_TOTAL);
    await postOrder(app, body, key).expect(409);

    await restock(pool, product, 1);

    await postOrder(app, body, key).expect(201);
  });

  it('lets a refused order be corrected under the same key', async () => {
    const product = await insertProduct(pool);
    const key = randomUUID();
    await postOrder(app, orderRequest([line(product)], 1), key).expect(409);

    await postOrder(app, orderRequest([line(product)], ONE_UNIT_TOTAL), key).expect(201);
  });
});
