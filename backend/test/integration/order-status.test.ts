import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  expectError,
  expectValidationError,
  line,
  orderRequest,
  patchStatus,
  placeOrder,
  unknownUuid,
} from '../helpers/api.js';
import { SHIPPING, useTestApp } from '../helpers/app.js';
import { type Order, orderStatuses, type OrderStatus, type Product } from '../helpers/contract.js';
import { forceStatus, insertProduct, stockOf } from '../helpers/database.js';

const { app, pool } = useTestApp();

const allowedTransitions: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['SHIPPED', 'CANCELLED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

const everyTransition = orderStatuses.flatMap((from) => orderStatuses.map((to) => ({ from, to })));
const isAllowed = ({ from, to }: { from: OrderStatus; to: OrderStatus }) =>
  allowedTransitions[from].includes(to);

/** An order for 3 of 10 units, in the given status. */
async function givenOrder(status: OrderStatus): Promise<{ order: Order; product: Product }> {
  const product = await insertProduct(pool, { stock: 10 });
  const order = await placeOrder(app, orderRequest([line(product, 3)], 3000 + SHIPPING));
  await forceStatus(pool, order.id, status);
  return { order, product };
}

async function readOrder(id: string): Promise<Order> {
  const response = await request(app).get(`/api/orders/${id}`).expect(200);
  return response.body as Order;
}

describe('PATCH /api/orders/:id/status', () => {
  it.each(everyTransition.filter(isAllowed))('allows $from -> $to', async ({ from, to }) => {
    const { order } = await givenOrder(from);

    const response = await patchStatus(app, order.id, to).expect(200);

    expect(response.body).toEqual({
      ...order,
      status: to,
      updatedAt: expect.any(String) as string,
    });
    expect(await readOrder(order.id)).toEqual(response.body);
  });

  it.each(everyTransition.filter((transition) => !isAllowed(transition)))(
    'refuses $from -> $to and changes nothing',
    async ({ from, to }) => {
      const { order, product } = await givenOrder(from);

      const response = await patchStatus(app, order.id, to);

      expectError(response, 409, 'INVALID_STATUS_TRANSITION', { from, to });
      expect(await readOrder(order.id)).toMatchObject({ status: from });
      expect(await stockOf(pool, product)).toBe(7);
    },
  );

  it('updates the modification date and keeps the creation date', async () => {
    const { order } = await givenOrder('PENDING');
    const lastYear = '2025-01-01T00:00:00.000Z';
    await pool.query('UPDATE orders SET created_at = $1, updated_at = $1', [lastYear]);

    await patchStatus(app, order.id, 'CONFIRMED').expect(200);

    const { createdAt, updatedAt } = await readOrder(order.id);
    expect(createdAt).toBe(lastYear);
    expect(Date.parse(updatedAt)).toBeGreaterThan(Date.parse(lastYear));
  });

  describe('stock', () => {
    it.each(['PENDING', 'CONFIRMED'] as const)(
      'gets the units back when a %s order is cancelled',
      async (status) => {
        const { order, product } = await givenOrder(status);

        await patchStatus(app, order.id, 'CANCELLED').expect(200);

        expect(await stockOf(pool, product)).toBe(10);
      },
    );

    it('gets back the units of every item, even of a product no longer on sale', async () => {
      const first = await insertProduct(pool, { stock: 5 });
      const second = await insertProduct(pool, { stock: 5 });
      const items = [line(first, 1), line(second, 4)];
      const order = await placeOrder(app, orderRequest(items, 5000));
      await pool.query('UPDATE products SET is_active = false WHERE id = $1', [second.id]);

      await patchStatus(app, order.id, 'CANCELLED').expect(200);

      expect(await stockOf(pool, first)).toBe(5);
      expect(await stockOf(pool, second)).toBe(5);
    });

    it('stays as it is while an order moves on to delivery', async () => {
      const { order, product } = await givenOrder('PENDING');

      for (const status of ['CONFIRMED', 'SHIPPED', 'DELIVERED'] as const) {
        await patchStatus(app, order.id, status).expect(200);
      }

      expect(await stockOf(pool, product)).toBe(7);
    });
  });

  it('answers 404 for an unknown order', async () => {
    expectError(await patchStatus(app, unknownUuid, 'CONFIRMED'), 404, 'NOT_FOUND');
  });

  it('rejects a malformed order id', async () => {
    expectValidationError(await patchStatus(app, '42', 'CONFIRMED'));
  });

  it.each([
    { reason: 'an unknown status', body: { status: 'LOST' }, path: 'status' },
    { reason: 'a missing status', body: {}, path: 'status' },
    { reason: 'an unknown property', body: { status: 'CONFIRMED', totalCents: 1 } },
  ])('rejects $reason', async ({ body, path }) => {
    const { order } = await givenOrder('PENDING');

    const response = await request(app).patch(`/api/orders/${order.id}/status`).send(body);

    expectValidationError(response, path);
  });
});
