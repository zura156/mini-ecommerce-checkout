import { TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CreateOrderRequest } from '../../core/api/contract';
import { makeLine, makeOrder, makeProduct, makeQuote } from '../../../testing/fixtures';
import { PageDriver, storeCart, storedCart } from '../../../testing/page-driver';

const QUOTE = '/api/cart/quote';
const ORDERS = '/api/orders';

const keyOf = (request: TestRequest) => request.request.headers.get('Idempotency-Key');
const bodyOf = (request: TestRequest) => request.request.body as CreateOrderRequest;

describe('Checkout page', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    sessionStorage.clear();
    storeCart({ productId: 1, quantity: 1 });
  });
  afterEach(() => vi.useRealTimers());

  async function openWithQuote(): Promise<PageDriver> {
    const page = await PageDriver.open('/checkout');
    await page.respond(page.request('POST', QUOTE), makeQuote());
    return page;
  }

  async function fillIn(page: PageDriver): Promise<void> {
    await page.type('Full name', ' Ada Lovelace ');
    await page.type('Email address', 'ada@example.com');
    await page.type('Delivery address', '12 Main St, London');
  }

  async function openFilledIn(): Promise<PageDriver> {
    const page = await openWithQuote();
    await fillIn(page);
    return page;
  }

  async function submit(page: PageDriver): Promise<TestRequest> {
    await page.click('Place order');
    return page.request('POST', ORDERS);
  }

  describe('validation', () => {
    it('explains what is missing, focuses the first problem and sends nothing', async () => {
      const page = await openWithQuote();

      await page.click('Place order');

      expect(page.text).toContain('Enter your name.');
      expect(page.text).toContain('Enter your email address.');
      expect(page.text).toContain('Enter your delivery address.');
      expect(page.field('Full name').getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(page.field('Full name'));
      expect(page.openRequests(ORDERS)).toHaveLength(0);
    });

    it.each([
      { field: 'Full name', value: '   ', message: 'Enter your name.' },
      { field: 'Full name', value: 'a'.repeat(101), message: 'Use at most 100 characters.' },
      { field: 'Email address', value: 'ada', message: 'Enter an email address like' },
      { field: 'Delivery address', value: ' 1 A ', message: 'at least 5 characters' },
      { field: 'Delivery address', value: 'a'.repeat(501), message: 'Use at most 500 characters.' },
    ])('refuses "$message" cases of $field', async ({ field, value, message }) => {
      const page = await openFilledIn();

      await page.type(field, value);
      await page.click('Place order');

      expect(page.text).toContain(message);
      expect(page.openRequests(ORDERS)).toHaveLength(0);
    });

    it('shows a problem only the server found next to its field', async () => {
      const page = await openFilledIn();

      await page.fail(await submit(page), 400, {
        code: 'VALIDATION_ERROR',
        details: { issues: [{ path: 'customer.email', message: 'Invalid email address' }] },
      });

      expect(page.root.querySelector('#email-error')?.textContent).toContain(
        'Invalid email address',
      );
      expect(document.activeElement).toBe(page.field('Email address'));
    });
  });

  it('sends the trimmed details with the total on screen, then opens the order', async () => {
    const page = await openFilledIn();

    const request = await submit(page);
    expect(request.request.body).toEqual({
      customer: { name: 'Ada Lovelace', email: 'ada@example.com', address: '12 Main St, London' },
      items: [{ productId: 1, quantity: 1 }],
      expectedTotalCents: 5400,
    });
    expect(keyOf(request)).toMatch(/^[0-9a-f-]{36}$/);
    const order = makeOrder();
    await page.respond(request, order, 201);

    await page.arriveAt(`/orders/${order.id}`);
    expect(storedCart()).toEqual([]);
  });

  it('keeps what another tab added to the cart while the order was being placed', async () => {
    const page = await openFilledIn();
    const request = await submit(page);

    storeCart({ productId: 1, quantity: 1 }, { productId: 2, quantity: 3 });
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    await page.respond(request, makeOrder(), 201);

    expect(storedCart()).toEqual([{ productId: 2, quantity: 3 }]);
  });

  it('sends one order when the button is pressed twice', async () => {
    const page = await openFilledIn();
    const form = page.root.querySelector('form')!;

    form.requestSubmit();
    form.requestSubmit();
    await page.wait();

    expect(page.openRequests(ORDERS)).toHaveLength(1);
    expect(page.button('Placing order').disabled).toBe(true);
  });

  describe('idempotency key', () => {
    it('stays the same when an order is sent again after a lost connection or a 500', async () => {
      const page = await openFilledIn();

      const first = await submit(page);
      await page.loseConnection(first);
      expect(page.text).toContain('We could not confirm your order.');

      const second = await submit(page);
      await page.fail(second, 500, { code: 'INTERNAL_ERROR' });
      const third = await submit(page);

      expect(keyOf(second)).toBe(keyOf(first));
      expect(keyOf(third)).toBe(keyOf(first));
      expect(third.request.body).toEqual(first.request.body);
    });

    it('does not price the cart again after a lost response, which could block the retry', async () => {
      const page = await openFilledIn();

      await page.loseConnection(await submit(page));
      await page.wait(1000);

      expect(page.openRequests(QUOTE)).toHaveLength(0);
      expect(page.button('Place order').disabled).toBe(false);
    });

    it('survives leaving the checkout and coming back', async () => {
      const page = await openFilledIn();
      const first = await submit(page);
      await page.loseConnection(first);

      await page.goTo('/cart');
      await page.respond(page.request('POST', QUOTE), makeQuote());
      await page.goTo('/checkout');
      await page.respond(page.request('POST', QUOTE), makeQuote());
      await fillIn(page);

      expect(keyOf(await submit(page))).toBe(keyOf(first));
    });

    it('survives a reload of the page', async () => {
      const page = await openFilledIn();
      const first = await submit(page);
      await page.loseConnection(first);

      TestBed.resetTestingModule();
      const reloadedPage = await openFilledIn();

      expect(keyOf(await submit(reloadedPage))).toBe(keyOf(first));
    });

    it('stays the same when the details are edited, as the first try may have worked', async () => {
      const page = await openFilledIn();
      const first = await submit(page);
      await page.loseConnection(first);

      await page.type('Delivery address', '1 Other Road, Paris');

      expect(keyOf(await submit(page))).toBe(keyOf(first));
    });

    it('leads to the existing order when the first try did work', async () => {
      const page = await openFilledIn();
      const first = await submit(page);
      await page.loseConnection(first);
      await page.type('Delivery address', '1 Other Road, Paris');
      const second = await submit(page);

      await page.fail(second, 409, {
        code: 'IDEMPOTENCY_KEY_REUSED',
        details: { orderId: makeOrder().id },
      });

      expect(page.text).toContain('You already have an order from your earlier try.');
      expect(page.root.querySelector(`a[href="/orders/${makeOrder().id}"]`)).not.toBeNull();

      await page.wait(250);
      await page.respond(page.request('POST', QUOTE), makeQuote());
      expect(keyOf(await submit(page))).not.toBe(keyOf(first));
    });

    it('is replaced when the stored one was tampered with', async () => {
      sessionStorage.setItem('ledge.idempotency-key', 'not a uuid');
      const page = await openFilledIn();

      expect(keyOf(await submit(page))).toMatch(/^[0-9a-f-]{36}$/);
    });

    it('changes after a successful order, so the same cart can be bought twice', async () => {
      const page = await openFilledIn();
      const first = await submit(page);
      await page.respond(first, makeOrder(), 201);

      storeCart({ productId: 1, quantity: 1 });
      window.dispatchEvent(new StorageEvent('storage', { key: null }));
      await page.goTo('/checkout');
      await page.respond(page.request('POST', QUOTE), makeQuote());
      await fillIn(page);
      const second = await submit(page);

      expect(second.request.body).toEqual(first.request.body);
      expect(keyOf(second)).not.toBe(keyOf(first));
    });
  });

  describe('conflicts', () => {
    it('explains missing stock by name, prices again and waits for the customer', async () => {
      const page = await openFilledIn();
      await page.fail(await submit(page), 409, {
        code: 'INSUFFICIENT_STOCK',
        details: { items: [{ productId: 1, requested: 1, available: 0 }] },
      });
      expect(page.text).toContain('Arc Desk Lamp is sold out.');

      await page.wait(250);
      await page.respond(
        page.request('POST', QUOTE),
        makeQuote({
          lines: [makeLine({ product: makeProduct({ stock: 0 }), issue: 'INSUFFICIENT_STOCK' })],
          canCheckout: false,
        }),
      );

      expect(page.button('Place order').disabled).toBe(true);
      expect(page.hasButton('Remove from cart')).toBe(true);
      expect(page.openRequests(ORDERS)).toHaveLength(0);
    });

    it('names a product that is no longer sold', async () => {
      const page = await openFilledIn();

      await page.fail(await submit(page), 409, {
        code: 'PRODUCT_UNAVAILABLE',
        details: { productIds: [1] },
      });

      expect(page.text).toContain('Arc Desk Lamp is no longer available.');
    });

    it('shows a changed total and only orders it after a new confirmation', async () => {
      const page = await openFilledIn();
      const refused = await submit(page);
      await page.fail(refused, 409, {
        code: 'PRICE_CHANGED',
        details: { expectedTotalCents: 5400, actualTotalCents: 6000 },
      });
      expect(page.text).toContain('the total changed from $54.00 to $60.00');
      expect(page.button('Place order').disabled).toBe(true);

      await page.wait(250);
      await page.respond(page.request('POST', QUOTE), makeQuote({ totalCents: 6000 }));
      expect(page.openRequests(ORDERS)).toHaveLength(0);

      const accepted = await submit(page);
      expect(bodyOf(accepted).expectedTotalCents).toBe(6000);
      expect(keyOf(accepted)).toBe(keyOf(refused));
    });
  });
});
