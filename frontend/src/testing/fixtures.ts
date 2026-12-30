import { Order, Product, Quote, QuoteLine } from '../app/core/api/contract';

export function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 1,
    sku: 'LMP-001',
    name: 'Arc Desk Lamp',
    description: 'Dimmable LED lamp.',
    imageUrl: '/images/products/desk-lamp.webp',
    priceCents: 4900,
    stock: 25,
    ...overrides,
  };
}

export function makeLine(overrides: Partial<QuoteLine> = {}): QuoteLine {
  const product = makeProduct();
  return {
    productId: product.id,
    quantity: 1,
    product,
    lineTotalCents: 4900,
    issue: null,
    ...overrides,
  };
}

export function makeQuote(overrides: Partial<Quote> = {}): Quote {
  return {
    lines: [makeLine()],
    subtotalCents: 4900,
    shippingCents: 500,
    totalCents: 5400,
    freeShippingThresholdCents: 10000,
    canCheckout: true,
    ...overrides,
  };
}

export function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: '7b0c3a52-3c0e-4d7c-9a53-0f3f5d1c9a10',
    status: 'PENDING',
    customer: { name: 'Ada Lovelace', email: 'ada@example.com', address: '12 Main St, London' },
    items: [
      {
        productId: 1,
        sku: 'LMP-001',
        name: 'Arc Desk Lamp',
        unitPriceCents: 4900,
        quantity: 1,
        lineTotalCents: 4900,
      },
    ],
    subtotalCents: 4900,
    shippingCents: 500,
    totalCents: 5400,
    createdAt: '2026-01-15T10:30:00.000Z',
    updatedAt: '2026-01-15T10:30:00.000Z',
    ...overrides,
  };
}
