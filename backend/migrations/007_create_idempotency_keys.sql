-- Up Migration
CREATE TABLE idempotency_keys (
  key uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  method varchar(8) NOT NULL,
  path varchar(120) NOT NULL,
  request_hash char(64) NOT NULL,
  status varchar(16) NOT NULL,
  status_code integer NULL,
  response_body jsonb NULL,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  expires_at timestamptz NOT NULL,
  CONSTRAINT pk_idempotency_keys PRIMARY KEY (key, user_id, path),
  CONSTRAINT chk_idempotency_keys_status CHECK (status IN ('PROCESSING', 'COMPLETED'))
);

CREATE INDEX idx_idempotency_expires_at ON idempotency_keys (expires_at);

-- Down Migration
DROP TABLE IF EXISTS idempotency_keys;

