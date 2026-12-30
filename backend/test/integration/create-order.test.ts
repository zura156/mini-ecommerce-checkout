import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  ada,
  expectError,
  expectValidationError,
  line,
  orderRequest,
  placeOrder,
  postOrder,
  unknownUuid,
} from '../helpers/api.js';
import { SHIPPING, useTestApp } from '../helpers/app.js';
import type { Order } from '../helpers/contract.js';
import { countOrders, insertProduct, stockOf } from '../helpers/database.js';

const { app, pool } = useTestApp();

describe('POST /api/orders', () => {
  it('returns the new order, priced by the server, and says where to find it', async () => {
    const mug = await insertProduct(pool, { name: 'Mug', priceCents: 1450 });
    const pen = await insertProduct(pool, { name: 'Pen', priceCents: 333 });

    // Higher id first, to see that items stay in the order they were requested.
    const body = orderRequest([line(pen, 3), line(mug, 1)], 2449 + SHIPPING);
    const response = await postOrder(app, body).expect(201);

    const order = response.body as Order;
    expect(order).toEqual({
      id: expect.stringMatching(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/) as string,
      status: 'PENDING',
      customer: ada,
      items: [
        {
          productId: pen.id,
          sku: pen.sku,
          name: 'Pen',
          unitPriceCents: 333,
          quantity: 3,
          lineTotalCents: 999,
        },
        {
          productId: mug.id,
          sku: mug.sku,
          name: 'Mug',
          unitPriceCents: 1450,
          quantity: 1,
          lineTotalCents: 1450,
        },
      ],
      subtotalCents: 2449,
      shippingCents: SHIPPING,
      totalCents: 2449 + SHIPPING,
      createdAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/) as string,
      updatedAt: order.createdAt,
    });
    expect(response.headers['location']).toBe(`/api/orders/${order.id}`);
  });

  it('persists the order and its items', async () => {
    const mug = await insertProduct(pool, { name: 'Mug', priceCents: 1450 });
    const pen = await insertProduct(pool, { name: 'Pen', priceCents: 333 });

    const { id } = await placeOrder(app, orderRequest([line(pen, 3), line(mug, 1)], 3149));

    const orders = await pool.query('SELECT * FROM orders');
    expect(orders.rows).toEqual([
      expect.objectContaining({
        id,
        status: 'PENDING',
        customer_name: ada.name,
        customer_email: ada.email,
        customer_address: ada.address,
        subtotal_cents: 2449,
        shipping_cents: SHIPPING,
        total_cents: 3149,
      }),
    ]);
    const items = await pool.query(
      `SELECT order_id, product_id, sku, name, unit_price_cents, quantity, line_total_cents
       FROM order_items ORDER BY position`,
    );
    expect(items.rows).toEqual([
      {
        order_id: id,
        product_id: pen.id,
        sku: pen.sku,
        name: 'Pen',
        unit_price_cents: 333,
        quantity: 3,
        line_total_cents: 999,
      },
      {
        order_id: id,
        product_id: mug.id,
        sku: mug.sku,
        name: 'Mug',
        unit_price_cents: 1450,
        quantity: 1,
        line_total_cents: 1450,
      },
    ]);
  });

  it('takes the ordered units out of stock and leaves other products alone', async () => {
    const ordered = await insertProduct(pool, { stock: 10 });
    const lastUnits = await insertProduct(pool, { stock: 2 });
    const other = await insertProduct(pool, { stock: 10 });

    await placeOrder(app, orderRequest([line(ordered, 3), line(lastUnits, 2)], 5000));

    expect(await stockOf(pool, ordered)).toBe(7);
    expect(await stockOf(pool, lastUnits)).toBe(0);
    expect(await stockOf(pool, other)).toBe(10);
  });

  it('keeps the name, sku and price of the day of purchase', async () => {
    const product = await insertProduct(pool);
    const order = await placeOrder(app, orderRequest([line(product)], 1000 + SHIPPING));

    await pool.query(`UPDATE products SET name = 'New', sku = 'NEW', price_cents = 9999`);

    const response = await request(app).get(`/api/orders/${order.id}`).expect(200);
    expect(response.body).toEqual(order);
  });

  it('handles totals that do not fit in 32 bits', async () => {
    const product = await insertProduct(pool, { priceCents: 2_000_000_000, stock: 99 });

    const order = await placeOrder(app, orderRequest([line(product, 99)], 198_000_000_000));

    expect(order).toMatchObject({ subtotalCents: 198_000_000_000, totalCents: 198_000_000_000 });
  });

  it('trims the customer fields', async () => {
    const product = await insertProduct(pool);
    const padded = {
      name: `  ${ada.name} `,
      email: ` ${ada.email}  `,
      address: ` ${ada.address}\n`,
    };

    const order = await placeOrder(app, orderRequest([line(product)], 1000 + SHIPPING, padded));

    expect(order.customer).toEqual(ada);
  });

  it('accepts customer fields of the maximum length', async () => {
    const product = await insertProduct(pool);
    const customer = { ...ada, name: 'n'.repeat(100), address: 'a'.repeat(500) };

    const order = await placeOrder(app, orderRequest([line(product)], 1000 + SHIPPING, customer));

    expect(order.customer).toEqual(customer);
  });

  describe('refuses an order it cannot fulfil as shown', () => {
    it('names unknown and inactive products', async () => {
      const retired = await insertProduct(pool, { isActive: false });
      const available = await insertProduct(pool);
      const items = [line(retired), line(available), { productId: 999, quantity: 1 }];

      const response = await postOrder(app, orderRequest(items, 1000 + SHIPPING));

      expectError(response, 409, 'PRODUCT_UNAVAILABLE', { productIds: [retired.id, 999] });
    });

    it('lists the products that are short, with the units left', async () => {
      const low = await insertProduct(pool, { stock: 2 });
      const plenty = await insertProduct(pool, { stock: 10 });
      const soldOut = await insertProduct(pool, { stock: 0 });

      const items = [line(low, 5), line(plenty, 5), line(soldOut, 1)];
      const response = await postOrder(app, orderRequest(items, 11_000));

      expectError(response, 409, 'INSUFFICIENT_STOCK', {
        items: [
          { productId: low.id, requested: 5, available: 2 },
          { productId: soldOut.id, requested: 1, available: 0 },
        ],
      });
    });

    it.each([
      { situation: 'has gone up', expectedTotalCents: 1600 },
      { situation: 'has gone down', expectedTotalCents: 1800 },
    ])('reports both totals when the price $situation', async ({ expectedTotalCents }) => {
      const product = await insertProduct(pool, { priceCents: 1000 });

      const response = await postOrder(app, orderRequest([line(product)], expectedTotalCents));

      expectError(response, 409, 'PRICE_CHANGED', {
        expectedTotalCents,
        actualTotalCents: 1000 + SHIPPING,
      });
    });

    it('reports an unavailable product before a stock or price problem', async () => {
      const soldOut = await insertProduct(pool, { stock: 0 });
      const items = [line(soldOut), { productId: 999, quantity: 1 }];

      const response = await postOrder(app, orderRequest(items, 1));

      expectError(response, 409, 'PRODUCT_UNAVAILABLE', { productIds: [999] });
    });

    it('reports a stock problem before a price problem', async () => {
      const soldOut = await insertProduct(pool, { stock: 0 });

      const response = await postOrder(app, orderRequest([line(soldOut)], 1));

      expectError(response, 409, 'INSUFFICIENT_STOCK', {
        items: [{ productId: soldOut.id, requested: 1, available: 0 }],
      });
    });

    it.each([
      { code: 'PRODUCT_UNAVAILABLE', problem: { productId: 999, quantity: 1 }, total: 1700 },
      { code: 'INSUFFICIENT_STOCK', problem: { productId: 2, quantity: 6 }, total: 7000 },
      { code: 'PRICE_CHANGED', problem: { productId: 2, quantity: 1 }, total: 1 },
    ])('stores nothing and keeps all stock after $code', async ({ code, problem, total }) => {
      const good = await insertProduct(pool, { stock: 5 });
      const second = await insertProduct(pool, { stock: 5 });

      const response = await postOrder(app, orderRequest([line(good), problem], total));

      expect(response).toMatchObject({ status: 409, body: { error: { code } } });
      expect(await countOrders(pool)).toBe(0);
      expect(await stockOf(pool, good)).toBe(5);
      expect(await stockOf(pool, second)).toBe(5);
    });
  });

  describe('validation', () => {
    const item = { productId: 1, quantity: 1 };
    const valid = orderRequest([item], 1000 + SHIPPING);

    it.each([
      { reason: 'a missing name', customer: { name: undefined }, path: 'customer.name' },
      { reason: 'a blank name', customer: { name: '   ' }, path: 'customer.name' },
      { reason: 'a long name', customer: { name: 'n'.repeat(101) }, path: 'customer.name' },
      { reason: 'a malformed email', customer: { email: 'ada@' }, path: 'customer.email' },
      {
        reason: 'a long email',
        customer: { email: `ada@${'example.'.repeat(32)}com` },
        path: 'customer.email',
      },
      {
        reason: 'an address that is too short once trimmed',
        customer: { address: ' 12 M ' },
        path: 'customer.address',
      },
      {
        reason: 'a long address',
        customer: { address: 'a'.repeat(501) },
        path: 'customer.address',
      },
    ])('rejects $reason', async ({ customer, path }) => {
      const body = { ...valid, customer: { ...ada, ...customer } };

      expectValidationError(await postOrder(app, body), path);
    });

    it.each([
      { reason: 'no items', items: [], path: 'items' },
      {
        reason: 'more than 50 items',
        items: Array.from({ length: 51 }, (_, i) => ({ productId: i + 1, quantity: 1 })),
        path: 'items',
      },
      { reason: 'the same product twice', items: [item, item] },
      {
        reason: 'a quantity of 0',
        items: [{ productId: 1, quantity: 0 }],
        path: 'items.0.quantity',
      },
      {
        reason: 'a product id larger than the database can hold',
        items: [{ productId: 99_999_999_999, quantity: 1 }],
        path: 'items.0.productId',
      },
    ])('rejects $reason', async ({ items, path }) => {
      expectValidationError(await postOrder(app, { ...valid, items }), path);
    });

    it.each([undefined, null, -1, 17.5, '1700'])(
      'rejects %s as the expected total',
      async (expectedTotalCents) => {
        const response = await postOrder(app, { ...valid, expectedTotalCents });

        expectValidationError(response, 'expectedTotalCents');
      },
    );

    it.each([
      { place: 'an item', body: { ...valid, items: [{ ...item, unitPriceCents: 1 }] } },
      { place: 'the order', body: { ...valid, totalCents: 1 } },
      { place: 'the customer', body: { ...valid, customer: { ...ada, isAdmin: true } } },
    ])('rejects an unknown property on $place', async ({ body }) => {
      const product = await insertProduct(pool);

      expectValidationError(await postOrder(app, body));
      expect(await stockOf(pool, product)).toBe(10);
    });

    it('rejects a NUL character, which PostgreSQL cannot store', async () => {
      await insertProduct(pool);
      const body = { ...valid, customer: { ...ada, name: 'Ada\u0000' } };

      expectValidationError(await postOrder(app, body), 'customer.name');
    });

    it('rejects a missing idempotency key', async () => {
      expectValidationError(await request(app).post('/api/orders').send(valid));
    });

    it('rejects an idempotency key that is not a UUID', async () => {
      const response = await request(app)
        .post('/api/orders')
        .set('Idempotency-Key', 'not-a-uuid')
        .send(valid);

      expectValidationError(response);
    });

    it('rejects a missing body', async () => {
      const response = await request(app).post('/api/orders').set('Idempotency-Key', unknownUuid);

      expectValidationError(response);
    });

    it('rejects malformed JSON', async () => {
      const response = await request(app)
        .post('/api/orders')
        .set('Idempotency-Key', unknownUuid)
        .set('Content-Type', 'application/json')
        .send('{"items": [');

      expectValidationError(response);
    });
  });
});

describe('GET /api/orders/:id', () => {
  it('returns the order exactly as it was created', async () => {
    const product = await insertProduct(pool);
    const order = await placeOrder(app, orderRequest([line(product)], 1000 + SHIPPING));

    const response = await request(app).get(`/api/orders/${order.id}`).expect(200);

    expect(response.body).toEqual(order);
  });

  it('answers 404 for an unknown order', async () => {
    expectError(await request(app).get(`/api/orders/${unknownUuid}`), 404, 'NOT_FOUND');
  });

  it('rejects a malformed id', async () => {
    expectValidationError(await request(app).get('/api/orders/42'));
  });
});

describe('GET /api/orders', () => {
  it('does not exist, because listing orders would expose customer data', async () => {
    expectError(await request(app).get('/api/orders'), 404, 'NOT_FOUND');
  });
});
