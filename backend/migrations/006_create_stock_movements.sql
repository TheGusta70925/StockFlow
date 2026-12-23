-- Up Migration
CREATE TABLE stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  warehouse_id uuid NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  type varchar(20) NOT NULL,
  quantity integer NOT NULL,
  balance_before integer NOT NULL,
  balance_after integer NOT NULL,
  reference_type varchar(24) NOT NULL,
  reference_id uuid NULL,
  reason varchar(300) NULL,
  performed_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_stock_movements_type CHECK (
    type IN ('IN', 'OUT', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT', 'TRANSFER_IN', 'TRANSFER_OUT')
  ),
  CONSTRAINT chk_stock_movements_quantity_positive CHECK (quantity > 0),
  CONSTRAINT chk_stock_movements_balance_before_non_negative CHECK (balance_before >= 0),
  CONSTRAINT chk_stock_movements_balance_after_non_negative CHECK (balance_after >= 0),
  CONSTRAINT chk_stock_movements_reference_type CHECK (
    reference_type IN ('MANUAL', 'WITHDRAWAL_REQUEST', 'TRANSFER')
  )
);

CREATE INDEX idx_movements_product_warehouse_created
  ON stock_movements (product_id, warehouse_id, created_at DESC);

CREATE INDEX idx_movements_reference ON stock_movements (reference_type, reference_id);

-- Down Migration
DROP TABLE IF EXISTS stock_movements;

