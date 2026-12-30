import { Component, computed, inject, input, output } from '@angular/core';
import { CartItemInput, QuoteLine } from '../../core/api/contract';
import { CartStore } from '../../core/cart/cart.store';
import { maxQuantityFor } from '../../core/cart/quantity';
import { availabilityLabel } from '../../shared/availability';
import { LineIssue } from '../../shared/line-issue/line-issue';
import { MoneyPipe } from '../../shared/money.pipe';
import { QuantityStepper } from '../../shared/quantity-stepper/quantity-stepper';

@Component({
  selector: 'app-cart-line',
  imports: [LineIssue, MoneyPipe, QuantityStepper],
  templateUrl: './cart-line.html',
  styleUrl: './cart-line.scss',
})
export class CartLine {
  protected readonly cart = inject(CartStore);

  readonly item = input.required<CartItemInput>();
  /** Missing for a moment when the product was just added in another tab. */
  readonly quoted = input.required<QuoteLine | undefined>();
  readonly isRefreshing = input.required<boolean>();
  /** The button that was just used is gone: move focus somewhere useful. */
  readonly focusLost = output<void>();

  protected readonly product = computed(() => this.quoted()?.product);
  protected readonly availability = computed(() => {
    const product = this.product();
    return product ? availabilityLabel(product.stock) : null;
  });
  protected readonly maxQuantity = computed(() => maxQuantityFor(this.product()?.stock ?? 1));

  protected remove(): void {
    this.cart.remove(this.item().productId);
    this.focusLost.emit();
  }
}
