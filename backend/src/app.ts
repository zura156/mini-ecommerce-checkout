import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Pool } from 'pg';
import { createCartRouter } from './cart/cart.routes.js';
import { errorHandler, unknownRouteHandler } from './http/error-handler.js';
import { createHealthHandler } from './http/health.js';
import { requestLogger } from './http/request-logger.js';
import type { Logger } from './logger.js';
import { createOrdersRouter } from './orders/orders.routes.js';
import type { PricingRules } from './pricing/pricing.js';
import { createProductsRouter } from './products/products.routes.js';

export interface AppDependencies {
  pool: Pool;
  pricing: PricingRules;
  logger: Logger;
}

export function createApp({ pool, pricing, logger }: AppDependencies): Express {
  const app = express();

  app.use(requestLogger(logger));
  app.use(helmet());
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', createHealthHandler(pool));
  app.use('/api/products', createProductsRouter(pool));
  app.use('/api/cart', createCartRouter(pool, pricing));
  app.use('/api/orders', createOrdersRouter(pool, pricing));

  app.use(unknownRouteHandler);
  app.use(errorHandler);
  return app;
}
