import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { expectError, expectValidationError } from '../helpers/api.js';
import { useTestApp } from '../helpers/app.js';
import type { ProductPage } from '../helpers/contract.js';
import { insertProduct } from '../helpers/database.js';

const { app, pool } = useTestApp();

function listProducts(query: Record<string, string | number> = {}) {
  return request(app).get('/api/products').query(query);
}

async function listedNames(query: Record<string, string | number> = {}): Promise<string[]> {
  const response = await listProducts(query).expect(200);
  return (response.body as ProductPage).items.map((product) => product.name);
}

describe('GET /api/products', () => {
  it('returns an empty page when the catalog is empty', async () => {
    const response = await listProducts().expect(200);

    expect(response.body).toEqual({ items: [], page: 1, pageSize: 12, totalItems: 0 });
  });

  it('returns every public field of a product and nothing else', async () => {
    const product = await insertProduct(pool);

    const response = await listProducts().expect(200);

    expect((response.body as ProductPage).items).toEqual([product]);
  });

  it('orders by name, then by id', async () => {
    const pen = await insertProduct(pool, { name: 'Pen' });
    const firstMug = await insertProduct(pool, { name: 'Mug' });
    const secondMug = await insertProduct(pool, { name: 'Mug' });

    const response = await listProducts().expect(200);

    expect((response.body as ProductPage).items).toEqual([firstMug, secondMug, pen]);
  });

  it('includes sold-out products', async () => {
    const soldOut = await insertProduct(pool, { stock: 0 });

    const response = await listProducts().expect(200);

    expect((response.body as ProductPage).items).toEqual([soldOut]);
  });

  it('leaves inactive products out of the list and the count', async () => {
    await insertProduct(pool, { name: 'Active' });
    await insertProduct(pool, { name: 'Retired', isActive: false });

    const response = await listProducts().expect(200);

    expect(response.body).toMatchObject({ items: [{ name: 'Active' }], totalItems: 1 });
  });

  describe('pagination', () => {
    it('returns 12 products per page by default', async () => {
      for (let i = 0; i < 13; i += 1) {
        await insertProduct(pool);
      }

      const response = await listProducts().expect(200);

      expect(response.body).toMatchObject({ page: 1, pageSize: 12, totalItems: 13 });
      expect((response.body as ProductPage).items).toHaveLength(12);
    });

    it('splits the catalog into pages and counts all of it on each', async () => {
      for (const name of ['A', 'B', 'C', 'D', 'E']) {
        await insertProduct(pool, { name });
      }

      const lastPage = await listProducts({ page: 3, pageSize: 2 }).expect(200);

      expect(lastPage.body).toMatchObject({ page: 3, pageSize: 2, totalItems: 5 });
      expect(await listedNames({ page: 1, pageSize: 2 })).toEqual(['A', 'B']);
      expect(await listedNames({ page: 2, pageSize: 2 })).toEqual(['C', 'D']);
      expect(await listedNames({ page: 3, pageSize: 2 })).toEqual(['E']);
    });

    it('returns an empty page, with the real count, past the end', async () => {
      await insertProduct(pool);

      const response = await listProducts({ page: 4 }).expect(200);

      expect(response.body).toEqual({ items: [], page: 4, pageSize: 12, totalItems: 1 });
    });

    it('accepts a page size of 50', async () => {
      await listProducts({ pageSize: 50 }).expect(200);
    });
  });

  describe('search', () => {
    it('matches the name and the description, whatever the case', async () => {
      await insertProduct(pool, { name: 'Brass Pen', description: 'Writes well.' });
      await insertProduct(pool, { name: 'Notebook', description: 'Pairs with a brass pen.' });
      await insertProduct(pool, { name: 'Mug', description: 'Holds coffee.' });

      expect(await listedNames({ search: 'BRASS' })).toEqual(['Brass Pen', 'Notebook']);
    });

    it('counts only the matches', async () => {
      await insertProduct(pool, { name: 'Pen' });
      await insertProduct(pool, { name: 'Mug' });

      const response = await listProducts({ search: 'pen' }).expect(200);

      expect(response.body).toMatchObject({ totalItems: 1 });
    });

    it.each([
      { character: '%', match: '100% Wool Throw' },
      { character: '_', match: 'USB_C Cable' },
      { character: '\\', match: 'Back\\slash Print' },
    ])('treats "$character" as an ordinary character', async ({ character, match }) => {
      await insertProduct(pool, { name: match });
      await insertProduct(pool, { name: 'Plain Mug' });

      expect(await listedNames({ search: character })).toEqual([match]);
    });

    it('returns everything for an empty search', async () => {
      await insertProduct(pool, { name: 'Mug' });

      expect(await listedNames({ search: '' })).toEqual(['Mug']);
    });
  });

  it.each([
    { parameter: 'page', value: '0' },
    { parameter: 'page', value: '-1' },
    { parameter: 'page', value: '1.5' },
    { parameter: 'page', value: 'first' },
    { parameter: 'pageSize', value: '0' },
    { parameter: 'pageSize', value: '51' },
    { parameter: 'pageSize', value: 'all' },
    { parameter: 'search', value: 'x'.repeat(101) },
  ])('rejects $parameter=$value', async ({ parameter, value }) => {
    expectValidationError(await listProducts({ [parameter]: value }), parameter);
  });

  it.each([
    { reason: 'a page number too large for the database', query: 'page=9007199254740991' },
    { reason: 'a NUL character, which PostgreSQL cannot store', query: 'search=%00' },
    { reason: 'a repeated parameter', query: 'search=pen&search=mug' },
  ])('does not fail with a server error on $reason', async ({ query }) => {
    const response = await request(app).get(`/api/products?${query}`);

    expect([200, 400]).toContain(response.status);
  });
});

describe('GET /api/products/:id', () => {
  it('returns the product', async () => {
    const product = await insertProduct(pool);

    const response = await request(app).get(`/api/products/${product.id}`).expect(200);

    expect(response.body).toEqual(product);
  });

  it('answers 404 for an unknown product', async () => {
    expectError(await request(app).get('/api/products/999'), 404, 'NOT_FOUND');
  });

  it('answers 404 for an inactive product', async () => {
    const retired = await insertProduct(pool, { isActive: false });

    expectError(await request(app).get(`/api/products/${retired.id}`), 404, 'NOT_FOUND');
  });

  // The contract gives this endpoint two outcomes only, unlike an order with a malformed UUID.
  it.each(['abc', '0', '-1', '1.5', '99999999999'])(
    'answers 404 for "%s", which no product can have as its id',
    async (id) => {
      expectError(await request(app).get(`/api/products/${id}`), 404, 'NOT_FOUND');
    },
  );
});
