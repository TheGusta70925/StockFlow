-- Up Migration
ALTER TABLE users
  ADD COLUMN manager_id uuid NULL REFERENCES users(id) ON DELETE RESTRICT;

CREATE INDEX idx_users_manager_id ON users (manager_id);

CREATE TABLE warehouse_managers (
  warehouse_id uuid NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  manager_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  CONSTRAINT pk_warehouse_managers PRIMARY KEY (warehouse_id, manager_id)
);

CREATE INDEX idx_warehouse_managers_manager_id ON warehouse_managers (manager_id);

ALTER TABLE withdrawal_requests
  ADD COLUMN approved_by uuid NULL REFERENCES users(id) ON DELETE RESTRICT,
  ADD COLUMN rejected_by uuid NULL REFERENCES users(id) ON DELETE RESTRICT,
  ADD COLUMN rejection_reason varchar(300) NULL;

ALTER TABLE withdrawal_requests
  ALTER COLUMN expires_at DROP NOT NULL;

ALTER TABLE withdrawal_requests
  DROP CONSTRAINT IF EXISTS chk_withdrawal_requests_status;

ALTER TABLE withdrawal_requests
  ADD CONSTRAINT chk_withdrawal_requests_status CHECK (
    status IN ('PENDING_APPROVAL', 'RESERVED', 'COMPLETED', 'CANCELLED', 'REJECTED', 'EXPIRED')
  );

-- Down Migration
ALTER TABLE withdrawal_requests
  DROP CONSTRAINT IF EXISTS chk_withdrawal_requests_status;

DELETE FROM withdrawal_requests WHERE status IN ('PENDING_APPROVAL', 'REJECTED');

ALTER TABLE withdrawal_requests
  ADD CONSTRAINT chk_withdrawal_requests_status CHECK (
    status IN ('RESERVED', 'COMPLETED', 'CANCELLED', 'EXPIRED')
  );

UPDATE withdrawal_requests SET expires_at = created_at + INTERVAL '24 hours' WHERE expires_at IS NULL;

ALTER TABLE withdrawal_requests
  ALTER COLUMN expires_at SET NOT NULL;

ALTER TABLE withdrawal_requests
  DROP COLUMN IF EXISTS rejection_reason,
  DROP COLUMN IF EXISTS rejected_by,
  DROP COLUMN IF EXISTS approved_by;

DROP TABLE IF EXISTS warehouse_managers;
DROP INDEX IF EXISTS idx_users_manager_id;

ALTER TABLE users
  DROP COLUMN IF EXISTS manager_id;

