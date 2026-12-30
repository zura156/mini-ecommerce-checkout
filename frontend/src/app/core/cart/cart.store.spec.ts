import { TestBed } from '@angular/core/testing';
import { storeCart, storedCart } from '../../../testing/page-driver';
import { CART_STORAGE_KEY } from './cart-storage';
import { CartStore } from './cart.store';

describe('CartStore', () => {
  const lamp = { id: 1, stock: 25 };
  const headphones = { id: 2, stock: 2 };

  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  const createStore = () => TestBed.inject(CartStore);

  it('merges repeated additions of a product into one line', () => {
    const cart = createStore();

    cart.add(lamp);
    cart.add(headphones);
    cart.add(lamp);

    expect(cart.items()).toEqual([
      { productId: 1, quantity: 2 },
      { productId: 2, quantity: 1 },
    ]);
    expect(cart.count()).toBe(3);
  });

  it('never adds more than is in stock, and nothing that is sold out', () => {
    const cart = createStore();

    cart.add(headphones);
    cart.add(headphones);
    cart.add(headphones);
    cart.add({ id: 3, stock: 0 });

    expect(cart.items()).toEqual([{ productId: 2, quantity: 2 }]);
  });

  it.each([
    { asked: 0, stock: 25, expected: 1 },
    { asked: 7, stock: 25, expected: 7 },
    { asked: 30, stock: 25, expected: 25 },
    { asked: 500, stock: 1000, expected: 99 },
  ])('turns a quantity of $asked with $stock in stock into $expected', (example) => {
    storeCart({ productId: 1, quantity: 3 });
    const cart = createStore();

    cart.setQuantity(1, example.asked, example.stock);

    expect(cart.quantityOf(1)).toBe(example.expected);
  });

  it('holds at most 50 different products', () => {
    const cart = createStore();

    for (let id = 1; id <= 51; id++) {
      cart.add({ id, stock: 10 });
    }

    expect(cart.items()).toHaveLength(50);
    expect(cart.isFull()).toBe(true);
  });

  it('removes one product, or all of them', () => {
    storeCart({ productId: 1, quantity: 3 }, { productId: 2, quantity: 1 });
    const cart = createStore();

    cart.remove(1);
    expect(cart.items()).toEqual([{ productId: 2, quantity: 1 }]);

    cart.clear();
    expect(cart.isEmpty()).toBe(true);
    expect(storedCart()).toEqual([]);
  });

  it('stores ids and quantities, and nothing else', () => {
    const cart = createStore();

    cart.add({ ...lamp, priceCents: 4900 } as typeof lamp);

    expect(storedCart()).toEqual([{ productId: 1, quantity: 1 }]);
  });

  it.each(['{not json', 'null', '"text"', '{"productId":1,"quantity":1}'])(
    'starts empty when the stored cart is %s',
    (stored) => {
      localStorage.setItem(CART_STORAGE_KEY, stored);

      expect(createStore().items()).toEqual([]);
    },
  );

  it('keeps only the valid entries of a tampered cart', () => {
    localStorage.setItem(
      CART_STORAGE_KEY,
      JSON.stringify([
        { productId: 1, quantity: 2, priceCents: 1 },
        { productId: 1, quantity: 5 },
        { productId: 2, quantity: 0 },
        { productId: 3, quantity: 1.5 },
        { productId: '4', quantity: 1 },
        { productId: -5, quantity: 1 },
        { productId: 6, quantity: 100 },
        null,
        7,
      ]),
    );

    expect(createStore().items()).toEqual([{ productId: 1, quantity: 2 }]);
  });

  it('keeps working when the browser blocks storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    const cart = createStore();

    cart.add(lamp);

    expect(cart.count()).toBe(1);
  });

  it('follows changes made in another tab', () => {
    const cart = createStore();

    storeCart({ productId: 9, quantity: 4 });
    window.dispatchEvent(new StorageEvent('storage', { key: CART_STORAGE_KEY }));

    expect(cart.items()).toEqual([{ productId: 9, quantity: 4 }]);
  });
});
