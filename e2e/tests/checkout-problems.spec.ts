import { expect, test } from './shop.js';

test('a price change stops the order until the customer has seen the new total', async ({
  shop,
  page,
}) => {
  await shop.addToCart('Stoneware Mug');
  await shop.openCheckout();
  await shop.expectTotals('$14.50', '$5.00', '$19.50');
  await shop.query(`UPDATE products SET price_cents = 1990 WHERE name = 'Stoneware Mug'`);

  await shop.placeOrder();

  await expect(page.getByRole('alert')).toContainText('the total changed from $19.50 to $24.90');
  await shop.expectTotals('$19.90', '$5.00', '$24.90');
  expect(await shop.orderCount()).toBe(0);

  await shop.placeOrder();
  await shop.expectOrderPage();
});

test('stock that is gone at checkout is fixed with one click', async ({ shop, page }) => {
  await shop.addToCart('Studio Headphones');
  await shop.addToCart('Studio Headphones');
  await shop.openCheckout();
  await shop.expectTotals('$258.00', 'Free', '$258.00');
  await shop.query(`UPDATE products SET stock = 1 WHERE name = 'Studio Headphones'`);

  await shop.placeOrder();
  await expect(page.getByText('You want 2, but only 1 can be ordered.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Place order' })).toBeDisabled();
  expect(await shop.orderCount()).toBe(0);

  await page.getByRole('button', { name: 'Reduce to 1' }).click();
  await shop.expectTotals('$129.00', 'Free', '$129.00');
  await shop.placeOrder();
  await shop.expectOrderPage();
  expect(await shop.stockOf('Studio Headphones')).toBe(0);
});

test.describe('when the answer to a successful order gets lost', () => {
  test.beforeEach(async ({ shop, page }) => {
    await shop.addToCart('Stoneware Mug');
    await shop.openCheckout();
    await shop.expectTotals('$14.50', '$5.00', '$19.50');
    await shop.loseNextOrderResponse();
    await shop.placeOrder();
    await expect(page.getByRole('alert')).toContainText('We could not confirm your order.');
    expect(await shop.orderCount()).toBe(1);
  });

  test('trying again leads to the same order', async ({ shop }) => {
    await shop.placeOrder();

    await shop.expectOrderPage();
    expect(await shop.orderCount()).toBe(1);
  });

  test('trying again after a reload leads to the same order', async ({ shop }) => {
    await shop.openCheckout();
    await shop.placeOrder();

    await shop.expectOrderPage();
    expect(await shop.orderCount()).toBe(1);
  });

  test('trying again with another address shows the order that exists', async ({ shop, page }) => {
    await page.getByLabel('Delivery address').fill('99 New Road, Paris');
    await shop.placeOrder();

    await expect(page.getByRole('alert')).toContainText('You already have an order');
    await page.getByRole('link', { name: 'View that order' }).click();
    await shop.expectOrderPage();
    await expect(page.getByText('12 Main St, London')).toBeVisible();
    expect(await shop.orderCount()).toBe(1);
  });
});
