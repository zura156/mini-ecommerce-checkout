-- Up Migration
CREATE TABLE products (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sku         text        NOT NULL UNIQUE,
  name        text        NOT NULL,
  description text        NOT NULL,
  image_url   text        NOT NULL,
  price_cents integer     NOT NULL CHECK (price_cents > 0),
  -- Last line of defence against overselling, whatever the application does.
  stock       integer     NOT NULL CHECK (stock >= 0),
  is_active   boolean     NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX products_active_name_idx ON products (name, id) WHERE is_active;

-- Down Migration
DROP TABLE products;
