import { Component, input, output } from '@angular/core';
import { clampQuantity } from '../../core/cart/quantity';

@Component({
  selector: 'app-quantity-stepper',
  templateUrl: './quantity-stepper.html',
  styleUrl: './quantity-stepper.scss',
})
export class QuantityStepper {
  readonly value = input.required<number>();
  readonly max = input.required<number>();
  readonly productName = input.required<string>();
  readonly valueChange = output<number>();

  protected change(quantity: number): void {
    const next = clampQuantity(quantity, this.max());
    if (next !== this.value()) {
      this.valueChange.emit(next);
    }
  }

  protected commit(field: HTMLInputElement): void {
    const typed = /^\s*\d+\s*$/.test(field.value) ? Number(field.value) : this.value();
    const next = clampQuantity(typed, this.max());
    // Written by hand because the binding does not run again when the result equals the old value.
    field.value = String(next);
    this.change(next);
  }
}
