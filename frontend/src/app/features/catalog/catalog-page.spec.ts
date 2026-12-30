import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { Product, ProductPage } from '../../core/api/contract';
import { makeProduct } from '../../../testing/fixtures';
import { PageDriver, storedCart } from '../../../testing/page-driver';

const PRODUCTS = '/api/products';

function pageOf(items: Product[], overrides: Partial<ProductPage> = {}): ProductPage {
  return { items, page: 1, pageSize: 12, totalItems: items.length, ...overrides };
}

describe('Catalog page', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => vi.useRealTimers());

  it('shows a loading state, then the products with price and availability', async () => {
    const page = await PageDriver.open('/');
    expect(page.text).toContain('Loading products');

    await page.respond(
      page.request('GET', PRODUCTS),
      pageOf([
        makeProduct(),
        makeProduct({ id: 2, name: 'Studio Headphones', priceCents: 12900, stock: 2 }),
        makeProduct({ id: 3, name: 'Cedar Candle', stock: 0 }),
      ]),
    );

    expect(page.text).toContain('3 products');
    expect(page.text).toContain('$49.00');
    expect(page.text).toContain('$129.00');
    expect(page.text).toContain('Only 2 left');
    expect(page.button('Cedar Candle').disabled).toBe(true);
    expect(page.button('Cedar Candle').textContent).toContain('Sold out');
  });

  it('adds products to the cart until the stock is used up', async () => {
    const page = await PageDriver.open('/');
    await page.respond(page.request('GET', PRODUCTS), pageOf([makeProduct({ stock: 2 })]));

    await page.click('Add to cart');
    await page.click('Add to cart');

    expect(storedCart()).toEqual([{ productId: 1, quantity: 2 }]);
    expect(page.button('Arc Desk Lamp').disabled).toBe(true);
    expect(page.text).toContain('All in your cart');
  });

  it('says so when nothing matches', async () => {
    const page = await PageDriver.open('/?search=unicorn');

    await page.respond(page.request('GET', PRODUCTS), pageOf([]));

    expect(page.field('Search products').value).toBe('unicorn');
    expect(page.text).toContain('No product matches your search');
  });

  it('offers to retry after a failure', async () => {
    const page = await PageDriver.open('/');
    await page.fail(page.request('GET', PRODUCTS), 500, { code: 'INTERNAL_ERROR' });
    expect(page.text).toContain('The products could not be loaded');

    await page.click('Try again');
    await page.respond(page.request('GET', PRODUCTS), pageOf([makeProduct()]));

    expect(page.text).toContain('Arc Desk Lamp');
  });

  it('puts the search in the URL once typing pauses, and returns to the first page', async () => {
    const page = await PageDriver.open('/?page=2');
    await page.respond(
      page.request('GET', PRODUCTS),
      pageOf([makeProduct()], { page: 2, totalItems: 13 }),
    );
    expect(page.text).toContain('Page 2 of 2');

    await page.type('Search products', 'mu');
    await page.wait(200);
    await page.type('Search products', 'mug ');
    await page.wait(200);
    expect(page.openRequests(PRODUCTS)).toHaveLength(0);
    await page.wait(100);

    expect(TestBed.inject(Location).path()).toBe('?search=mug');
    expect(page.request('GET', PRODUCTS).request.params.toString()).toBe('page=1&search=mug');
    expect(page.field('Search products').value).toBe('mug ');
  });

  it('never lets an older search replace a newer one', async () => {
    const page = await PageDriver.open('/');
    await page.respond(page.request('GET', PRODUCTS), pageOf([makeProduct()]));

    await page.type('Search products', 'lamp');
    await page.wait(300);
    const older = page.request('GET', PRODUCTS);
    await page.type('Search products', 'mug');
    await page.wait(300);

    expect(older.cancelled).toBe(true);
    await page.respond(
      page.request('GET', PRODUCTS),
      pageOf([makeProduct({ id: 2, name: 'Stoneware Mug' })]),
    );
    expect(page.text).toContain('Stoneware Mug');
    expect(page.text).not.toContain('Arc Desk Lamp');
  });

  it('ignores a page number that makes no sense', async () => {
    const page = await PageDriver.open('/?page=-3');

    expect(page.request('GET', PRODUCTS).request.params.get('page')).toBe('1');
  });
});
