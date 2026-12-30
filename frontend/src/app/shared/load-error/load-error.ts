import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-load-error',
  template: `
    <div role="alert">
      <h2>{{ title() }}</h2>
      <p>The shop did not answer. Check your connection and try again.</p>
    </div>
    <button type="button" class="button" (click)="retry.emit()">Try again</button>
    <ng-content />
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: var(--space-4);
      padding-block: var(--space-5);
    }
  `,
})
export class LoadError {
  readonly title = input.required<string>();
  readonly retry = output<void>();
}
