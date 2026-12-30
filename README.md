# Mini E-commerce Checkout

[![CI](../../actions/workflows/ci.yml/badge.svg)](../../actions/workflows/ci.yml)

A small full-stack shop: browse a catalog, fill a cart, place an order. It never sells more than it has, never charges a price the customer did not see, and never turns a retry into a second order.

![The catalog](docs/images/catalog.webp)

| Cart | Order |
| --- | --- |
| ![The cart](docs/images/cart.webp) | ![The order page](docs/images/order.webp) |

- **Frontend:** Angular 22 (standalone components, signals)
- **Backend:** Express 5, TypeScript
- **Database:** PostgreSQL, plain SQL migrations

## Run it

You need Docker with Compose. Nothing else.

```bash
cp .env.example .env
docker compose up --build
```

Open <http://localhost:8080>. The database is created, migrated and filled with demo products on the first start.

Stop with `docker compose down`, or `docker compose down -v` to delete the data as well.

### Watch 50 customers fight over 2 headphones

With the application running, in a second terminal:

```bash
docker compose exec api node dist/demo/rush.js
```

```
Studio Headphones: 2 in stock.
50 customers order one each at the same moment...

  2 got an order
  48 were told it is sold out
  0 saw any other error
  0 left in stock, after 138 ms

Cancelled those orders again: 2 back in stock.
Nothing was oversold.
```

## How an order is placed

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as API
    participant D as PostgreSQL
    B->>A: POST /api/orders<br/>product ids, quantities, total on screen, Idempotency-Key
    A->>D: BEGIN, lock the key
    alt an order with this key exists
        A-->>B: 200, the original order
    else first time
        A->>D: SELECT products FOR UPDATE, in id order
        Note over A,D: Buyers of the same product wait here
        A->>A: Check stock, calculate prices, compare the total
        alt sold out or price changed
            A->>D: ROLLBACK
            A-->>B: 409, what changed
        else all good
            A->>D: Insert order and items, take stock, COMMIT
            A-->>B: 201, the order
        end
    end
```

## Develop

You need Node.js 22.22.3+ or 24.15+, and Docker for the database.

```bash
cp .env.example .env
docker compose up -d db        # PostgreSQL on localhost:5433

cd backend
npm ci
npm run db:setup               # migrations and demo products
npm run dev                    # API on http://localhost:3000

# in a second terminal
cd frontend
npm ci
npm start                      # app on http://localhost:4200, /api is proxied to the backend
```

### Use another PostgreSQL server

Set `DATABASE_URL` in `.env` to your server (version 13 or newer), then run `npm run db:setup` once. `.env` is git-ignored, and `.env.example` describes every variable.

## Test

```bash
docker compose up -d db

cd backend
npm test                       # unit and integration tests
npm run lint && npm run typecheck

cd ../frontend
npm test -- --watch=false
```

The browser tests start their own copy of the shop in Docker and remove it afterwards:

```bash
cd e2e
npm ci
npx playwright install chromium
npm test
```

GitHub Actions runs all of this on every push.

The integration tests run against a real PostgreSQL, because row locks and constraints are what they are there to prove. They create and wipe the database in `TEST_DATABASE_URL`, and refuse to run unless its name ends in `_test`.

## Structure

```
backend/
  migrations/        SQL schema, applied in order
  src/
    products/ cart/ orders/    one folder per feature: routes, service, repository
    pricing/                   the only place where totals are calculated
    db/                        pool, transactions, migrations, seed
    http/                      errors, validation
    demo/                      the 50 customers from above
  test/              API and concurrency tests against PostgreSQL
frontend/src/app/
  core/              API client, cart store
  features/          catalog, cart, checkout, order
  shared/            small reusable pieces
e2e/                 browser tests of the whole application
docs/API.md          the API contract
```

## What is implemented

| Requirement | Where to look |
| --- | --- |
| Catalog, cart, quantities, totals, orders | `frontend/src/app/features`, `backend/src/products`, `cart`, `orders` |
| Inventory and no overselling | stock is checked under a row lock, and `CHECK (stock >= 0)` backs it up |
| Order statuses | `PENDING → CONFIRMED → SHIPPED → DELIVERED`, or `CANCELLED` before shipping, which returns the stock |
| Concurrent purchases | the demo above, and `backend/test/integration/concurrency.test.ts` |
| Transactions | an order, its items and the stock change are saved together or not at all (`rollback.test.ts` makes single writes fail to prove it) |
| Server-side prices | the client sends product ids and quantities only |

## Technical decisions

**The cart lives in the browser and holds only product ids and quantities.** There are no user accounts, so a server-side cart would need an anonymous session for little benefit. Every price and total on screen comes from `POST /api/cart/quote`, which uses the same pricing code as order creation. The trade-off is that a cart does not follow the customer to another device.

**Row locks for stock.** Creating an order locks its product rows with `SELECT ... FOR UPDATE`, then checks stock and prices, then writes. Buyers of the same product queue up; everyone else is unaffected. Rows are always locked in id order, so two carts with the same products cannot deadlock. Compared with optimistic locking, this needs no retry loop.

**The customer pays the total they saw.** The client sends the total it displayed. The server never uses it for pricing, but refuses the order with `PRICE_CHANGED` if it differs from the real one.

**Retries are safe.** A checkout keeps one `Idempotency-Key` until an order exists, even if the customer reloads the page or edits the form. If the response to an order is lost, trying again returns that order. If the details were changed in between, the customer is shown the order that already exists. Neither case creates a second one, and `e2e/tests/checkout-problems.spec.ts` proves it in a real browser.

**Money is integer cents** in the database, the API and the UI. Order items keep a copy of the name and price, so later catalog changes do not alter past orders.

**Plain SQL instead of an ORM.** The interesting part of this problem is locking and transactions, and SQL keeps that visible. All queries are parameterised.

**TypeScript 6.0, not 7.** Angular 22 and typescript-eslint do not support 7 yet.

## Assumptions and limits

- The assignment does not define what separates subtotal from total. Here it is shipping: $5.00, free from $100.00. Both are set in `.env`.
- There is no payment step. An order starts as `PENDING`.
- The product pictures are 3D renders made for this project. The font is Schibsted Grotesk (SIL Open Font License), served by the app itself.
- There is no login. An order can be read by anyone who has its random UUID, and there is no endpoint that lists orders. Changing an order's status would need an admin role in a real shop. In the UI, customers can only cancel.
