import { ApiFailure } from '../../core/api/api-error';
import { makeOrder } from '../../../testing/fixtures';
import { PageDriver } from '../../../testing/page-driver';

const order = makeOrder();
const ORDER = `/api/orders/${order.id}`;
const STATUS = `${ORDER}/status`;

describe('Order page', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  async function openOrder(overrides: Parameters<typeof makeOrder>[0] = {}): Promise<PageDriver> {
    const page = await PageDriver.open(`/orders/${order.id}`);
    await page.respond(page.request('GET', ORDER), makeOrder(overrides));
    return page;
  }

  it('confirms the order with its status, items, totals and delivery details', async () => {
    const page = await openOrder();

    for (const text of ['Pending', 'Arc Desk Lamp', '1 x $49.00', '$54.00', '12 Main St, London']) {
      expect(page.text).toContain(text);
    }
  });

  it('cancels only after a confirmation', async () => {
    const page = await openOrder({ status: 'CONFIRMED' });

    await page.click('Cancel order');
    expect(page.openRequests(STATUS)).toHaveLength(0);
    await page.click('Yes, cancel order');

    const request = page.request('PATCH', STATUS);
    expect(request.request.body).toEqual({ status: 'CANCELLED' });
    await page.respond(request, makeOrder({ status: 'CANCELLED' }));
    expect(page.text).toContain('Order cancelled');
    expect(page.hasButton('Cancel order')).toBe(false);
  });

  it('can be left as it is', async () => {
    const page = await openOrder();

    await page.click('Cancel order');
    await page.click('Keep order');

    expect(page.hasButton('Cancel order')).toBe(true);
    expect(page.openRequests(STATUS)).toHaveLength(0);
  });

  it('explains when the order was shipped in the meantime and shows the new status', async () => {
    const page = await openOrder();
    await page.click('Cancel order');
    await page.click('Yes, cancel order');

    await page.fail(page.request('PATCH', STATUS), 409, {
      code: 'INVALID_STATUS_TRANSITION',
      details: { from: 'SHIPPED', to: 'CANCELLED' },
    });
    await page.respond(page.request('GET', ORDER), makeOrder({ status: 'SHIPPED' }));

    expect(page.text).toContain('it is already shipped');
    expect(page.text).toContain('Your order is on its way.');
    expect(page.hasButton('Cancel order')).toBe(false);
  });

  it.each<[string, number, ApiFailure]>([
    ['an unknown order', 404, { code: 'NOT_FOUND' }],
    ['a malformed id', 400, { code: 'VALIDATION_ERROR', details: { issues: [] } }],
  ])('says that %s cannot be found', async (_, status, failure) => {
    const page = await PageDriver.open(`/orders/${order.id}`);

    await page.fail(page.request('GET', ORDER), status, failure);

    expect(page.text).toContain('We cannot find this order');
  });

  it('offers to retry when the order cannot be loaded', async () => {
    const page = await PageDriver.open(`/orders/${order.id}`);
    await page.loseConnection(page.request('GET', ORDER));

    await page.click('Try again');
    await page.respond(page.request('GET', ORDER), order);

    expect(page.text).toContain('Thank you, your order is in');
  });
});
