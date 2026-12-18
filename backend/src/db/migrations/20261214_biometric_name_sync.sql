-- Safe additive migration: two-way device name synchronization status & audit fields
BEGIN;

ALTER TABLE biometric_device_users
  ADD COLUMN IF NOT EXISTS device_sync_status VARCHAR(20) NOT NULL DEFAULT 'synced',
  ADD COLUMN IF NOT EXISTS device_sync_error TEXT,
  ADD COLUMN IF NOT EXISTS device_synced_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS name_updated_by VARCHAR(80),
  ADD COLUMN IF NOT EXISTS name_updated_at TIMESTAMPTZ;

COMMIT;
