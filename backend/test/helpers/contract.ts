// The response types of docs/API.md, written out again on purpose: importing them from src would
// let a change that breaks the contract pass unnoticed.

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

export interface QuoteLine extends CartItemInput {
  product: Product | null;
  lineTotalCents: number;
  issue: 'INSUFFICIENT_STOCK' | 'PRODUCT_UNAVAILABLE' | null;
}

export interface Quote {
  lines: QuoteLine[];
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  freeShippingThresholdCents: number;
  canCheckout: boolean;
}

export const orderStatuses = ['PENDING', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED'] as const;
export type OrderStatus = (typeof orderStatuses)[number];

export interface Customer {
  name: string;
  email: string;
  address: string;
}

export interface OrderItem extends CartItemInput {
  sku: string;
  name: string;
  unitPriceCents: number;
  lineTotalCents: number;
}

export interface Order {
  id: string;
  status: OrderStatus;
  customer: Customer;
  items: OrderItem[];
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  createdAt: string;
  updatedAt: string;
}

export interface OrderRequest {
  customer: Customer;
  items: CartItemInput[];
  expectedTotalCents: number;
}

export interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

export interface ValidationDetails {
  issues: { path: string; message: string }[];
}
