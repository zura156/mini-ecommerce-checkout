import type { Queryable } from '../db/transaction.js';
import type { Totals } from '../pricing/pricing.js';
import type { Customer, Order, OrderItem } from './order.js';
import type { OrderStatus } from './order-status.js';

export interface NewOrder {
  customer: Customer;
  items: readonly OrderItem[];
  totals: Totals;
  idempotencyKey: string;
  requestHash: string;
}

interface OrderRow extends Totals {
  id: string;
  status: OrderStatus;
  customerName: string;
  customerEmail: string;
  customerAddress: string;
  createdAt: Date;
  updatedAt: Date;
}

const ORDER_COLUMNS = `
  id, status,
  customer_name AS "customerName",
  customer_email AS "customerEmail",
  customer_address AS "customerAddress",
  subtotal_cents AS "subtotalCents",
  shipping_cents AS "shippingCents",
  total_cents AS "totalCents",
  created_at AS "createdAt",
  updated_at AS "updatedAt"`;

/** Makes concurrent requests with the same idempotency key run one after the other. */
export async function lockIdempotencyKey(tx: Queryable, idempotencyKey: string): Promise<void> {
  // The uuid cast gives upper and lower case spellings of a key the same lock.
  await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1::uuid::text, 0))', [
    idempotencyKey,
  ]);
}

export async function findRequestByIdempotencyKey(
  tx: Queryable,
  idempotencyKey: string,
): Promise<{ orderId: string; requestHash: string } | undefined> {
  const { rows } = await tx.query<{ orderId: string; requestHash: string }>(
    `SELECT id AS "orderId", request_hash AS "requestHash"
     FROM orders WHERE idempotency_key = $1`,
    [idempotencyKey],
  );
  return rows[0];
}

export function findOrder(db: Queryable, id: string): Promise<Order | undefined> {
  return selectOrder(db, `SELECT ${ORDER_COLUMNS} FROM orders WHERE id = $1`, id);
}

/** Like `findOrder`, but nobody else can change the order until the transaction ends. */
export function lockOrder(tx: Queryable, id: string): Promise<Order | undefined> {
  return selectOrder(tx, `SELECT ${ORDER_COLUMNS} FROM orders WHERE id = $1 FOR UPDATE`, id);
}

export async function insertOrder(tx: Queryable, order: NewOrder): Promise<Order> {
  const { customer, items, totals } = order;
  const { rows } = await tx.query<OrderRow>(
    `INSERT INTO orders (customer_name, customer_email, customer_address,
                         subtotal_cents, shipping_cents, total_cents,
                         idempotency_key, request_hash)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING ${ORDER_COLUMNS}`,
    [
      customer.name,
      customer.email,
      customer.address,
      totals.subtotalCents,
      totals.shippingCents,
      totals.totalCents,
      order.idempotencyKey,
      order.requestHash,
    ],
  );
  const [row] = rows;
  if (!row) throw new Error('INSERT INTO orders returned no row');
  await insertOrderItems(tx, row.id, items);
  return toOrder(row, items);
}

export async function updateOrderStatus(
  tx: Queryable,
  order: Order,
  status: OrderStatus,
): Promise<Order> {
  const { rows } = await tx.query<OrderRow>(
    `UPDATE orders SET status = $2, updated_at = now() WHERE id = $1 RETURNING ${ORDER_COLUMNS}`,
    [order.id, status],
  );
  const [row] = rows;
  if (!row) throw new Error(`Order ${order.id} disappeared while it was locked`);
  return toOrder(row, order.items);
}

async function selectOrder(db: Queryable, sql: string, id: string): Promise<Order | undefined> {
  const { rows } = await db.query<OrderRow>(sql, [id]);
  const [row] = rows;
  return row && toOrder(row, await findOrderItems(db, row.id));
}

async function findOrderItems(db: Queryable, orderId: string): Promise<OrderItem[]> {
  const { rows } = await db.query<OrderItem>(
    `SELECT product_id AS "productId", sku, name, unit_price_cents AS "unitPriceCents",
            quantity, line_total_cents AS "lineTotalCents"
     FROM order_items WHERE order_id = $1 ORDER BY position`,
    [orderId],
  );
  return rows;
}

async function insertOrderItems(
  tx: Queryable,
  orderId: string,
  items: readonly OrderItem[],
): Promise<void> {
  await tx.query(
    `INSERT INTO order_items (order_id, product_id, sku, name, unit_price_cents, quantity,
                              line_total_cents, position)
     SELECT $1, item.*
     FROM unnest($2::int[], $3::text[], $4::text[], $5::int[], $6::int[], $7::bigint[])
          WITH ORDINALITY AS item`,
    [
      orderId,
      items.map((item) => item.productId),
      items.map((item) => item.sku),
      items.map((item) => item.name),
      items.map((item) => item.unitPriceCents),
      items.map((item) => item.quantity),
      items.map((item) => item.lineTotalCents),
    ],
  );
}

function toOrder(row: OrderRow, items: readonly OrderItem[]): Order {
  return {
    id: row.id,
    status: row.status,
    customer: {
      name: row.customerName,
      email: row.customerEmail,
      address: row.customerAddress,
    },
    items: [...items],
    subtotalCents: row.subtotalCents,
    shippingCents: row.shippingCents,
    totalCents: row.totalCents,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
