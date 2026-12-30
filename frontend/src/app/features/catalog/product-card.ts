import { Component, computed, inject, input } from '@angular/core';
import { Product } from '../../core/api/contract';
import { CartStore } from '../../core/cart/cart.store';
import { maxQuantityFor } from '../../core/cart/quantity';
import { availabilityLabel } from '../../shared/availability';
import { MoneyPipe } from '../../shared/money.pipe';

@Component({
  selector: 'app-product-card',
  imports: [MoneyPipe],
  templateUrl: './product-card.html',
  styleUrl: './product-card.scss',
})
export class ProductCard {
  protected readonly cart = inject(CartStore);

  readonly product = input.required<Product>();

  protected readonly availability = computed(() => availabilityLabel(this.product().stock));
  protected readonly inCart = computed(() => this.cart.quantityOf(this.product().id));
  /** Why the product cannot be added right now, shown on the button itself. */
  protected readonly blockedReason = computed(() => {
    const { stock } = this.product();
    if (stock === 0) {
      return 'Sold out';
    }
    if (this.inCart() >= maxQuantityFor(stock)) {
      return this.inCart() >= stock ? 'All in your cart' : 'Cart limit reached';
    }
    return this.inCart() === 0 && this.cart.isFull() ? 'Cart is full' : null;
  });
}
