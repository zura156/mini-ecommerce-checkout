import { Component, input, output } from '@angular/core';
import { Quote } from '../../core/api/contract';
import { LineIssue } from '../../shared/line-issue/line-issue';
import { MoneyPipe } from '../../shared/money.pipe';
import { OrderTotals } from '../../shared/order-totals/order-totals';

@Component({
  selector: 'app-checkout-summary',
  imports: [LineIssue, MoneyPipe, OrderTotals],
  template: `
    <ul>
      @for (line of quote().lines; track line.productId) {
        <li>
          @if (line.product; as product) {
            <img [src]="product.imageUrl" alt="" width="900" height="1125" />
          }
          <div>
            <p class="name">{{ line.product?.name ?? 'Unavailable product' }}</p>
            <p class="quantity">Quantity {{ line.quantity }}</p>
          </div>
          <p>{{ line.lineTotalCents | money }}</p>
          @if (line.issue) {
            <app-line-issue [line]="line" (fixed)="issueFixed.emit()" />
          }
        </li>
      }
    </ul>
    <app-order-totals [totals]="quote()" />
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-4);
    }

    ul {
      display: grid;
      gap: var(--space-4);
      padding-bottom: var(--space-5);
      border-bottom: 1px solid var(--line);
    }

    li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3);
    }

    img {
      width: 3.5rem;
      border-radius: var(--radius-picture);
    }

    div {
      flex: 1;
    }

    .name {
      font-weight: 600;
    }

    .quantity {
      color: var(--ink-soft);
      font-size: var(--text-small);
    }

    app-line-issue {
      flex-basis: 100%;
    }
  `,
})
export class CheckoutSummary {
  readonly quote = input.required<Quote>();
  readonly issueFixed = output<void>();
}
