-- Safe additive migration: biometric_device_users table for enrolled eSSL users
-- DO NOT execute automatically without review & approval.
BEGIN;

CREATE TABLE IF NOT EXISTS biometric_device_users (
  id SERIAL PRIMARY KEY,
  device_id VARCHAR(50) NOT NULL,
  device_uid INTEGER NOT NULL,
  biometric_pin VARCHAR(30) NOT NULL,
  device_name VARCHAR(120) NOT NULL DEFAULT '',
  privilege INTEGER NOT NULL DEFAULT 0,
  has_password BOOLEAN NOT NULL DEFAULT FALSE,
  card_number VARCHAR(40) NOT NULL DEFAULT '',
  fingerprint_count INTEGER,
  face_enrolled BOOLEAN,
  matched_employee_id VARCHAR(30) REFERENCES employees(id) ON UPDATE CASCADE ON DELETE SET NULL,
  mapping_status VARCHAR(20) NOT NULL DEFAULT 'Unmapped' CHECK (mapping_status IN ('Mapped', 'Unmapped')),
  device_status VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (device_status IN ('Active', 'Inactive')),
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (device_id, biometric_pin)
);

CREATE INDEX IF NOT EXISTS idx_device_users_mapping
  ON biometric_device_users (mapping_status, device_status);

COMMIT;
