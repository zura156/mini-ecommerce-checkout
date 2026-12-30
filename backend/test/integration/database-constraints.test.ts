import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { useTestApp } from '../helpers/app.js';
import { insertProduct } from '../helpers/database.js';

const { pool } = useTestApp();

const CHECK_VIOLATION = '23514';
const UNIQUE_VIOLATION = '23505';

function insertOrder({ total = 1700, idempotencyKey = randomUUID() } = {}) {
  return pool.query<{ id: string }>(
    `INSERT INTO orders (customer_name, customer_email, customer_address, subtotal_cents,
                         shipping_cents, total_cents, idempotency_key, request_hash)
     VALUES ('Ada', 'ada@example.com', '12 Main St', 1000, 700, $1, $2, 'hash')
     RETURNING id`,
    [total, idempotencyKey],
  );
}

// The rules that must hold even if the application has a bug or someone edits the data by hand.
describe('the database itself', () => {
  it('refuses negative stock', async () => {
    await insertProduct(pool, { stock: 1 });

    await expect(pool.query('UPDATE products SET stock = stock - 2')).rejects.toMatchObject({
      code: CHECK_VIOLATION,
    });
  });

  it('refuses an order whose total is not subtotal plus shipping', async () => {
    await expect(insertOrder({ total: 1699 })).rejects.toMatchObject({ code: CHECK_VIOLATION });
  });

  it('refuses an item whose line total is not price times quantity', async () => {
    const product = await insertProduct(pool);
    const order = await insertOrder();

    await expect(
      pool.query(
        `INSERT INTO order_items (order_id, position, product_id, sku, name, unit_price_cents,
                                  quantity, line_total_cents)
         VALUES ($1, 0, $2, 'SKU', 'Lamp', 1000, 2, 1000)`,
        [order.rows[0]!.id, product.id],
      ),
    ).rejects.toMatchObject({ code: CHECK_VIOLATION });
  });

  it('refuses a second order with the same idempotency key', async () => {
    const idempotencyKey = randomUUID();
    await insertOrder({ idempotencyKey });

    await expect(insertOrder({ idempotencyKey })).rejects.toMatchObject({ code: UNIQUE_VIOLATION });
  });
});
