-- Up Migration
CREATE TABLE orders (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  status           text        NOT NULL DEFAULT 'PENDING'
                   CHECK (status IN ('PENDING', 'CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED')),
  customer_name    text        NOT NULL,
  customer_email   text        NOT NULL,
  customer_address text        NOT NULL,
  subtotal_cents   bigint      NOT NULL CHECK (subtotal_cents >= 0),
  shipping_cents   bigint      NOT NULL CHECK (shipping_cents >= 0),
  total_cents      bigint      NOT NULL,
  -- One order per checkout attempt, even if the client retries.
  idempotency_key  uuid        NOT NULL UNIQUE,
  -- Fingerprint of the payload, to detect a key reused for a different order.
  request_hash     text        NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (total_cents = subtotal_cents + shipping_cents)
);

CREATE TABLE order_items (
  order_id         uuid    NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  -- Position in the order, so items are always listed the way they were bought.
  position         integer NOT NULL,
  product_id       integer NOT NULL REFERENCES products (id),
  -- Snapshot at purchase time: later catalog edits must not rewrite history.
  sku              text    NOT NULL,
  name             text    NOT NULL,
  unit_price_cents integer NOT NULL CHECK (unit_price_cents > 0),
  quantity         integer NOT NULL CHECK (quantity > 0),
  line_total_cents bigint  NOT NULL,
  PRIMARY KEY (order_id, position),
  UNIQUE (order_id, product_id),
  CHECK (line_total_cents = unit_price_cents::bigint * quantity)
);

CREATE INDEX order_items_product_id_idx ON order_items (product_id);

-- Down Migration
DROP TABLE order_items;
DROP TABLE orders;
