import { Service, computed, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter, fromEvent } from 'rxjs';
import { CartItemInput, MAX_CART_LINES, Product } from '../api/contract';
import { CART_STORAGE_KEY, loadCart, saveCart } from './cart-storage';
import { clampQuantity, maxQuantityFor } from './quantity';

/** What the customer wants to buy: ids and quantities only. Prices always come from a quote. */
@Service()
export class CartStore {
  private readonly state = signal<readonly CartItemInput[]>(loadCart());

  readonly items = this.state.asReadonly();
  readonly count = computed(() => this.items().reduce((sum, item) => sum + item.quantity, 0));
  readonly isEmpty = computed(() => this.items().length === 0);
  readonly isFull = computed(() => this.items().length >= MAX_CART_LINES);

  constructor() {
    // Another tab changed the cart. Without this, this tab would overwrite it with its old copy.
    fromEvent<StorageEvent>(window, 'storage')
      .pipe(
        filter((event) => event.key === CART_STORAGE_KEY || event.key === null),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.state.set(loadCart()));
  }

  quantityOf(productId: number): number {
    return this.items().find((item) => item.productId === productId)?.quantity ?? 0;
  }

  /** Adds one unit. Does nothing when stock or the cart size does not allow it. */
  add({ id, stock }: Pick<Product, 'id' | 'stock'>): void {
    const current = this.quantityOf(id);
    if (current >= maxQuantityFor(stock)) {
      return;
    }
    if (current > 0) {
      this.setQuantity(id, current + 1, stock);
    } else if (!this.isFull()) {
      this.replaceItems([...this.items(), { productId: id, quantity: 1 }]);
    }
  }

  setQuantity(productId: number, quantity: number, stock: number): void {
    const allowed = clampQuantity(quantity, maxQuantityFor(stock));
    this.replaceItems(
      this.items().map((item) =>
        item.productId === productId ? { productId, quantity: allowed } : item,
      ),
    );
  }

  remove(productId: number): void {
    this.replaceItems(this.items().filter((item) => item.productId !== productId));
  }

  /** Not `clear`: another tab may have added something while the order was being placed. */
  removeOrdered(ordered: readonly CartItemInput[]): void {
    const orderedIds = new Set(ordered.map((item) => item.productId));
    this.replaceItems(this.items().filter((item) => !orderedIds.has(item.productId)));
  }

  clear(): void {
    this.replaceItems([]);
  }

  private replaceItems(items: readonly CartItemInput[]): void {
    this.state.set(items);
    saveCart(items);
  }
}
