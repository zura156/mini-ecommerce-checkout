import type { Pool } from 'pg';
import type { OrderStatus, Product } from './contract.js';

let lastSkuNumber = 0;

/** Inserts a product and returns it as the API should show it. */
export async function insertProduct(
  pool: Pool,
  overrides: Partial<Omit<Product, 'id'>> & { isActive?: boolean } = {},
): Promise<Product> {
  const { isActive = true, ...fields } = overrides;
  lastSkuNumber += 1;
  const product = {
    sku: `SKU-${lastSkuNumber}`,
    name: 'Desk Lamp',
    description: 'A lamp for a desk.',
    imageUrl: '/images/products/desk-lamp.webp',
    priceCents: 1000,
    stock: 10,
    ...fields,
  };
  const result = await pool.query<{ id: number }>(
    `INSERT INTO products (sku, name, description, image_url, price_cents, stock, is_active)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [
      product.sku,
      product.name,
      product.description,
      product.imageUrl,
      product.priceCents,
      product.stock,
      isActive,
    ],
  );
  return { id: result.rows[0]!.id, ...product };
}

export async function stockOf(pool: Pool, product: Product): Promise<number> {
  const result = await pool.query<{ stock: number }>('SELECT stock FROM products WHERE id = $1', [
    product.id,
  ]);
  return result.rows[0]!.stock;
}

export async function restock(pool: Pool, product: Product, stock: number): Promise<void> {
  await pool.query('UPDATE products SET stock = $2 WHERE id = $1', [product.id, stock]);
}

export async function countOrders(pool: Pool): Promise<number> {
  const result = await pool.query<{ count: number }>('SELECT count(*)::int AS count FROM orders');
  return result.rows[0]!.count;
}

/** Puts an order straight into a status, without going through the transition rules. */
export async function forceStatus(pool: Pool, orderId: string, status: OrderStatus): Promise<void> {
  await pool.query('UPDATE orders SET status = $2 WHERE id = $1', [orderId, status]);
}
