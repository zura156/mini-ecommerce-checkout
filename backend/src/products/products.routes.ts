import { Router } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { notFound } from '../http/app-error.js';
import { validate } from '../http/validate.js';
import { integerFromString, MAX_PG_INTEGER, trimmedText } from '../shared/schemas.js';
import { countProducts, findActiveProducts, listProducts } from './products.repository.js';

const listQuerySchema = z.object({
  search: trimmedText(0, 100).default(''),
  page: integerFromString(1, MAX_PG_INTEGER).default(1),
  pageSize: integerFromString(1, 50).default(12),
});

const productIdSchema = integerFromString(1, MAX_PG_INTEGER);

export function createProductsRouter(pool: Pool): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const filter = validate(listQuerySchema, req.query);
    const [items, totalItems] = await Promise.all([
      listProducts(pool, filter),
      countProducts(pool, filter.search),
    ]);
    res.json({ items, page: filter.page, pageSize: filter.pageSize, totalItems });
  });

  router.get('/:id', async (req, res) => {
    // The contract allows only 200 or 404 here: an id that cannot exist is simply not found.
    const id = productIdSchema.safeParse(req.params.id);
    const [product] = id.success ? await findActiveProducts(pool, [id.data]) : [];
    if (!product) throw notFound('Product not found');
    res.json(product);
  });

  return router;
}
