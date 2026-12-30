import { expect, test } from './shop.js';

test('a customer finds products, fills a cart and places an order', async ({ shop, page }) => {
  await page.goto('/');
  await expect(page.getByText('14 products')).toBeVisible();
  await page.getByLabel('Search products').fill('mug');
  await expect(page.getByText('1 product', { exact: true })).toBeVisible();

  await shop.addToCart('Stoneware Mug');
  await shop.addToCart('Arc Desk Lamp');
  await page.getByRole('link', { name: 'Cart' }).click();
  await shop.expectTotals('$63.50', '$5.00', '$68.50');

  await shop.listItem('Stoneware Mug').getByRole('button', { name: 'Increase quantity' }).click();
  await shop.expectTotals('$78.00', '$5.00', '$83.00');

  await page.getByRole('link', { name: 'Go to checkout' }).click();
  await shop.openCheckout();
  await shop.placeOrder();

  await shop.expectOrderPage();
  await shop.expectTotals('$78.00', '$5.00', '$83.00');
  expect(await shop.query('SELECT status, total_cents::int FROM orders')).toEqual([
    { status: 'PENDING', total_cents: 8300 },
  ]);
  expect(
    await shop.query('SELECT name, quantity, unit_price_cents FROM order_items ORDER BY position'),
  ).toEqual([
    { name: 'Stoneware Mug', quantity: 2, unit_price_cents: 1450 },
    { name: 'Arc Desk Lamp', quantity: 1, unit_price_cents: 4900 },
  ]);
  expect(await shop.stockOf('Stoneware Mug')).toBe(118);
});

test('the cart survives a reload, and typed quantities and removals count', async ({
  shop,
  page,
}) => {
  await shop.addToCart('Stoneware Mug');
  await shop.addToCart('Arc Desk Lamp');
  await page.goto('/cart');
  await page.reload();

  const quantity = shop.listItem('Stoneware Mug').getByRole('textbox', { name: 'Quantity' });
  await quantity.fill('4');
  await quantity.press('Enter');
  await shop.expectTotals('$107.00', 'Free', '$107.00');

  await shop.listItem('Arc Desk Lamp').getByRole('button', { name: 'Remove' }).click();
  await shop.expectTotals('$58.00', '$5.00', '$63.00');
});

test('a cancelled order returns its units to stock', async ({ shop, page }) => {
  await shop.addToCart('Studio Headphones');
  await shop.openCheckout();
  await shop.placeOrder();
  await shop.expectOrderPage();
  expect(await shop.stockOf('Studio Headphones')).toBe(1);

  await page.getByRole('button', { name: 'Cancel order' }).click();
  await page.getByRole('button', { name: 'Yes, cancel order' }).click();

  await expect(page.getByRole('heading', { name: 'Order cancelled' })).toBeVisible();
  expect(await shop.stockOf('Studio Headphones')).toBe(2);
});

test('no page scrolls sideways on a small phone', async ({ shop, page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const expectToFit = async () =>
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );

  await shop.addToCart('Quiet Wall Clock');
  await page.goto('/');
  await expect(page.getByText('14 products')).toBeVisible();
  await expectToFit();
  await page.goto('/cart');
  await expect(page.getByRole('link', { name: 'Go to checkout' })).toBeVisible();
  await expectToFit();
  await shop.openCheckout();
  await expectToFit();
  await shop.placeOrder();
  await shop.expectOrderPage();
  await expectToFit();
});
