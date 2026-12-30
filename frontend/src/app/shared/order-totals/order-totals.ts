import { Component, input } from '@angular/core';
import { Totals } from '../../core/api/contract';
import { MoneyPipe } from '../money.pipe';

/** Subtotal, shipping and total exactly as the server calculated them. */
@Component({
  selector: 'app-order-totals',
  imports: [MoneyPipe],
  template: `
    <dl>
      <div>
        <dt>Subtotal</dt>
        <dd>{{ totals().subtotalCents | money }}</dd>
      </div>
      <div>
        <dt>Shipping</dt>
        <dd>{{ totals().shippingCents === 0 ? 'Free' : (totals().shippingCents | money) }}</dd>
      </div>
      <div class="total" aria-live="polite" aria-atomic="true">
        <dt>Total</dt>
        <dd>{{ totals().totalCents | money }}</dd>
      </div>
    </dl>
  `,
  styles: `
    dl {
      display: grid;
      gap: var(--space-2);
    }

    div {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
    }

    .total {
      margin-top: var(--space-2);
      padding-top: var(--space-4);
      border-top: 1px solid var(--line);
      font-size: 1.5rem;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
  `,
})
export class OrderTotals {
  readonly totals = input.required<Totals>();
}
