import { afterEach, describe, expect, it } from 'vitest';
import { withTransaction } from '../../src/db/transaction.js';
import {
  expectError,
  line,
  orderRequest,
  patchStatus,
  placeOrder,
  postOrder,
} from '../helpers/api.js';
import { SHIPPING, useTestApp } from '../helpers/app.js';
import { countOrders, insertProduct, stockOf } from '../helpers/database.js';

const { app, pool } = useTestApp();

type Write = 'INSERT ON order_items' | 'UPDATE ON products' | 'UPDATE ON orders';

/** Makes one kind of write fail, like a crash halfway through a transaction would. */
async function breakWrite(write: Write): Promise<void> {
  await pool.query(`
    CREATE FUNCTION fail_write() RETURNS trigger LANGUAGE plpgsql
      AS $$ BEGIN RAISE EXCEPTION 'write broken by a test'; END $$;
    CREATE TRIGGER broken_write BEFORE ${write} EXECUTE FUNCTION fail_write();
  `);
}

describe('a failure halfway through', () => {
  // Dropping the function also drops the trigger that uses it.
  afterEach(() => pool.query('DROP FUNCTION IF EXISTS fail_write CASCADE'));

  it('undoes earlier writes when the application itself throws', async () => {
    const product = await insertProduct(pool, { stock: 5 });

    const work = withTransaction(pool, async (tx) => {
      await tx.query('UPDATE products SET stock = 0');
      throw new Error('thrown by a test');
    });

    await expect(work).rejects.toThrow('thrown by a test');
    expect(await stockOf(pool, product)).toBe(5);
  });

  it.each<Write>(['INSERT ON order_items', 'UPDATE ON products'])(
    'leaves no trace of a new order when %s fails',
    async (write) => {
      const product = await insertProduct(pool, { stock: 5 });
      await breakWrite(write);

      const response = await postOrder(app, orderRequest([line(product, 2)], 2000 + SHIPPING));

      expectError(response, 500, 'INTERNAL_ERROR');
      expect(await countOrders(pool)).toBe(0);
      expect(await stockOf(pool, product)).toBe(5);
    },
  );

  it.each<Write>(['UPDATE ON products', 'UPDATE ON orders'])(
    'leaves a cancelled order and its stock as they were when %s fails',
    async (write) => {
      const product = await insertProduct(pool, { stock: 5 });
      const { id } = await placeOrder(app, orderRequest([line(product, 2)], 2000 + SHIPPING));
      await breakWrite(write);

      expectError(await patchStatus(app, id, 'CANCELLED'), 500, 'INTERNAL_ERROR');

      const { rows } = await pool.query('SELECT status FROM orders');
      expect(rows).toEqual([{ status: 'PENDING' }]);
      expect(await stockOf(pool, product)).toBe(3);
    },
  );
});
