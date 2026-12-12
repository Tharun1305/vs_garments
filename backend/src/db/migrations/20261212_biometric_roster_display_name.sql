-- Safe additive migration: admin_display_name on biometric_device_users
BEGIN;

ALTER TABLE biometric_device_users
  ADD COLUMN IF NOT EXISTS admin_display_name VARCHAR(120);

COMMIT;
