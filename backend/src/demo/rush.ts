/**
 * Shows that the shop cannot oversell: many customers order the last units at the same moment.
 * It talks to a running API like any other client, and cancels its orders at the end.
 */
import { randomUUID } from 'node:crypto';
import type { Quote } from '../cart/quote.service.js';
import type { Order } from '../orders/order.js';
import type { Product } from '../products/product.js';

const BUYERS = 50;
const PRODUCT = 'Studio Headphones';
const apiUrl = `${process.env['API_URL'] ?? 'http://localhost:3000'}/api`;

function send(method: string, path: string, body?: object, headers = {}): Promise<Response> {
  return fetch(apiUrl + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    ...(body && { body: JSON.stringify(body) }),
  });
}

async function findProduct(): Promise<Product> {
  const response = await send('GET', `/products?search=${encodeURIComponent(PRODUCT)}`);
  const { items } = (await response.json()) as { items: Product[] };
  const [product] = items;
  if (!product) throw new Error(`"${PRODUCT}" is not in the catalog. Seed the database first.`);
  return product;
}

/** Sends one order and returns it, or the error code of the refusal. */
async function buyOne(items: object[], expectedTotalCents: number): Promise<Order | string> {
  const customer = { name: 'Rush Demo', email: 'rush@example.com', address: '1 Demo Street' };
  const body = { customer, items, expectedTotalCents };
  const response = await send('POST', '/orders', body, { 'Idempotency-Key': randomUUID() });
  if (response.ok) return (await response.json()) as Order;
  const { error } = (await response.json()) as { error: { code: string } };
  return error.code;
}

const product = await findProduct();
if (product.stock === 0 || product.stock >= BUYERS) {
  console.error(
    `The demo needs 1 to ${BUYERS - 1} units of ${product.name} in stock, but there are ` +
      `${product.stock}. Cancel an order, or start again with fresh demo data.`,
  );
  process.exit(1);
}
console.log(`${product.name}: ${product.stock} in stock.`);
console.log(`${BUYERS} customers order one each at the same moment...\n`);

const items = [{ productId: product.id, quantity: 1 }];
const quote = (await (await send('POST', '/cart/quote', { items })).json()) as Quote;
const startedAt = performance.now();
const results = await Promise.all(
  Array.from({ length: BUYERS }, () => buyOne(items, quote.totalCents)),
);
const elapsedMs = Math.round(performance.now() - startedAt);

const orders = results.filter((result) => typeof result !== 'string');
const soldOut = results.filter((result) => result === 'INSUFFICIENT_STOCK').length;
const stockAfter = (await findProduct()).stock;
console.log(`  ${orders.length} got an order`);
console.log(`  ${soldOut} were told it is sold out`);
console.log(`  ${BUYERS - orders.length - soldOut} saw any other error`);
console.log(`  ${stockAfter} left in stock, after ${elapsedMs} ms\n`);

for (const order of orders) {
  await send('PATCH', `/orders/${order.id}/status`, { status: 'CANCELLED' });
}
const stockRestored = (await findProduct()).stock;
console.log(`Cancelled those orders again: ${stockRestored} back in stock.`);

const isCorrect =
  orders.length === product.stock &&
  soldOut === BUYERS - product.stock &&
  stockAfter === 0 &&
  stockRestored === product.stock;
console.log(isCorrect ? 'Nothing was oversold.' : 'UNEXPECTED RESULT');
process.exitCode = isCorrect ? 0 : 1;
