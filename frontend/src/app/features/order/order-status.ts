import { Component, computed, input } from '@angular/core';
import { OrderStatus } from '../../core/api/contract';

export const STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING: 'Pending',
  CONFIRMED: 'Confirmed',
  SHIPPED: 'Shipped',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

const PROGRESS: readonly OrderStatus[] = ['PENDING', 'CONFIRMED', 'SHIPPED', 'DELIVERED'];

const EXPLANATIONS: Record<OrderStatus, string> = {
  PENDING: 'We have your order and will confirm it soon.',
  CONFIRMED: 'Your order is confirmed and being packed.',
  SHIPPED: 'Your order is on its way.',
  DELIVERED: 'Your order has arrived.',
  CANCELLED: 'This order was cancelled. Nothing will be sent.',
};

@Component({
  selector: 'app-order-status',
  template: `
    <p>
      <strong>{{ labels[status()] }}</strong>
    </p>
    <p>{{ explanation() }}</p>
    @if (status() !== 'CANCELLED') {
      <ol aria-label="Order progress">
        @for (step of progress; track step; let index = $index) {
          <li
            [class.is-reached]="index <= currentIndex()"
            [attr.aria-current]="index === currentIndex() ? 'step' : null"
          >
            {{ labels[step] }}
          </li>
        }
      </ol>
    }
  `,
  styles: `
    ol {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: var(--space-1);
      margin-top: var(--space-4);
      font-size: var(--text-small);
    }

    li {
      padding-top: var(--space-2);
      border-top: 0.375rem solid var(--line);
      color: var(--ink-soft);
    }

    .is-reached {
      border-color: var(--cobalt);
      color: var(--ink);
      font-weight: 600;
    }
  `,
})
export class OrderStatusView {
  readonly status = input.required<OrderStatus>();

  protected readonly labels = STATUS_LABELS;
  protected readonly progress = PROGRESS;
  protected readonly currentIndex = computed(() => PROGRESS.indexOf(this.status()));
  protected readonly explanation = computed(() => EXPLANATIONS[this.status()]);
}
