import type { Queryable } from '../db/transaction.js';
import type { Product } from './product.js';

export interface ProductFilter {
  search: string;
  page: number;
  pageSize: number;
}

export interface LockedProduct extends Product {
  isActive: boolean;
}

export interface StockChange {
  productId: number;
  /** Positive to add units, negative to take them. */
  delta: number;
}

const PRODUCT_COLUMNS = `
  id, sku, name, description, image_url AS "imageUrl", price_cents AS "priceCents", stock`;

const MATCHES_SEARCH = 'is_active AND (name ILIKE $1 OR description ILIKE $1)';

export async function listProducts(db: Queryable, filter: ProductFilter): Promise<Product[]> {
  const { rows } = await db.query<Product>(
    `SELECT ${PRODUCT_COLUMNS} FROM products
     WHERE ${MATCHES_SEARCH}
     ORDER BY name, id
     LIMIT $2 OFFSET $3`,
    [toLikePattern(filter.search), filter.pageSize, (filter.page - 1) * filter.pageSize],
  );
  return rows;
}

export async function countProducts(db: Queryable, search: string): Promise<number> {
  const { rows } = await db.query<{ count: number }>(
    `SELECT count(*) FROM products WHERE ${MATCHES_SEARCH}`,
    [toLikePattern(search)],
  );
  return rows[0]?.count ?? 0;
}

export async function findActiveProducts(
  db: Queryable,
  ids: readonly number[],
): Promise<Product[]> {
  const { rows } = await db.query<Product>(
    `SELECT ${PRODUCT_COLUMNS} FROM products WHERE id = ANY($1) AND is_active`,
    [ids],
  );
  return rows;
}

/**
 * Locks the products until the transaction ends. Every transaction that changes stock goes through
 * here and therefore locks in id order, so two carts sharing products can never deadlock.
 */
export async function lockProducts(
  tx: Queryable,
  ids: readonly number[],
): Promise<LockedProduct[]> {
  const { rows } = await tx.query<LockedProduct>(
    `SELECT ${PRODUCT_COLUMNS}, is_active AS "isActive" FROM products
     WHERE id = ANY($1)
     ORDER BY id
     FOR UPDATE`,
    [ids],
  );
  return rows;
}

/** Call `lockProducts` first: this UPDATE alone would lock rows in no particular order. */
export async function changeStock(tx: Queryable, changes: readonly StockChange[]): Promise<void> {
  await tx.query(
    `UPDATE products
     SET stock = products.stock + change.delta, updated_at = now()
     FROM unnest($1::int[], $2::int[]) AS change (product_id, delta)
     WHERE products.id = change.product_id`,
    [changes.map((change) => change.productId), changes.map((change) => change.delta)],
  );
}

function toLikePattern(search: string): string {
  const escaped = search.replace(/[\\%_]/g, '\\$&');
  return `%${escaped}%`;
}
