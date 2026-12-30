import { describe, expect, it } from 'vitest';
import type { CreateOrderRequest } from './orders.schema.js';
import { hashOrderRequest } from './request-hash.js';

const request: CreateOrderRequest = {
  customer: { name: 'Ada Lovelace', email: 'ada@example.com', address: '12 Main St, London' },
  items: [
    { productId: 2, quantity: 1 },
    { productId: 10, quantity: 3 },
  ],
  expectedTotalCents: 4498,
};

describe('hashOrderRequest', () => {
  it('ignores the order of items and properties', () => {
    const sameRequest: CreateOrderRequest = {
      expectedTotalCents: 4498,
      items: [
        { quantity: 3, productId: 10 },
        { quantity: 1, productId: 2 },
      ],
      customer: { address: '12 Main St, London', email: 'ada@example.com', name: 'Ada Lovelace' },
    };
    expect(hashOrderRequest(sameRequest)).toBe(hashOrderRequest(request));
  });

  it('does not reorder the items of the request itself', () => {
    const items = [
      { productId: 10, quantity: 3 },
      { productId: 2, quantity: 1 },
    ];
    hashOrderRequest({ ...request, items });
    expect(items.map((item) => item.productId)).toEqual([10, 2]);
  });

  it.each<[string, Partial<CreateOrderRequest>]>([
    ['customer', { customer: { ...request.customer, address: '13 Main St, London' } }],
    ['quantity', { items: [{ productId: 2, quantity: 2 }, ...request.items.slice(1)] }],
    ['product', { items: request.items.slice(1) }],
    ['expected total', { expectedTotalCents: 4499 }],
  ])('changes with the %s', (_field, change) => {
    expect(hashOrderRequest({ ...request, ...change })).not.toBe(hashOrderRequest(request));
  });

  it('keeps neighbouring fields apart', () => {
    const { customer } = request;
    const first = { ...request, customer: { ...customer, name: 'Ada L', email: 'a@example.com' } };
    const second = { ...request, customer: { ...customer, name: 'Ada', email: 'La@example.com' } };
    expect(hashOrderRequest(first)).not.toBe(hashOrderRequest(second));
  });
});
