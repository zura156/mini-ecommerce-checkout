import { test as base, expect, type Page } from '@playwright/test';
import pg from 'pg';
import { databaseUrl } from '../stack.js';

/** The shop as a customer sees it, plus direct access to its database. */
export class Shop {
  constructor(
    readonly page: Page,
    private readonly db: pg.Client,
  ) {}

  async addToCart(product: string): Promise<void> {
    await this.page.goto(`/?search=${encodeURIComponent(product)}`);
    await this.listItem(product).getByRole('button', { name: 'Add to cart' }).click();
  }

  /** A product in the catalog or a line in the cart. */
  listItem(product: string) {
    return this.page.getByRole('listitem').filter({ hasText: product });
  }

  /** Subtotal, shipping and total as shown on the cart, checkout or order page. */
  async expectTotals(subtotal: string, shipping: string, total: string): Promise<void> {
    await expect(this.page.getByRole('definition')).toHaveText([subtotal, shipping, total]);
  }

  async openCheckout(address = '12 Main St, London'): Promise<void> {
    await this.page.goto('/checkout');
    await this.page.getByLabel('Full name').fill('Ada Lovelace');
    await this.page.getByLabel('Email address').fill('ada@example.com');
    await this.page.getByLabel('Delivery address').fill(address);
  }

  async placeOrder(): Promise<void> {
    await this.page.getByRole('button', { name: 'Place order' }).click();
  }

  async expectOrderPage(): Promise<void> {
    await expect(this.page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  }

  /** The next order reaches the server and is stored, but the browser never gets the answer. */
  async loseNextOrderResponse(): Promise<void> {
    await this.page.route(
      '**/api/orders',
      async (route) => {
        await route.fetch();
        await route.abort('connectionreset');
      },
      { times: 1 },
    );
  }

  async query<Row extends object>(sql: string): Promise<Row[]> {
    return (await this.db.query<Row>(sql)).rows;
  }

  async orderCount(): Promise<number> {
    const [row] = await this.query<{ count: number }>('SELECT count(*)::int AS count FROM orders');
    return row!.count;
  }

  async stockOf(product: string): Promise<number> {
    const result = await this.db.query<{ stock: number }>(
      'SELECT stock FROM products WHERE name = $1',
      [product],
    );
    return result.rows[0]!.stock;
  }
}

export const test = base.extend<{ shop: Shop }>({
  shop: async ({ page }, use) => {
    const db = new pg.Client({ connectionString: databaseUrl });
    await db.connect();
    // Every test starts with the demo catalog as it was seeded, and without orders.
    await db.query(`
      CREATE TABLE IF NOT EXISTS seeded_products AS SELECT id, price_cents, stock FROM products;
      TRUNCATE orders CASCADE;
      UPDATE products SET price_cents = seeded.price_cents, stock = seeded.stock
      FROM seeded_products AS seeded WHERE seeded.id = products.id;
    `);
    await use(new Shop(page, db));
    await db.end();
  },
});

export { expect };
