-- Up Migration
CREATE SEQUENCE withdrawal_code_seq START 1;

CREATE TABLE withdrawal_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(20) NOT NULL UNIQUE,
  warehouse_id uuid NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  requester_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  completed_by uuid NULL REFERENCES users(id) ON DELETE RESTRICT,
  cancelled_by uuid NULL REFERENCES users(id) ON DELETE RESTRICT,
  status varchar(16) NOT NULL DEFAULT 'RESERVED',
  reason varchar(300) NOT NULL,
  cancellation_reason varchar(300) NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW(),
  completed_at timestamptz NULL,
  CONSTRAINT chk_withdrawal_requests_status CHECK (status IN ('RESERVED', 'COMPLETED', 'CANCELLED', 'EXPIRED'))
);

CREATE INDEX idx_withdrawals_reserved_expires_at
  ON withdrawal_requests (expires_at)
  WHERE status = 'RESERVED';

CREATE TABLE withdrawal_request_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  withdrawal_request_id uuid NOT NULL REFERENCES withdrawal_requests(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  requested_qty integer NOT NULL,
  CONSTRAINT uq_withdrawal_request_items_pair UNIQUE (withdrawal_request_id, product_id),
  CONSTRAINT chk_withdrawal_request_items_qty_positive CHECK (requested_qty > 0)
);

-- Down Migration
DROP TABLE IF EXISTS withdrawal_request_items;
DROP TABLE IF EXISTS withdrawal_requests;
DROP SEQUENCE IF EXISTS withdrawal_code_seq;

