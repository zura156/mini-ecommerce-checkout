import type { Totals } from '../pricing/pricing.js';
import type { OrderStatus } from './order-status.js';

export interface Customer {
  name: string;
  email: string;
  address: string;
}

export interface OrderItem {
  productId: number;
  /** Sku, name and price are copied at purchase time, so later catalog edits do not change them. */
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
