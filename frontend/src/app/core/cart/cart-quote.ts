import { Service, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { switchMap, timer } from 'rxjs';
import { ShopApi } from '../api/shop-api';
import { latestValue } from '../latest-value';
import { CartStore } from './cart.store';

const DEBOUNCE_MS = 250;

/**
 * The cart as priced by the server, requested again whenever the cart changes.
 *
 * Provided by each page that shows prices, not globally: opening the cart or the checkout always
 * starts from fresh prices and stock, and other pages do not request quotes they never show.
 */
@Service({ autoProvided: false })
export class CartQuote {
  private readonly api = inject(ShopApi);
  private readonly cart = inject(CartStore);

  // A resource drops the running request when its params change, so the latest cart always wins.
  // The debounce sits inside the stream, which makes `isLoading` true from the first change on.
  private readonly resource = rxResource({
    params: () => (this.cart.isEmpty() ? undefined : this.cart.items()),
    stream: ({ params: items, previous }) =>
      timer(previous.status === 'idle' ? 0 : DEBOUNCE_MS).pipe(
        switchMap(() => this.api.quoteCart(items)),
      ),
  });

  /** May be older than the cart while `isLoading` or after an error: see `canCheckout`. */
  readonly quote = latestValue(this.resource);
  readonly isLoading = this.resource.isLoading;
  readonly hasFailed = computed(() => this.resource.error() !== undefined);
  readonly canCheckout = computed(
    () => !this.isLoading() && this.resource.hasValue() && this.resource.value().canCheckout,
  );

  refresh(): void {
    this.resource.reload();
  }
}
