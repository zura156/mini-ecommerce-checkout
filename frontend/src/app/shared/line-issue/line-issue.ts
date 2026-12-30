import { Component, computed, inject, input, output } from '@angular/core';
import { QuoteLine } from '../../core/api/contract';
import { CartStore } from '../../core/cart/cart.store';

/** Says why a cart line cannot be ordered and fixes it with one click. */
@Component({
  selector: 'app-line-issue',
  template: `
    <p>{{ explanation() }}</p>
    @if (available() > 0) {
      <button type="button" class="button button--secondary" (click)="reduce()">
        Reduce to {{ available() }}
      </button>
    } @else {
      <button type="button" class="button button--secondary" (click)="remove()">
        Remove from cart
      </button>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2) var(--space-4);
      font-weight: 600;
    }
  `,
  host: { class: 'notice' },
})
export class LineIssue {
  private readonly cart = inject(CartStore);

  readonly line = input.required<QuoteLine>();
  /** This component is about to disappear with its button: move focus somewhere useful. */
  readonly fixed = output<void>();

  protected readonly available = computed(() => this.line().product?.stock ?? 0);
  protected readonly explanation = computed(() => {
    const { product, quantity } = this.line();
    if (!product) {
      return 'This product is no longer sold.';
    }
    return product.stock === 0
      ? 'This product just sold out.'
      : `You want ${quantity}, but only ${product.stock} can be ordered.`;
  });

  protected reduce(): void {
    this.cart.setQuantity(this.line().productId, this.available(), this.available());
    this.fixed.emit();
  }

  protected remove(): void {
    this.cart.remove(this.line().productId);
    this.fixed.emit();
  }
}
