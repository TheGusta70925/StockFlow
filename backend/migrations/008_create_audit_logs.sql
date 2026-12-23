-- Up Migration
CREATE TABLE audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NULL REFERENCES users(id) ON DELETE RESTRICT,
  action varchar(64) NOT NULL,
  entity_type varchar(40) NOT NULL,
  entity_id uuid NULL,
  before_data jsonb NULL,
  after_data jsonb NULL,
  ip_address inet NULL,
  user_agent text NULL,
  created_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_entity ON audit_logs (entity_type, entity_id);
CREATE INDEX idx_audit_created_at ON audit_logs (created_at DESC);

-- Down Migration
DROP TABLE IF EXISTS audit_logs;

