import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';
import { toApiError } from './api-error';
import { CartItemInput, CreateOrderRequest, Order, ProductPage, Quote } from './contract';

const REQUEST_TIMEOUT_MS = 15_000;

interface RequestOptions {
  params?: HttpParams;
  headers?: HttpHeaders;
  body?: unknown;
}

/** The only place that talks to the backend. Every method fails with an `ApiError`. */
@Service()
export class ShopApi {
  private readonly http = inject(HttpClient);

  listProducts(query: { search: string; page: number }): Observable<ProductPage> {
    let params = new HttpParams().set('page', query.page);
    if (query.search) {
      params = params.set('search', query.search);
    }
    return this.request('GET', '/products', { params });
  }

  quoteCart(items: readonly CartItemInput[]): Observable<Quote> {
    return this.request('POST', '/cart/quote', { body: { items } });
  }

  createOrder(order: CreateOrderRequest, idempotencyKey: string): Observable<Order> {
    const headers = new HttpHeaders({ 'Idempotency-Key': idempotencyKey });
    return this.request('POST', '/orders', { body: order, headers });
  }

  getOrder(id: string): Observable<Order> {
    return this.request('GET', `/orders/${encodeURIComponent(id)}`);
  }

  cancelOrder(id: string): Observable<Order> {
    return this.request('PATCH', `/orders/${encodeURIComponent(id)}/status`, {
      body: { status: 'CANCELLED' },
    });
  }

  private request<T>(method: string, path: string, options: RequestOptions = {}): Observable<T> {
    return this.http
      .request<T>(method, `/api${path}`, { ...options, timeout: REQUEST_TIMEOUT_MS })
      .pipe(catchError((error: unknown) => throwError(() => toApiError(error))));
  }
}
