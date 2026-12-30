import { Router } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { validate } from '../http/validate.js';
import type { PricingRules } from '../pricing/pricing.js';
import { cartItemsSchema } from './cart-items.schema.js';
import { quoteCart } from './quote.service.js';

const quoteBodySchema = z.strictObject({ items: cartItemsSchema(0) });

export function createCartRouter(pool: Pool, pricing: PricingRules): Router {
  const router = Router();

  router.post('/quote', async (req, res) => {
    const { items } = validate(quoteBodySchema, req.body);
    res.json(await quoteCart(pool, pricing, items));
  });

  return router;
}
