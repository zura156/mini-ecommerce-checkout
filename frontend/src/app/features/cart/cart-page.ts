import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CartQuote } from '../../core/cart/cart-quote';
import { CartStore } from '../../core/cart/cart.store';
import { LoadError } from '../../shared/load-error/load-error';
import { MoneyPipe } from '../../shared/money.pipe';
import { OrderTotals } from '../../shared/order-totals/order-totals';
import { CartLine } from './cart-line';

@Component({
  selector: 'app-cart-page',
  imports: [CartLine, LoadError, MoneyPipe, OrderTotals, RouterLink],
  providers: [CartQuote],
  templateUrl: './cart-page.html',
  styleUrl: './cart-page.scss',
})
export class CartPage {
  protected readonly cart = inject(CartStore);
  protected readonly pricing = inject(CartQuote);

  /** Quantities come from the cart, so they react at once. Everything else comes from the quote. */
  protected readonly lines = computed(() => {
    const quoted = new Map(this.pricing.quote()?.lines.map((line) => [line.productId, line]));
    return this.cart.items().map((item) => ({ item, quoted: quoted.get(item.productId) }));
  });

  protected readonly missingForFreeShipping = computed(() => {
    const quote = this.pricing.quote();
    return quote && quote.shippingCents > 0
      ? quote.freeShippingThresholdCents - quote.subtotalCents
      : 0;
  });
}
