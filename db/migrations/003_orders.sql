-- Step 3: customer orders (was .data/orders.json).

CREATE TABLE orders (
  id                 text PRIMARY KEY,                 -- e.g. DGC-0EC60BEF
  user_id            uuid REFERENCES users (id) ON DELETE SET NULL,  -- kept if the account is ever deleted
  email              text NOT NULL,
  status             text NOT NULL DEFAULT 'pending'
                       CHECK (status IN ('pending', 'processing', 'shipping', 'delivered', 'cancelled')),
  payment_status     text NOT NULL DEFAULT 'pending'
                       CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded')),
  delivery           jsonb NOT NULL,                   -- name, phone, address, city, state, country, shipping (delivery|pickup)
  subtotal           integer NOT NULL,                 -- naira
  discount_code      text,
  discount_amount    integer NOT NULL DEFAULT 0,
  delivery_fee       integer NOT NULL DEFAULT 0,
  total              integer NOT NULL,
  courier            text,
  tracking_number    text,
  expected_delivery  date,
  admin_note         text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz,
  shipped_at         timestamptz,
  delivered_at       timestamptz
);

CREATE INDEX orders_user_idx ON orders (user_id, created_at DESC);
CREATE INDEX orders_created_idx ON orders (created_at DESC);

-- What was bought. A snapshot of name/price at the time, so later product edits don't change old orders.
CREATE TABLE order_items (
  order_id    text NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
  position    integer NOT NULL,
  product_id  text NOT NULL,          -- not a foreign key: the product may be deleted later
  name        text NOT NULL,
  spec        text,
  color       text,
  unit_price  integer NOT NULL,
  qty         integer NOT NULL CHECK (qty > 0),
  line_total  integer NOT NULL,
  PRIMARY KEY (order_id, position)
);
