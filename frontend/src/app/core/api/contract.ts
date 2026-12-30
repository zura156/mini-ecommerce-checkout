/** The types and limits of docs/API.md. Money is always an integer number of cents. */

export interface Product {
  id: number;
  sku: string;
  name: string;
  description: string;
  imageUrl: string;
  priceCents: number;
  stock: number;
}

export interface ProductPage {
  items: Product[];
  page: number;
  pageSize: number;
  totalItems: number;
}

export interface CartItemInput {
  productId: number;
  quantity: number;
}

export type QuoteIssue = 'INSUFFICIENT_STOCK' | 'PRODUCT_UNAVAILABLE';

export interface QuoteLine {
  productId: number;
  quantity: number;
  product: Product | null;
  lineTotalCents: number;
  issue: QuoteIssue | null;
}

export interface Totals {
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
}

export interface Quote extends Totals {
  lines: QuoteLine[];
  freeShippingThresholdCents: number;
  canCheckout: boolean;
}

export type OrderStatus = 'PENDING' | 'CONFIRMED' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';

export interface Customer {
  name: string;
  email: string;
  address: string;
}

export interface OrderItem {
  productId: number;
  sku: string;
  name: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
}

export interface Order extends Totals {
  id: string;
  status: OrderStatus;
  customer: Customer;
  items: OrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateOrderRequest {
  customer: Customer;
  items: readonly CartItemInput[];
  expectedTotalCents: number;
}

export const MAX_PRODUCT_ID = 2_147_483_647;
export const MAX_QUANTITY = 99;
export const MAX_CART_LINES = 50;
export const MAX_SEARCH_LENGTH = 100;
export const CUSTOMER_LIMITS = {
  name: { min: 1, max: 100 },
  address: { min: 5, max: 500 },
} as const;
