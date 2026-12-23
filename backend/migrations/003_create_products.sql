-- Up Migration
CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sku varchar(40) NOT NULL UNIQUE,
  name varchar(120) NOT NULL,
  description varchar(500) NULL,
  category_id uuid NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  unit varchar(8) NOT NULL,
  min_stock integer NOT NULL DEFAULT 0,
  status varchar(16) NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_products_unit CHECK (unit IN ('UN', 'CX', 'PCT', 'KG', 'L')),
  CONSTRAINT chk_products_min_stock CHECK (min_stock >= 0),
  CONSTRAINT chk_products_status CHECK (status IN ('ACTIVE', 'INACTIVE'))
);

CREATE INDEX idx_products_category_status ON products (category_id, status);

-- Down Migration
DROP TABLE IF EXISTS products;

