import { describe, expect, it } from 'vitest';
import { seedDatabase } from '../../src/db/seed.js';
import { useTestApp } from '../helpers/app.js';

const { pool } = useTestApp();

describe('seeding the demo catalog', () => {
  it('can be repeated without touching the price and stock of a running shop', async () => {
    const count = await seedDatabase(pool);
    await pool.query(
      `UPDATE products SET price_cents = 1, stock = 0, image_url = '/old.svg' WHERE sku = 'MUG-001'`,
    );

    await seedDatabase(pool);

    const { rows } = await pool.query('SELECT count(*)::int AS count FROM products');
    expect(rows).toEqual([{ count }]);
    const mug = await pool.query(
      `SELECT price_cents, stock, image_url FROM products WHERE sku = 'MUG-001'`,
    );
    expect(mug.rows).toEqual([
      { price_cents: 1, stock: 0, image_url: '/images/products/mug.webp' },
    ]);
  });
});
