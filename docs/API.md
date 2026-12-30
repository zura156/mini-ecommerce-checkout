# API contract

Base path: `/api`. JSON in, JSON out. This file is the source of truth shared by the backend, the frontend and the tests.

## Conventions

- **Money** is always an integer number of cents (`priceCents: 1999` is $19.99). Currency is USD. No floats anywhere.
- **Prices are never accepted from the client.** The client sends product ids and quantities. The server looks prices up.
- **Dates** are ISO 8601 strings in UTC.
- Unknown properties in a request body are rejected with `400 VALIDATION_ERROR`.
- Every response carries an `X-Request-Id` header, which is also written to the server log.

### Errors

Every non-2xx response has this shape:

```json
{ "error": { "code": "INSUFFICIENT_STOCK", "message": "Human readable text", "details": {} } }
```

| HTTP | `code` | `details` |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | `{ "issues": [{ "path": "items.0.quantity", "message": "..." }] }` |
| 413, 415 | `VALIDATION_ERROR` | same as above (body over 100 kB, or an encoding the server cannot read) |
| 404 | `NOT_FOUND` | none (unknown route, product or order) |
| 409 | `INSUFFICIENT_STOCK` | `{ "items": [{ "productId": 1, "requested": 5, "available": 2 }] }` |
| 409 | `PRODUCT_UNAVAILABLE` | `{ "productIds": [7] }` (unknown or inactive product in an order) |
| 409 | `PRICE_CHANGED` | `{ "expectedTotalCents": 1000, "actualTotalCents": 1200 }` |
| 409 | `INVALID_STATUS_TRANSITION` | `{ "from": "SHIPPED", "to": "CANCELLED" }` |
| 409 | `IDEMPOTENCY_KEY_REUSED` | `{ "orderId": "<uuid>" }` (same key, different payload: this is the order the key already created) |
| 500 | `INTERNAL_ERROR` | none (never leaks internals) |

When an order fails for several reasons, the first match wins: unavailable product, then stock, then price.

## Types

```ts
interface Product {
  id: number;
  sku: string;
  name: string;
  description: string;
  imageUrl: string;       // site-relative, e.g. "/images/products/desk-lamp.webp"
  priceCents: number;
  stock: number;          // units available right now
}

interface CartItemInput {
  productId: number;      // integer, 1..2147483647
  quantity: number;       // integer, 1..99
}

type QuoteIssue = 'INSUFFICIENT_STOCK' | 'PRODUCT_UNAVAILABLE';

interface QuoteLine {
  productId: number;
  quantity: number;             // as requested
  product: Product | null;      // null when the product is unknown or inactive
  lineTotalCents: number;       // priceCents * quantity, 0 when product is null
  issue: QuoteIssue | null;
}

interface Quote {
  lines: QuoteLine[];           // same order as the request
  subtotalCents: number;        // sum of lineTotalCents
  shippingCents: number;
  totalCents: number;           // subtotalCents + shippingCents
  freeShippingThresholdCents: number;
  canCheckout: boolean;         // at least one line and no issues
}

type OrderStatus = 'PENDING' | 'CONFIRMED' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';

interface OrderItem {
  productId: number;
  sku: string;                  // sku, name and price are snapshots taken at purchase time
  name: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
}

interface Order {
  id: string;                   // UUID
  status: OrderStatus;
  customer: { name: string; email: string; address: string };
  items: OrderItem[];
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
  createdAt: string;
  updatedAt: string;
}
```

## Pricing rules

- `subtotal` = sum of `price * quantity`.
- `shipping` = flat `SHIPPING_FLAT_CENTS` (default 500), free once the subtotal reaches `FREE_SHIPPING_THRESHOLD_CENTS` (default 10000), and 0 when the subtotal is 0 (an empty cart, or one where no product is available).
- `total` = `subtotal + shipping`.

## Endpoints

### `GET /api/health`

`200 { "status": "ok" }` when the database answers, otherwise `503 { "status": "unavailable" }` (the one exception to the error shape).

### `GET /api/products?search=&page=1&pageSize=12`

`200 { "items": Product[], "page": 1, "pageSize": 12, "totalItems": 40 }`

Active products only, ordered by name then id. `search` (optional, max 100 chars) is a case-insensitive match on name and description. `pageSize` is 1..50. Out-of-stock products are included with `stock: 0`.

### `GET /api/products/:id`

`200 Product` or `404`.

### `POST /api/cart/quote`

Prices a cart without storing anything. Body: `{ "items": CartItemInput[] }`, 0..50 items, product ids must be unique.

`200 Quote`. Stock problems and missing products are reported per line through `issue`, not as an HTTP error, so the cart page can show them.

### `POST /api/orders`

Header `Idempotency-Key: <uuid>` is required. Body:

```json
{
  "customer": { "name": "Ada Lovelace", "email": "ada@example.com", "address": "12 Main St, London" },
  "items": [{ "productId": 1, "quantity": 2 }],
  "expectedTotalCents": 4498
}
```

- `name` 1..100, `email` valid and at most 254, `address` 5..500 characters, all trimmed. `items` 1..50 with unique product ids.
- `expectedTotalCents` is the total the customer saw. It is never used for pricing: if it differs from the server total the order is refused with `PRICE_CHANGED`.
- `201 Order` with status `PENDING` and a `Location: /api/orders/:id` header.
- Repeating a request with the same key and same payload returns the original order with `200` and does not touch stock again.
- A refused order does not use up its key. A client should keep one key per checkout until an order exists, even if the customer edits the form in between: that is what makes a retry after a lost response safe.

### `GET /api/orders/:id`

`200 Order` or `404`. A malformed UUID is `400`. There is deliberately no endpoint that lists all orders, because without authentication it would expose customer data.

### `PATCH /api/orders/:id/status`

Body `{ "status": OrderStatus }`. `200 Order`.

Allowed transitions: `PENDING -> CONFIRMED | CANCELLED`, `CONFIRMED -> SHIPPED | CANCELLED`, `SHIPPED -> DELIVERED`. Anything else, including a repeat of the current status, is `409 INVALID_STATUS_TRANSITION`. Cancelling returns the units to stock in the same transaction.
