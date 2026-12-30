import { Location } from '@angular/common';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { appConfig } from '../app/app.config';
import { ApiFailure } from '../app/core/api/api-error';
import { CartItemInput } from '../app/core/api/contract';
import { CART_STORAGE_KEY } from '../app/core/cart/cart-storage';

export function storeCart(...items: CartItemInput[]): void {
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
}

export function storedCart(): unknown {
  return JSON.parse(localStorage.getItem(CART_STORAGE_KEY) ?? '[]');
}

/**
 * Opens a page of the real application and uses it like a customer would: through text, labels and
 * buttons. Only the network is replaced. Needs fake timers, because the pages debounce.
 */
export class PageDriver {
  private readonly http = TestBed.inject(HttpTestingController);

  private constructor(private readonly harness: RouterTestingHarness) {}

  static async open(url: string): Promise<PageDriver> {
    TestBed.configureTestingModule({
      providers: [...appConfig.providers, provideHttpClientTesting()],
    });
    const page = new PageDriver(await RouterTestingHarness.create());
    await page.goTo(url);
    return page;
  }

  get root(): HTMLElement {
    return this.harness.fixture.nativeElement as HTMLElement;
  }

  /** The visible text with whitespace collapsed. */
  get text(): string {
    return (this.root.textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  async goTo(url: string): Promise<void> {
    await this.harness.navigateByUrl(url);
    await this.wait();
  }

  /**
   * Waits until the application itself has navigated to this address. The code of the next page is
   * loaded for real, so on a slow computer that takes longer than any step of the fake clock.
   */
  async arriveAt(path: string): Promise<void> {
    const location = TestBed.inject(Location);
    await vi.waitFor(() => {
      if (location.path() !== path) {
        throw new Error(`Expected to arrive at ${path}, but the page is ${location.path()}`);
      }
    }, 4000);
    await this.wait();
  }

  async wait(ms = 0): Promise<void> {
    await vi.advanceTimersByTimeAsync(ms);
    this.harness.detectChanges();
    await vi.advanceTimersByTimeAsync(0);
    this.harness.detectChanges();
  }

  /** The one open request to this path, with or without a query string. */
  request(method: string, path: string): TestRequest {
    return this.http.expectOne((request) => request.method === method && request.url === path);
  }

  openRequests(path: string): TestRequest[] {
    return this.http.match((request) => request.url === path);
  }

  async respond(request: TestRequest, body: object, status = 200): Promise<void> {
    request.flush(body, { status, statusText: 'Status' });
    await this.wait();
  }

  async fail(request: TestRequest, status: number, failure: ApiFailure): Promise<void> {
    await this.respond(request, { error: { message: 'For developers', ...failure } }, status);
  }

  async loseConnection(request: TestRequest): Promise<void> {
    request.error(new ProgressEvent('error'));
    await this.wait();
  }

  button(name: string): HTMLButtonElement {
    const button = Array.from(this.root.querySelectorAll('button')).find((candidate) =>
      (candidate.getAttribute('aria-label') ?? candidate.textContent).includes(name),
    );
    if (!button) {
      throw new Error(`There is no "${name}" button on the page: ${this.text}`);
    }
    return button;
  }

  hasButton(name: string): boolean {
    return Array.from(this.root.querySelectorAll('button')).some((button) =>
      button.textContent.includes(name),
    );
  }

  async click(name: string): Promise<void> {
    this.button(name).click();
    await this.wait();
  }

  field(label: string): HTMLInputElement {
    const element = Array.from(this.root.querySelectorAll('label')).find((candidate) =>
      candidate.textContent.includes(label),
    );
    const field =
      element?.control ?? this.root.querySelector(`input[aria-label="${label}"]`) ?? null;
    if (!field) {
      throw new Error(`There is no "${label}" field on the page: ${this.text}`);
    }
    return field as HTMLInputElement;
  }

  async type(label: string, value: string): Promise<void> {
    const field = this.field(label);
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
    await this.wait();
  }
}
