import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { expectError } from '../helpers/api.js';
import { useAppWithoutDatabase, useTestApp } from '../helpers/app.js';

const { app } = useTestApp();
const appWithoutDatabase = useAppWithoutDatabase();

describe('GET /api/health', () => {
  it('answers 200 when the database answers', async () => {
    const response = await request(app).get('/api/health').expect(200);

    expect(response.body).toEqual({ status: 'ok' });
  });

  it('answers 503 when the database is unreachable', async () => {
    const response = await request(appWithoutDatabase).get('/api/health').expect(503);

    expect(response.body).toEqual({ status: 'unavailable' });
  });
});

describe('every response', () => {
  it.each([
    { outcome: 'a success', path: '/api/products', status: 200 },
    { outcome: 'a validation error', path: '/api/orders/42', status: 400 },
    { outcome: 'an unknown route', path: '/api/nowhere', status: 404 },
  ])('carries an X-Request-Id after $outcome', async ({ path, status }) => {
    const response = await request(app).get(path).expect(status);

    expect(response.headers['x-request-id']).toMatch(/\S/);
  });

  it('has its own X-Request-Id', async () => {
    const first = await request(app).get('/api/health');
    const second = await request(app).get('/api/health');

    expect(first.headers['x-request-id']).not.toBe(second.headers['x-request-id']);
  });
});

describe('errors', () => {
  it('answers an unknown route with the common error shape', async () => {
    expectError(await request(app).get('/api/nowhere'), 404, 'NOT_FOUND');
  });

  it('refuses a body over 100 kB', async () => {
    const response = await request(app)
      .post('/api/cart/quote')
      .send({ items: [], padding: 'x'.repeat(101 * 1024) });

    expectError(response, 413, 'VALIDATION_ERROR', {
      issues: [{ path: '', message: 'The body is too large' }],
    });
  });

  it('hides the cause of an unexpected failure', async () => {
    const response = await request(appWithoutDatabase).get('/api/products');

    expectError(response, 500, 'INTERNAL_ERROR');
    expect(response.text).not.toMatch(/ECONNREFUSED|127\.0\.0\.1|pg|\.[jt]s/i);
    expect(response.headers['x-request-id']).toMatch(/\S/);
  });
});
