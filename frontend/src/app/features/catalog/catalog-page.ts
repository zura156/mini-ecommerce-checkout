import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { Subject, debounceTime } from 'rxjs';
import { MAX_SEARCH_LENGTH } from '../../core/api/contract';
import { ShopApi } from '../../core/api/shop-api';
import { latestValue } from '../../core/latest-value';
import { LoadError } from '../../shared/load-error/load-error';
import { Pagination } from './pagination';
import { ProductCard } from './product-card';

const SEARCH_DEBOUNCE_MS = 300;

@Component({
  selector: 'app-catalog-page',
  imports: [LoadError, Pagination, ProductCard, RouterLink],
  templateUrl: './catalog-page.html',
  styleUrl: './catalog-page.scss',
})
export class CatalogPage {
  private readonly api = inject(ShopApi);
  private readonly router = inject(Router);

  /** Both come from the URL, so a search can be bookmarked, shared and reached with "back". */
  readonly search = input('', { transform: toSearch });
  readonly page = input(1, { transform: toPage });

  protected readonly maxSearchLength = MAX_SEARCH_LENGTH;
  protected readonly placeholders = Array.from({ length: 8 }, (_, index) => index);

  // The resource cancels the previous request, so an old response can never replace a newer one.
  protected readonly products = rxResource({
    params: () => ({ search: this.search(), page: this.page() }),
    stream: ({ params }) => this.api.listProducts(params),
  });
  /** Keeps the current products in view while the next one loads. */
  protected readonly result = latestValue(this.products);
  protected readonly pageCount = computed(() => {
    const result = this.result();
    return result ? Math.ceil(result.totalItems / result.pageSize) : 0;
  });

  private readonly typedSearch = new Subject<string>();
  /** Follows the URL, but keeps a space typed at the end, which the URL does not have. */
  protected readonly searchText = linkedSignal<string, string>({
    source: this.search,
    computation: (search, previous) =>
      previous && toSearch(previous.value) === search ? previous.value : search,
  });

  constructor() {
    this.typedSearch
      .pipe(debounceTime(SEARCH_DEBOUNCE_MS), takeUntilDestroyed())
      .subscribe((text) => this.applySearch(text));
  }

  protected onSearchInput(text: string): void {
    this.searchText.set(text);
    this.typedSearch.next(text);
  }

  protected applySearch(text: string): void {
    void this.router.navigate([], {
      queryParams: { search: toSearch(text) || null },
      replaceUrl: true,
      scroll: 'manual',
    });
  }
}

function toSearch(value: string | undefined): string {
  return (value ?? '').trim().slice(0, MAX_SEARCH_LENGTH);
}

function toPage(value: string | number | undefined): number {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}
