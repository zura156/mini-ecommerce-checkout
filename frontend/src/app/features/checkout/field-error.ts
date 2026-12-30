import { Component, computed, input } from '@angular/core';
import { FieldTree } from '@angular/forms/signals';

/** The first problem of a field, once the customer has left it or tried to submit. */
@Component({
  selector: 'app-field-error',
  template: `
    @if (message(); as message) {
      <p>{{ message }}</p>
    }
  `,
  styles: `
    p {
      margin-top: var(--space-1);
      color: var(--alert);
      font-size: var(--text-small);
      font-weight: 600;
    }
  `,
})
export class FieldError {
  readonly field = input.required<FieldTree<string>>();

  protected readonly message = computed(() => {
    const state = this.field()();
    return state.touched() ? state.errors().at(0)?.message : undefined;
  });
}
