import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-pagination',
  imports: [RouterLink],
  template: `
    <nav aria-label="Catalog pages">
      @if (page() > 1) {
        <a
          class="button button--secondary"
          rel="prev"
          routerLink="/"
          [queryParams]="{ page: page() > 2 ? page() - 1 : null }"
          queryParamsHandling="merge"
        >
          Previous page
        </a>
      }
      <p>Page {{ page() }} of {{ pageCount() }}</p>
      @if (page() < pageCount()) {
        <a
          class="button button--secondary"
          rel="next"
          routerLink="/"
          [queryParams]="{ page: page() + 1 }"
          queryParamsHandling="merge"
        >
          Next page
        </a>
      }
    </nav>
  `,
  styles: `
    :host {
      display: block;
    }

    nav {
      display: flex;
      justify-content: center;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3) var(--space-4);
    }
  `,
})
export class Pagination {
  readonly page = input.required<number>();
  readonly pageCount = input.required<number>();
}
