import { Component, ElementRef, effect, input, output, signal, viewChild } from '@angular/core';

/** Cancelling cannot be undone, so it takes a second click. */
@Component({
  selector: 'app-cancel-order',
  template: `
    @if (isConfirming()) {
      <div role="group" aria-labelledby="cancel-question">
        <p id="cancel-question">Cancel this order? This cannot be undone.</p>
        <button type="button" class="button" [disabled]="isBusy()" (click)="confirmed.emit()">
          {{ isBusy() ? 'Cancelling order' : 'Yes, cancel order' }}
        </button>
        <button
          #keep
          type="button"
          class="button button--secondary"
          [disabled]="isBusy()"
          (click)="isConfirming.set(false)"
        >
          Keep order
        </button>
      </div>
    } @else {
      <button #start type="button" class="button button--secondary" (click)="ask()">
        Cancel order
      </button>
    }
  `,
  styles: `
    div {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3);
    }

    p {
      flex-basis: 100%;
      font-weight: 600;
    }
  `,
})
export class CancelOrder {
  readonly isBusy = input.required<boolean>();
  readonly confirmed = output<void>();

  protected readonly isConfirming = signal(false);
  private readonly start = viewChild<ElementRef<HTMLButtonElement>>('start');
  private readonly keep = viewChild<ElementRef<HTMLButtonElement>>('keep');
  private wasAsked = false;

  constructor() {
    // The clicked button is replaced each time. Without this, keyboard focus would be lost.
    effect(() => {
      const button = this.keep() ?? this.start();
      if (this.wasAsked) {
        button?.nativeElement.focus();
      }
    });
  }

  protected ask(): void {
    this.wasAsked = true;
    this.isConfirming.set(true);
  }
}
