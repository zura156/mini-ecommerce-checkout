import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { expectValidationError, line } from '../helpers/api.js';
import { FREE_SHIPPING_FROM, SHIPPING, useTestApp } from '../helpers/app.js';
import type { CartItemInput, Quote } from '../helpers/contract.js';
import { insertProduct, stockOf } from '../helpers/database.js';

const { app, pool } = useTestApp();

function postQuote(body: object) {
  return request(app).post('/api/cart/quote').send(body);
}

async function quote(...items: CartItemInput[]): Promise<Quote> {
  const response = await postQuote({ items }).expect(200);
  return response.body as Quote;
}

describe('POST /api/cart/quote', () => {
  it('prices an empty cart at zero, without shipping', async () => {
    expect(await quote()).toEqual({
      lines: [],
      subtotalCents: 0,
      shippingCents: 0,
      totalCents: 0,
      freeShippingThresholdCents: FREE_SHIPPING_FROM,
      canCheckout: false,
    });
  });

  it('prices every line and adds them up', async () => {
    const mug = await insertProduct(pool, { priceCents: 1450 });
    const pen = await insertProduct(pool, { priceCents: 333 });

    expect(await quote(line(mug, 2), line(pen, 3))).toEqual({
      lines: [
        { productId: mug.id, quantity: 2, product: mug, lineTotalCents: 2900, issue: null },
        { productId: pen.id, quantity: 3, product: pen, lineTotalCents: 999, issue: null },
      ],
      subtotalCents: 3899,
      shippingCents: SHIPPING,
      totalCents: 3899 + SHIPPING,
      freeShippingThresholdCents: FREE_SHIPPING_FROM,
      canCheckout: true,
    });
  });

  it.each([
    { position: 'just below', priceCents: FREE_SHIPPING_FROM - 1, shippingCents: SHIPPING },
    { position: 'exactly at', priceCents: FREE_SHIPPING_FROM, shippingCents: 0 },
    { position: 'above', priceCents: FREE_SHIPPING_FROM + 1, shippingCents: 0 },
  ])(
    'charges $shippingCents for shipping $position the free shipping threshold',
    async ({ priceCents, shippingCents }) => {
      const product = await insertProduct(pool, { priceCents });

      expect(await quote(line(product))).toMatchObject({
        subtotalCents: priceCents,
        shippingCents,
        totalCents: priceCents + shippingCents,
      });
    },
  );

  it('keeps the lines in the order of the request', async () => {
    const first = await insertProduct(pool, { name: 'A' });
    const second = await insertProduct(pool, { name: 'B' });
    const third = await insertProduct(pool, { name: 'C' });

    const { lines } = await quote(line(third), line(first), line(second));

    expect(lines.map(({ productId }) => productId)).toEqual([third.id, first.id, second.id]);
  });

  it('allows buying exactly what is in stock', async () => {
    const product = await insertProduct(pool, { stock: 3 });

    expect(await quote(line(product, 3))).toMatchObject({
      lines: [{ issue: null }],
      canCheckout: true,
    });
  });

  it.each([
    { situation: 'a line asks for more than is in stock', stock: 2, quantity: 3 },
    { situation: 'a product is sold out', stock: 0, quantity: 1 },
  ])('blocks checkout but still prices the line when $situation', async ({ stock, quantity }) => {
    const product = await insertProduct(pool, { stock, priceCents: 1000 });

    expect(await quote(line(product, quantity))).toMatchObject({
      lines: [{ product, lineTotalCents: 1000 * quantity, issue: 'INSUFFICIENT_STOCK' }],
      canCheckout: false,
    });
  });

  it('reports unknown and inactive products per line and prices the rest', async () => {
    const retired = await insertProduct(pool, { isActive: false });
    const available = await insertProduct(pool, { priceCents: 1000 });
    const unavailable = { product: null, lineTotalCents: 0, issue: 'PRODUCT_UNAVAILABLE' };

    expect(
      await quote({ productId: 999, quantity: 1 }, line(retired, 2), line(available)),
    ).toMatchObject({
      lines: [
        { productId: 999, quantity: 1, ...unavailable },
        { productId: retired.id, quantity: 2, ...unavailable },
        { productId: available.id, quantity: 1, lineTotalCents: 1000, issue: null },
      ],
      subtotalCents: 1000,
      canCheckout: false,
    });
  });

  it('charges no shipping when no product in the cart is available', async () => {
    expect(await quote({ productId: 999, quantity: 1 })).toMatchObject({
      subtotalCents: 0,
      shippingCents: 0,
      totalCents: 0,
      canCheckout: false,
    });
  });

  it('does not reserve stock', async () => {
    const product = await insertProduct(pool, { stock: 5 });

    await quote(line(product, 5));

    expect(await stockOf(pool, product)).toBe(5);
  });

  it('accepts a cart of 50 lines', async () => {
    const items = Array.from({ length: 50 }, (_, i) => ({ productId: i + 1, quantity: 1 }));

    expect((await quote(...items)).lines).toHaveLength(50);
  });

  it.each([
    { reason: 'no items property', body: {}, path: 'items' },
    { reason: 'a quantity of 0', body: { items: [{ productId: 1, quantity: 0 }] } },
    { reason: 'a negative quantity', body: { items: [{ productId: 1, quantity: -1 }] } },
    { reason: 'a quantity of 100', body: { items: [{ productId: 1, quantity: 100 }] } },
    { reason: 'a fractional quantity', body: { items: [{ productId: 1, quantity: 1.5 }] } },
    { reason: 'a quantity sent as text', body: { items: [{ productId: 1, quantity: '1' }] } },
  ])('rejects $reason', async ({ body, path = 'items.0.quantity' }) => {
    expectValidationError(await postQuote(body), path);
  });

  it('rejects a product id that is not positive', async () => {
    const items = [{ productId: 0, quantity: 1 }];

    expectValidationError(await postQuote({ items }), 'items.0.productId');
  });

  it('rejects the same product on two lines', async () => {
    const item = { productId: 1, quantity: 1 };

    expectValidationError(await postQuote({ items: [item, item] }));
  });

  it('rejects more than 50 lines', async () => {
    const items = Array.from({ length: 51 }, (_, i) => ({ productId: i + 1, quantity: 1 }));

    expectValidationError(await postQuote({ items }), 'items');
  });

  it('rejects a price sent by the client', async () => {
    const items = [{ productId: 1, quantity: 1, priceCents: 1 }];

    expectValidationError(await postQuote({ items }));
  });
});
