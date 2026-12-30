import { Router } from 'express';
import type { Pool } from 'pg';
import { validate } from '../http/validate.js';
import type { PricingRules } from '../pricing/pricing.js';
import {
  changeStatusBodySchema,
  createOrderBodySchema,
  createOrderHeadersSchema,
  orderParamsSchema,
} from './orders.schema.js';
import { changeOrderStatus, createOrder, getOrder } from './orders.service.js';

export function createOrdersRouter(pool: Pool, pricing: PricingRules): Router {
  const router = Router();

  router.post('/', async (req, res) => {
    const headers = validate(createOrderHeadersSchema, {
      'Idempotency-Key': req.get('Idempotency-Key'),
    });
    const body = validate(createOrderBodySchema, req.body);
    const { order, created } = await createOrder(pool, pricing, headers['Idempotency-Key'], body);
    if (created) res.status(201).location(`/api/orders/${order.id}`);
    res.json(order);
  });

  router.get('/:id', async (req, res) => {
    const { id } = validate(orderParamsSchema, req.params);
    res.json(await getOrder(pool, id));
  });

  router.patch('/:id/status', async (req, res) => {
    const { id } = validate(orderParamsSchema, req.params);
    const { status } = validate(changeStatusBodySchema, req.body);
    res.json(await changeOrderStatus(pool, id, status));
  });

  return router;
}
