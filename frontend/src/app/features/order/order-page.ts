import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../core/api/api-error';
import { OrderStatus } from '../../core/api/contract';
import { ShopApi } from '../../core/api/shop-api';
import { LoadError } from '../../shared/load-error/load-error';
import { MoneyPipe } from '../../shared/money.pipe';
import { OrderTotals } from '../../shared/order-totals/order-totals';
import { CancelOrder } from './cancel-order';
import { OrderStatusView, STATUS_LABELS } from './order-status';

const CANCELLABLE: readonly OrderStatus[] = ['PENDING', 'CONFIRMED'];

@Component({
  selector: 'app-order-page',
  imports: [CancelOrder, DatePipe, LoadError, MoneyPipe, OrderStatusView, OrderTotals, RouterLink],
  templateUrl: './order-page.html',
  styleUrl: './order-page.scss',
})
export class OrderPage {
  private readonly api = inject(ShopApi);

  readonly id = input.required<string>();

  protected readonly order = rxResource({
    params: () => this.id(),
    stream: ({ params: id }) => this.api.getOrder(id),
  });
  protected readonly isMissing = computed(() => {
    const error = this.order.error();
    // VALIDATION_ERROR: the id in the address is not even a UUID.
    return (
      error !== undefined &&
      ['NOT_FOUND', 'VALIDATION_ERROR'].includes(toApiError(error).failure.code)
    );
  });
  protected readonly canCancel = computed(
    () => this.order.hasValue() && CANCELLABLE.includes(this.order.value().status),
  );

  protected readonly isCancelling = signal(false);
  protected readonly cancelProblem = signal<string | null>(null);

  protected async cancel(): Promise<void> {
    this.isCancelling.set(true);
    this.cancelProblem.set(null);
    try {
      this.order.set(await firstValueFrom(this.api.cancelOrder(this.id())));
    } catch (error) {
      const { failure } = toApiError(error);
      if (failure.code === 'INVALID_STATUS_TRANSITION') {
        const status = STATUS_LABELS[failure.details.from].toLowerCase();
        this.cancelProblem.set(`This order can no longer be cancelled: it is already ${status}.`);
        this.order.reload();
      } else {
        this.cancelProblem.set('The order could not be cancelled. Try again in a moment.');
      }
    } finally {
      this.isCancelling.set(false);
    }
  }
}
