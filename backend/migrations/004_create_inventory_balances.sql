-- Up Migration
CREATE TABLE inventory_balances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  warehouse_id uuid NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  on_hand_qty integer NOT NULL DEFAULT 0,
  reserved_qty integer NOT NULL DEFAULT 0,
  version integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_inventory_balances_product_warehouse UNIQUE (product_id, warehouse_id),
  CONSTRAINT chk_inventory_balances_on_hand_non_negative CHECK (on_hand_qty >= 0),
  CONSTRAINT chk_inventory_balances_reserved_non_negative CHECK (reserved_qty >= 0),
  CONSTRAINT chk_inventory_balances_reserved_lte_on_hand CHECK (reserved_qty <= on_hand_qty)
);

CREATE INDEX idx_balances_warehouse_product ON inventory_balances (warehouse_id, product_id);

-- Down Migration
DROP TABLE IF EXISTS inventory_balances;

