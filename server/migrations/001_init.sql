-- A.P. Enterprises — Production PostgreSQL Schema (compatible with PG 15/16 + PgBouncer)
-- Run automatically via CloudNativePG initdb, Flyway/Migrate Job, or `psql -f 001_init.sql`.

CREATE TABLE IF NOT EXISTS admins (
  admin_id      TEXT PRIMARY KEY,
  label         TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('superadmin', 'subadmin', 'viewer')),
  password_hash TEXT NOT NULL,
  is_main       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  user_id        TEXT PRIMARY KEY,
  name           TEXT NOT NULL,
  email          TEXT NOT NULL UNIQUE,
  phone          TEXT NOT NULL,
  phone_norm     TEXT NOT NULL UNIQUE,
  phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  password_hash  TEXT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_users_phone_norm  ON users (phone_norm);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  token_hash   TEXT PRIMARY KEY,
  subject_id   TEXT NOT NULL,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('user', 'admin')),
  expires_at   BIGINT NOT NULL,
  revoked      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_refresh_subject ON refresh_tokens (subject_id, subject_type);
CREATE INDEX IF NOT EXISTS idx_refresh_expires ON refresh_tokens (expires_at) WHERE revoked = FALSE;

CREATE TABLE IF NOT EXISTS otp_challenges (
  token         TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL,
  phone         TEXT NOT NULL,
  phone_norm    TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  otp_hash      TEXT NOT NULL,
  attempts      INT NOT NULL DEFAULT 0,
  expires_at    BIGINT NOT NULL,
  created_at    BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS rmas (
  rma_id            TEXT PRIMARY KEY,
  user_id           TEXT NOT NULL,
  customer_name     TEXT NOT NULL,
  phone             TEXT NOT NULL,
  phone_norm        TEXT NOT NULL,
  email             TEXT NOT NULL DEFAULT '',
  device_type       TEXT NOT NULL,
  brand             TEXT NOT NULL DEFAULT '',
  serial_number     TEXT NOT NULL DEFAULT '',
  problem           TEXT NOT NULL,
  preferred_contact TEXT NOT NULL DEFAULT 'whatsapp',
  status            TEXT NOT NULL DEFAULT 'received'
                    CHECK (status IN ('received','diagnosed','repairing','quality','ready','delivered')),
  technician        TEXT NOT NULL DEFAULT '',
  estimated_days    INT NOT NULL DEFAULT 0,
  repair_cost       INT NOT NULL DEFAULT 0,
  notes             TEXT NOT NULL DEFAULT '',
  bill_number       TEXT NOT NULL DEFAULT '',
  bill_file_name    TEXT NOT NULL DEFAULT '',
  bill_mime_type    TEXT NOT NULL DEFAULT '',
  bill_object_key   TEXT NOT NULL DEFAULT '', -- Recommended for high load: store invoices in S3, not BYTEA/TEXT
  bill_data_url     TEXT NOT NULL DEFAULT '', -- Fallback for small inline uploads
  created_at        DATE NOT NULL DEFAULT CURRENT_DATE,
  updated_at_ms     BIGINT NOT NULL
);

-- Covering & partial indexes for low-latency reads and admin dashboard sorting
CREATE INDEX IF NOT EXISTS idx_rmas_user_updated   ON rmas (user_id, updated_at_ms DESC);
CREATE INDEX IF NOT EXISTS idx_rmas_phone_updated  ON rmas (phone_norm, updated_at_ms DESC);
CREATE INDEX IF NOT EXISTS idx_rmas_status_updated ON rmas (status, updated_at_ms DESC);
CREATE INDEX IF NOT EXISTS idx_rmas_updated_desc   ON rmas (updated_at_ms DESC);
CREATE INDEX IF NOT EXISTS idx_rmas_open_status    ON rmas (updated_at_ms DESC)
  WHERE status NOT IN ('delivered');

CREATE TABLE IF NOT EXISTS contacts (
  id         BIGSERIAL PRIMARY KEY,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL,
  phone      TEXT NOT NULL,
  service    TEXT NOT NULL DEFAULT 'General',
  message    TEXT NOT NULL DEFAULT '',
  status     TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contacts_status_created ON contacts (status, created_at DESC);

CREATE TABLE IF NOT EXISTS site_store (
  key        TEXT PRIMARY KEY,
  value_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Audit log for security & compliance
CREATE TABLE IF NOT EXISTS audit_logs (
  id          BIGSERIAL PRIMARY KEY,
  actor_id    TEXT NOT NULL,
  actor_type  TEXT NOT NULL,
  action      TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id   TEXT NOT NULL DEFAULT '',
  ip_address  TEXT NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs (created_at DESC);
