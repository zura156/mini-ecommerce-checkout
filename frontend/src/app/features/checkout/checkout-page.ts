import { Component, computed, inject, signal } from '@angular/core';
import { FormField, FormRoot, TreeValidationResult, form } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { toApiError } from '../../core/api/api-error';
import { CreateOrderRequest, Customer, Order } from '../../core/api/contract';
import { ShopApi } from '../../core/api/shop-api';
import { CartQuote } from '../../core/cart/cart-quote';
import { CartStore } from '../../core/cart/cart.store';
import { IdempotencyKey } from '../../core/idempotency-key';
import { LoadError } from '../../shared/load-error/load-error';
import { CheckoutNotice, describeOrderFailure } from './checkout-notice';
import { CheckoutSummary } from './checkout-summary';
import { customerSchema } from './customer-schema';
import { FieldError } from './field-error';

@Component({
  selector: 'app-checkout-page',
  imports: [CheckoutSummary, FieldError, FormField, FormRoot, LoadError, RouterLink],
  providers: [CartQuote],
  templateUrl: './checkout-page.html',
  styleUrl: './checkout-page.scss',
})
export class CheckoutPage {
  private readonly api = inject(ShopApi);
  private readonly router = inject(Router);
  private readonly idempotencyKey = inject(IdempotencyKey);
  protected readonly cart = inject(CartStore);
  protected readonly pricing = inject(CartQuote);

  protected readonly notice = signal<CheckoutNotice | null>(null);

  // `submit` of signal forms ignores further submits while the action runs: no double orders.
  protected readonly customerForm = form(
    signal<Customer>({ name: '', email: '', address: '' }),
    customerSchema,
    {
      submission: {
        action: () => this.placeOrder(),
        onInvalid: (field) => field().errorSummary().at(0)?.fieldTree().focusBoundControl(),
      },
    },
  );
  protected readonly isSubmitting = computed(() => this.customerForm().submitting());

  private async placeOrder(): Promise<TreeValidationResult> {
    const quote = this.pricing.quote();
    if (!quote || !this.pricing.canCheckout()) {
      return;
    }
    this.notice.set(null);

    const request: CreateOrderRequest = {
      customer: trimmed(this.customerForm().value()),
      items: this.cart.items(),
      expectedTotalCents: quote.totalCents,
    };
    let order: Order;
    try {
      order = await firstValueFrom(this.api.createOrder(request, this.idempotencyKey.current()));
    } catch (error) {
      return this.handleFailure(error);
    }

    this.idempotencyKey.reset();
    this.cart.removeOrdered(request.items);
    await this.router.navigate(['/orders', order.id], { replaceUrl: true });
  }

  private handleFailure(error: unknown): TreeValidationResult {
    const apiError = toApiError(error);
    const { failure } = apiError;

    if (failure.code === 'VALIDATION_ERROR') {
      const fieldErrors = failure.details.issues.flatMap(({ path, message }) => {
        const fieldTree = this.customerFieldAt(path);
        return fieldTree ? [{ kind: 'server', message, fieldTree }] : [];
      });
      if (fieldErrors.length > 0) {
        fieldErrors[0].fieldTree().focusBoundControl();
        return fieldErrors;
      }
    }

    this.notice.set(describeOrderFailure(apiError, this.pricing.quote()?.lines ?? []));
    if (failure.code === 'IDEMPOTENCY_KEY_REUSED') {
      // The notice shows the order that exists. Submitting once more is now a deliberate choice.
      this.idempotencyKey.reset();
    }
    // After a lost response the order may exist and already hold the stock. A new quote could then
    // report the products as sold out and block the retry that would find that order.
    if (failure.code !== 'UNREACHABLE' && failure.code !== 'INTERNAL_ERROR') {
      this.pricing.refresh();
    }
    return;
  }

  private customerFieldAt(path: string) {
    switch (path) {
      case 'customer.name':
        return this.customerForm.name;
      case 'customer.email':
        return this.customerForm.email;
      case 'customer.address':
        return this.customerForm.address;
      default:
        return null;
    }
  }
}

function trimmed({ name, email, address }: Customer): Customer {
  return { name: name.trim(), email: email.trim(), address: address.trim() };
}
