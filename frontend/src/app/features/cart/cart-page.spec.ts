import { makeLine, makeProduct, makeQuote } from '../../../testing/fixtures';
import { PageDriver, storeCart, storedCart } from '../../../testing/page-driver';

const QUOTE = '/api/cart/quote';

describe('Cart page', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => vi.useRealTimers());

  it('invites to browse when the cart is empty, without asking for a quote', async () => {
    const page = await PageDriver.open('/cart');

    expect(page.text).toContain('Browse products');
    expect(page.openRequests(QUOTE)).toHaveLength(0);
  });

  it('shows the amounts of the server and never calculates its own', async () => {
    storeCart({ productId: 1, quantity: 2 });
    const page = await PageDriver.open('/cart');
    const request = page.request('POST', QUOTE);
    expect(request.request.body).toEqual({ items: [{ productId: 1, quantity: 2 }] });

    // Amounts that do not add up on purpose: a client-side calculation would show other numbers.
    await page.respond(
      request,
      makeQuote({
        lines: [makeLine({ quantity: 2, lineTotalCents: 1111 })],
        subtotalCents: 2222,
        shippingCents: 333,
        totalCents: 4444,
      }),
    );

    for (const amount of ['$11.11', '$22.22', '$3.33', '$44.44']) {
      expect(page.text).toContain(amount);
    }
    expect(page.text).toContain('Add $77.78 more for free shipping.');
  });

  it('asks for one new quote after quick changes and keeps the old values in the meantime', async () => {
    storeCart({ productId: 1, quantity: 1 });
    const page = await PageDriver.open('/cart');
    await page.respond(page.request('POST', QUOTE), makeQuote());

    await page.click('Increase quantity');
    await page.wait(200);
    await page.click('Increase quantity');
    await page.wait(200);
    expect(page.openRequests(QUOTE)).toHaveLength(0);
    expect(page.field('Quantity').value).toBe('3');
    expect(page.text).toContain('$54.00');
    expect(page.button('Go to checkout').disabled).toBe(true);

    await page.wait(50);
    const request = page.request('POST', QUOTE);
    expect(request.request.body).toEqual({ items: [{ productId: 1, quantity: 3 }] });
    await page.respond(request, makeQuote({ totalCents: 14700 }));

    expect(page.text).toContain('$147.00');
    expect(page.hasButton('Go to checkout')).toBe(false);
    expect(page.root.querySelector('a[href="/checkout"]')).not.toBeNull();
  });

  it('drops a running request when the cart changes again', async () => {
    storeCart({ productId: 1, quantity: 1 });
    const page = await PageDriver.open('/cart');
    const outdated = page.request('POST', QUOTE);

    storeCart({ productId: 1, quantity: 2 });
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    await page.wait(250);

    expect(outdated.cancelled).toBe(true);
    await page.respond(page.request('POST', QUOTE), makeQuote({ totalCents: 10300 }));
    expect(page.text).toContain('$103.00');
  });

  it('offers to retry when the first quote fails', async () => {
    storeCart({ productId: 1, quantity: 1 });
    const page = await PageDriver.open('/cart');
    await page.loseConnection(page.request('POST', QUOTE));
    expect(page.text).toContain('Your cart could not be loaded');

    await page.click('Try again');
    await page.wait(250);
    await page.respond(page.request('POST', QUOTE), makeQuote());

    expect(page.text).toContain('$54.00');
  });

  it('keeps the last amounts but blocks the checkout when a later quote fails', async () => {
    storeCart({ productId: 1, quantity: 1 });
    const page = await PageDriver.open('/cart');
    await page.respond(page.request('POST', QUOTE), makeQuote());

    await page.click('Increase quantity');
    await page.wait(250);
    await page.fail(page.request('POST', QUOTE), 500, { code: 'INTERNAL_ERROR' });

    expect(page.text).toContain('$54.00');
    expect(page.text).toContain('The prices could not be updated.');
    expect(page.button('Go to checkout').disabled).toBe(true);
  });

  it('explains missing stock and reduces the quantity with one click', async () => {
    storeCart({ productId: 1, quantity: 5 });
    const page = await PageDriver.open('/cart');
    const product = makeProduct({ stock: 2 });
    await page.respond(
      page.request('POST', QUOTE),
      makeQuote({
        lines: [makeLine({ product, quantity: 5, issue: 'INSUFFICIENT_STOCK' })],
        canCheckout: false,
      }),
    );
    expect(page.text).toContain('You want 5, but only 2 can be ordered.');
    expect(page.button('Go to checkout').disabled).toBe(true);

    await page.click('Reduce to 2');

    expect(storedCart()).toEqual([{ productId: 1, quantity: 2 }]);
  });

  it('removes a product that is no longer sold with one click', async () => {
    storeCart({ productId: 1, quantity: 1 }, { productId: 7, quantity: 1 });
    const page = await PageDriver.open('/cart');
    await page.respond(
      page.request('POST', QUOTE),
      makeQuote({
        lines: [
          makeLine(),
          {
            productId: 7,
            quantity: 1,
            product: null,
            lineTotalCents: 0,
            issue: 'PRODUCT_UNAVAILABLE',
          },
        ],
        canCheckout: false,
      }),
    );
    expect(page.text).toContain('This product is no longer sold.');

    await page.click('Remove from cart');

    expect(storedCart()).toEqual([{ productId: 1, quantity: 1 }]);
    expect(document.activeElement?.textContent).toBe('Your cart');
  });
});
