-- Step 2: the shop's categories, products and inventory history (was .data/categories.json and
-- .data/catalog.json).

-- Category Hub: main category -> sub-category -> sub-subcategory, all in one table.
-- parent_id NULL = main category. Deleting a category deletes everything under it.
CREATE TABLE categories (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id    uuid REFERENCES categories (id) ON DELETE CASCADE,
  name         text NOT NULL,
  slug         text NOT NULL,
  position     integer NOT NULL DEFAULT 0,   -- order inside its parent (menu order)
  menu_column  smallint,                     -- sub-categories only: which of the 3 mega-menu columns
  active       boolean NOT NULL DEFAULT true,-- main categories only: hidden from the shop when false
  created_at   timestamptz,
  updated_at   timestamptz
);

-- No two main categories with the same name; no two children of one parent with the same name.
CREATE UNIQUE INDEX categories_top_slug_key ON categories (slug) WHERE parent_id IS NULL;
CREATE UNIQUE INDEX categories_child_slug_key ON categories (parent_id, slug) WHERE parent_id IS NOT NULL;

-- Products. Everyday fields are real columns; everything else a product carries (photos, colours,
-- specs, description, deal %, accessory model …) lives in `details`.
CREATE TABLE products (
  id             text PRIMARY KEY,           -- the URL name, e.g. "iphone-16-pro"
  sku            text NOT NULL UNIQUE,
  name           text NOT NULL,
  status         text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'draft')),
  price          integer NOT NULL CHECK (price >= 0),   -- normal price in naira
  stock          integer CHECK (stock >= 0),            -- NULL = stock not tracked
  category_path  text[] NOT NULL DEFAULT '{}',          -- e.g. {Phones and Tablets, Mobile Phones, Smartphones}
  sort_order     double precision NOT NULL DEFAULT 0,   -- catalogue order (smallest first)
  details        jsonb NOT NULL DEFAULT '{}',
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz
);

CREATE INDEX products_status_idx ON products (status, sort_order);

-- Inventory "View History": every restock, sale, price change and (de)activation.
CREATE TABLE stock_history (
  id          bigserial PRIMARY KEY,
  product_id  text NOT NULL REFERENCES products (id) ON DELETE CASCADE ON UPDATE CASCADE,
  at          timestamptz NOT NULL DEFAULT now(),
  type        text NOT NULL,          -- restock | sale | price | activated | deactivated
  change      integer,                -- units added (+) or sold (-)
  stock       integer,                -- stock after the change
  price_from  integer,
  price_to    integer,
  by_name     text,                   -- admin who made the change
  note        text,
  order_id    text                    -- for sales
);

CREATE INDEX stock_history_product_idx ON stock_history (product_id, at DESC);
