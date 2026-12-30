import { randomUUID } from 'node:crypto';
import type { Express } from 'express';
import request, { type Response, type Test } from 'supertest';
import { expect } from 'vitest';
import type {
  CartItemInput,
  Customer,
  ErrorBody,
  Order,
  OrderRequest,
  OrderStatus,
  Product,
  ValidationDetails,
} from './contract.js';

export const ada: Customer = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  address: '12 Main St, London',
};

export const unknownUuid = '00000000-0000-4000-8000-000000000000';

export function line(product: Product, quantity = 1): CartItemInput {
  return { productId: product.id, quantity };
}

export function orderRequest(
  items: CartItemInput[],
  expectedTotalCents: number,
  customer = ada,
): OrderRequest {
  return { customer, items, expectedTotalCents };
}

// Bodies are typed `object`, not OrderRequest, because many tests send invalid ones.
export function postOrder(app: Express, body: object, idempotencyKey = randomUUID()): Test {
  return request(app).post('/api/orders').set('Idempotency-Key', idempotencyKey).send(body);
}

/** Places an order that is expected to succeed. */
export async function placeOrder(app: Express, body: OrderRequest): Promise<Order> {
  const response = await postOrder(app, body);
  expect(response).toMatchObject({ status: 201 });
  return response.body as Order;
}

export function patchStatus(app: Express, orderId: string, status: OrderStatus): Test {
  return request(app).patch(`/api/orders/${orderId}/status`).send({ status });
}

/** Status codes and how often each occurred, for example `{ 201: 5, 409: 15 }`. */
export function countByStatus(responses: Response[]): Record<number, number> {
  const counts: Record<number, number> = {};
  for (const { status } of responses) {
    counts[status] = (counts[status] ?? 0) + 1;
  }
  return counts;
}

/** Checks the whole error body, so an undocumented or missing `details` is noticed too. */
export function expectError(
  response: Response,
  status: number,
  code: string,
  details?: object,
): void {
  expect({ status: response.status, body: response.body as unknown }).toEqual({
    status,
    body: { error: { code, message: expect.any(String) as string, ...(details && { details }) } },
  });
}

/** Checks for a 400 that lists its issues and, when given, that one of them is about `path`. */
export function expectValidationError(response: Response, path?: string): void {
  expect(response).toMatchObject({ status: 400, body: { error: { code: 'VALIDATION_ERROR' } } });
  const { issues } = (response.body as ErrorBody).error.details as ValidationDetails;
  expect(issues).not.toHaveLength(0);
  for (const issue of issues) {
    expect(issue).toEqual({
      path: expect.any(String) as string,
      message: expect.any(String) as string,
    });
  }
  if (path !== undefined) {
    expect(issues.map((issue) => issue.path)).toContain(path);
  }
}
